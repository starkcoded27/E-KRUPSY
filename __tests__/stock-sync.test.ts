import {
  deductAllMaterialsOnOrder,
  refundAllMaterialsOnCancel,
  syncRawMaterialToProductCatalog,
  reduceProductCatalogFromRawMaterial,
  productToBahanName,
  bahanToProductName,
  varianToBumbuName,
  ukuranToPlastikBahanName,
} from '@/lib/stock-sync';

/**
 * Helper pembuat Mock & Stub untuk SupabaseClient
 * agar pengujian tidak menyentuh database Supabase asli.
 */
function createMockSupabase(options: {
  stokAwal?: number | null;
  fallbackStok?: number | null;
  prodItems?: Array<{ id_produk: number; stok: number }>;
  shouldThrow?: boolean;
}) {
  const { stokAwal = 50, fallbackStok = null, prodItems = [], shouldThrow = false } = options;

  const mockUpdateEq = jest.fn().mockResolvedValue({ error: null });

  const mockMaybeSingle = shouldThrow
    ? jest.fn().mockRejectedValue(new Error('Simulasi koneksi database gagal'))
    : jest.fn().mockImplementation(async () => ({
        data:
          stokAwal === null
            ? null
            : { id_stok: 1, jumlah: stokAwal, nama_bahan: 'Bahan Mock' },
        error: null,
      }));

  const mockFallbackMaybeSingle = jest.fn().mockResolvedValue({
    data:
      fallbackStok === null
        ? null
        : { id_stok: 2, jumlah: fallbackStok, nama_bahan: 'Bahan Fallback' },
    error: null,
  });

  const stokChain: Record<string, jest.Mock> = {};
  stokChain.eq = jest.fn(() => stokChain);
  stokChain.limit = jest.fn(() => ({ maybeSingle: mockMaybeSingle }));

  const fallbackChain: Record<string, jest.Mock> = {};
  fallbackChain.eq = jest.fn(() => fallbackChain);
  fallbackChain.limit = jest.fn(() => ({ maybeSingle: mockFallbackMaybeSingle }));

  const mockFrom = jest.fn((table: string) => {
    if (table === 'produk') {
      return {
        select: jest.fn(() => ({
          ilike: shouldThrow
            ? jest.fn().mockRejectedValue(new Error('DB produk error'))
            : jest.fn().mockResolvedValue({ data: prodItems }),
        })),
        update: jest.fn(() => ({
          eq: mockUpdateEq,
        })),
      };
    }

    return {
      select: jest.fn(() => ({
        eq: jest.fn(() => stokChain),
        ilike: jest.fn(() => fallbackChain),
      })),
      update: jest.fn(() => ({
        eq: mockUpdateEq,
      })),
    };
  });

  const mockSupabase = { from: mockFrom } as any;

  return { mockSupabase, mockFrom, mockUpdateEq };
}

describe('Unit 3 (Mock/Stub DB): Sinkronisasi Stok (lib/stock-sync.ts)', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('deductAllMaterialsOnOrder', () => {
    it('[Positive] memotong stok kerupuk (5kg/bal), bumbu (1kg/bal), dan plastik (1 pack/bal) di DB mock', async () => {
      const { mockSupabase, mockFrom, mockUpdateEq } = createMockSupabase({ stokAwal: 50 });

      const results = await deductAllMaterialsOnOrder(
        mockSupabase,
        'Kerupuk Udang',
        2,
        'Balado Manis Pedas',
        '1/2 kg'
      );

      expect(mockFrom).toHaveBeenCalledWith('stok_bahan');
      expect(mockUpdateEq).toHaveBeenCalledTimes(3);
      expect(results.kerupuk).toEqual({
        success: true,
        name: 'Bahan Mock',
        amount: 10,
        sisa: 40,
      });
      expect(results.bumbu.sisa).toBe(48);
      expect(results.plastik.sisa).toBe(48);
    });

    it('[Negative] menangani error database dengan aman tanpa crash dan mengembalikan success=false', async () => {
      const { mockSupabase, mockUpdateEq } = createMockSupabase({ shouldThrow: true });

      const results = await deductAllMaterialsOnOrder(mockSupabase, 'Kerupuk Udang', 2);

      expect(mockUpdateEq).not.toHaveBeenCalled();
      expect(results.kerupuk.success).toBe(false);
      expect(results.bumbu.success).toBe(false);
      expect(results.plastik.success).toBe(false);
    });

    it('[Edge Case] menahan sisa stok minimal 0, fallback ilike saat exact null, dan gagal saat bahan tidak ada', async () => {
      // Stok kurang dari kebutuhan -> tertahan di 0
      const { mockSupabase: lowStockDb } = createMockSupabase({ stokAwal: 3 });
      const lowRes = await deductAllMaterialsOnOrder(lowStockDb, 'Kerupuk Udang', 2);
      expect(lowRes.kerupuk.sisa).toBe(0);

      // Exact null tapi fallback ketemu
      const { mockSupabase: fbDb, mockUpdateEq: fbUpdate } = createMockSupabase({
        stokAwal: null,
        fallbackStok: 20,
      });
      const fbRes = await deductAllMaterialsOnOrder(fbDb, 'Kerupuk Udang', 1);
      expect(fbUpdate).toHaveBeenCalledTimes(3);
      expect(fbRes.kerupuk.name).toBe('Bahan Fallback');

      // Keduanya null -> update tidak dipanggil
      const { mockSupabase: emptyDb, mockUpdateEq } = createMockSupabase({
        stokAwal: null,
        fallbackStok: null,
      });
      const emptyRes = await deductAllMaterialsOnOrder(emptyDb, 'Kerupuk Tidak Ada', 1);
      expect(mockUpdateEq).not.toHaveBeenCalled();
      expect(emptyRes.kerupuk.success).toBe(false);
    });
  });

  describe('refundAllMaterialsOnCancel', () => {
    it('[Positive & Fallback] mengembalikan stok kerupuk, bumbu, dan plastik saat pesanan dibatalkan', async () => {
      const { mockSupabase, mockUpdateEq } = createMockSupabase({ stokAwal: 10 });
      await refundAllMaterialsOnCancel(mockSupabase, 'Kerupuk Udang', 2, 'Pedas', '1/2 kg');
      expect(mockUpdateEq).toHaveBeenCalledTimes(3);

      const { mockSupabase: fbDb, mockUpdateEq: fbUpdate } = createMockSupabase({
        stokAwal: null,
        fallbackStok: 5,
      });
      await refundAllMaterialsOnCancel(fbDb, 'Kerupuk Udang', 1);
      expect(fbUpdate).toHaveBeenCalledTimes(3);
    });

    it('[Negative] menangani error DB saat refund tanpa melempar exception', async () => {
      const { mockSupabase, mockUpdateEq } = createMockSupabase({ shouldThrow: true });
      await expect(
        refundAllMaterialsOnCancel(mockSupabase, 'Kerupuk Udang', 1)
      ).resolves.toBeUndefined();
      expect(mockUpdateEq).not.toHaveBeenCalled();
    });
  });

  describe('syncRawMaterialToProductCatalog & reduceProductCatalogFromRawMaterial', () => {
    it('[Positive] menambah dan mengurangi stok bal katalog produk sesuai konversi 5kg/bal', async () => {
      const { mockSupabase, mockUpdateEq } = createMockSupabase({
        prodItems: [{ id_produk: 10, stok: 4 }],
      });

      await syncRawMaterialToProductCatalog(mockSupabase, 'Kerupuk Mentah Udang', 15); // +3 bal
      await reduceProductCatalogFromRawMaterial(mockSupabase, 'Kerupuk Mentah Udang', 10); // -2 bal
      expect(mockUpdateEq).toHaveBeenCalledTimes(2);
    });

    it('[Edge & Negative] berhenti lebih awal jika konversi bal <= 0 dan aman saat DB error', async () => {
      const { mockSupabase, mockUpdateEq } = createMockSupabase({
        prodItems: [{ id_produk: 10, stok: 4 }],
      });

      await syncRawMaterialToProductCatalog(mockSupabase, 'Kerupuk Mentah Udang', 3); // < 5 kg -> 0 bal
      await reduceProductCatalogFromRawMaterial(mockSupabase, 'Kerupuk Mentah Udang', 0);
      expect(mockUpdateEq).not.toHaveBeenCalled();

      const { mockSupabase: errDb } = createMockSupabase({ shouldThrow: true });
      await expect(syncRawMaterialToProductCatalog(errDb, 'Makaroni Mentah', 10)).resolves.toBeUndefined();
      await expect(reduceProductCatalogFromRawMaterial(errDb, 'Makaroni Mentah', 10)).resolves.toBeUndefined();
    });
  });

  describe('Helper Konversi Nama Bahan & Varian', () => {
    it('mengonversi nama produk, bahan, bumbu, dan ukuran plastik dengan tepat', () => {
      expect(productToBahanName('Kerupuk Kentang')).toBe('Kerupuk Mentah Kentang');
      expect(productToBahanName('Makaroni')).toBe('Makaroni Mentah');
      expect(productToBahanName('Kerupuk Mentah Udang')).toBe('Kerupuk Mentah Udang');
      expect(productToBahanName('Singkong Mentah')).toBe('Singkong Mentah');
      expect(productToBahanName('Kemplang')).toBe('Kemplang Mentah');
      expect(productToBahanName('')).toBe('');

      expect(bahanToProductName('Kerupuk Mentah Kentang')).toBe('Kerupuk Kentang');
      expect(bahanToProductName('Makaroni Mentah')).toBe('Makaroni');
      expect(bahanToProductName('Kemplang Mentah')).toBe('Kemplang');
      expect(bahanToProductName('Udang')).toBe('Udang');
      expect(bahanToProductName('')).toBe('');

      expect(varianToBumbuName('Balado')).toBe('Bumbu Balado Super');
      expect(varianToBumbuName('Pedas')).toBe('Bumbu Pedas Manis');
      expect(varianToBumbuName('Keju')).toBe('Bumbu Rasa Keju');
      expect(varianToBumbuName('Original')).toBe('Bumbu Rasa Original');

      expect(ukuranToPlastikBahanName('')).toBe('Plastik Ukuran 1/2 kg');
      expect(ukuranToPlastikBahanName('Plastik Ukuran 12x25 kg')).toBe('Plastik Ukuran 12x25 kg');
      expect(ukuranToPlastikBahanName('1/2 kg')).toBe('Plastik Ukuran 1/2 kg');
    });
  });
});
