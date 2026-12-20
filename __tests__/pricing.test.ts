import {
  hitungTotalPesanan,
  formatVarianRasa,
  getHargaBumbu,
  getHargaPlastik,
  parseCartOrderMeta,
  getTransferImageSrc,
  formatOrderDate,
  formatOrderTime,
  formatOrderDateTime,
} from '@/lib/pricing';

describe('Unit 1: hitungTotalPesanan (lib/pricing.ts)', () => {
  it('[Positive] menghitung rincian dan total harga pesanan dengan benar', () => {
    const hasil = hitungTotalPesanan(100000, 'Balado Manis Pedas', '1/2 kg', 3);

    expect(hasil).toEqual({
      hargaKerupukSatuan: 100000,
      hargaBumbuSatuan: 40000,
      hargaPlastikSatuan: 34000,
      hargaPerBal: 174000,
      qty: 3,
      totalKerupuk: 300000,
      totalBumbu: 120000,
      totalPlastik: 102000,
      totalHarga: 522000,
    });
  });

  it('[Negative] menangani varian tidak dikenal dan harga NaN menjadi 0 tanpa crash', () => {
    const hasil = hitungTotalPesanan(Number('tidak-valid'), 'Rasa Cokelat', '1/2 kg', 2);

    expect(hasil.hargaKerupukSatuan).toBe(0);
    expect(hasil.hargaBumbuSatuan).toBe(0);
    expect(hasil.hargaPlastikSatuan).toBe(34000);
    expect(hasil.totalHarga).toBe(68000);
  });

  it('[Edge Case] memaksa qty minimal 1 jika diisi 0 atau angka negatif', () => {
    const hasilNol = hitungTotalPesanan(50000, 'Keju Asin Gurih', '12x25 kg', 0);
    const hasilNegatif = hitungTotalPesanan(50000, 'Original Gurih', '1/2 kg', -5);

    expect(hasilNol.qty).toBe(1);
    expect(hasilNol.totalHarga).toBe(50000 + 36000 + 34000);
    expect(hasilNegatif.qty).toBe(1);
    expect(hasilNegatif.totalHarga).toBe(50000 + 50000 + 34000);
  });
});

describe('Tambahan: Helper Harga & Format (lib/pricing.ts)', () => {
  it('formatVarianRasa menormalisasi varian singkat, custom, dan kosong', () => {
    expect(formatVarianRasa('balado')).toBe('Balado Manis Pedas');
    expect(formatVarianRasa('pedas')).toBe('Pedas Level 5');
    expect(formatVarianRasa('keju')).toBe('Keju Asin Gurih');
    expect(formatVarianRasa('original')).toBe('Original Gurih');
    expect(formatVarianRasa('Jagung Bakar')).toBe('Jagung Bakar');
    expect(formatVarianRasa()).toBe('Original Gurih');
    expect(formatVarianRasa('')).toBe('Original Gurih');
  });

  it('getHargaBumbu dan getHargaPlastik menangani exact match, keyword fallback, dan nilai kosong', () => {
    expect(getHargaBumbu('')).toBe(0);
    expect(getHargaBumbu('Balado Spesial')).toBe(40000);
    expect(getHargaBumbu('Keju Gurih')).toBe(36000);
    expect(getHargaBumbu('Pedas Ekstra')).toBe(50000);
    expect(getHargaBumbu('Original Spesial')).toBe(50000);

    expect(getHargaPlastik('')).toBe(34000);
    expect(getHargaPlastik('Kemasan 12x25 kg')).toBe(34000);
    expect(getHargaPlastik('Ukuran Khusus')).toBe(34000);
  });

  it('parseCartOrderMeta dan getTransferImageSrc memparsing JSON, URL, dan fallback invalid', () => {
    const cartJson = JSON.stringify({
      is_cart: true,
      items: [{ id_produk: 1, nama_produk: 'Kerupuk Udang', jumlah: 2, varian_rasa: 'Original', ukuran_plastik: '1/2 kg', subtotal: 200000 }],
    });

    expect(parseCartOrderMeta(cartJson)?.is_cart).toBe(true);
    expect(parseCartOrderMeta(JSON.stringify({ other: 1 }))).toBeNull();
    expect(parseCartOrderMeta('bukan-json')).toBeNull();
    expect(parseCartOrderMeta(null)).toBeNull();

    expect(getTransferImageSrc(null)).toBeNull();
    expect(getTransferImageSrc('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(getTransferImageSrc('data:image/png;base64,xyz')).toBe('data:image/png;base64,xyz');
    expect(getTransferImageSrc('/img/bukti.png')).toBe('/img/bukti.png');
    expect(getTransferImageSrc(JSON.stringify({ image: '/uploads/b.png' }))).toBe('/uploads/b.png');
    expect(getTransferImageSrc('plain-string-path')).toBe('plain-string-path');
  });

  it('formatOrderDate, formatOrderTime, dan formatOrderDateTime memformat tanggal valid, invalid, dan kosong', () => {
    expect(formatOrderDate(null, null)).toBe('-');
    expect(formatOrderDate('invalid-date', '10 Nov 2026')).toBe('10 Nov 2026');
    expect(formatOrderDate('2026-11-10T11:52:00Z')).toContain('2026');

    expect(formatOrderTime(null)).toBe('');
    expect(formatOrderTime('2026-11-10')).toBe('');
    expect(formatOrderTime('not-a-time:invalid')).toBe('');
    expect(formatOrderTime('2026-11-10T11:52:00Z')).toContain('WIB');

    expect(formatOrderDateTime(null, null)).toBe('-');
    expect(formatOrderDateTime('2026-11-10')).toContain('2026');
    expect(formatOrderDateTime('2026-11-10T11:52:00Z')).toContain('WIB');
  });
});
