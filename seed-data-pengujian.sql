-- ==============================================================================
-- SEED DATA PENGUJIAN - 5.6 Jadwal Pengujian E-KRUPSY
-- Data Pelanggan "Budi Santoso" + Transaksi Batch Keranjang
-- Jalankan di: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- LANGKAH 1: Hapus data lama (jika pernah dijalankan sebelumnya)
-- ------------------------------------------------------------------------------
DELETE FROM public.pembayaran
  WHERE id_pesanan IN (
    SELECT p.id_pesanan FROM public.pesanan p
    JOIN public.pelanggan pel ON p.id_pelanggan = pel.id_pelanggan
    JOIN public.users u ON pel.id_user = u.id_user
    WHERE u.username = 'budi_santoso'
  );

DELETE FROM public.produksi
  WHERE id_pesanan IN (
    SELECT p.id_pesanan FROM public.pesanan p
    JOIN public.pelanggan pel ON p.id_pelanggan = pel.id_pelanggan
    JOIN public.users u ON pel.id_user = u.id_user
    WHERE u.username = 'budi_santoso'
  );

DELETE FROM public.pesanan
  WHERE id_pelanggan IN (
    SELECT pel.id_pelanggan FROM public.pelanggan pel
    JOIN public.users u ON pel.id_user = u.id_user
    WHERE u.username = 'budi_santoso'
  );

DELETE FROM public.pelanggan
  WHERE id_user IN (
    SELECT id_user FROM public.users WHERE username = 'budi_santoso'
  );

DELETE FROM public.users WHERE username = 'budi_santoso';

-- ------------------------------------------------------------------------------
-- LANGKAH 2: Insert User Pelanggan "Budi Santoso"
-- Kredensial: username = budi_santoso | password = budi12345
-- ------------------------------------------------------------------------------
INSERT INTO public.users (username, password, nama, role)
VALUES (
  'budi_santoso',
  '$2a$10$J1lCV6q0Q0hYY7EHxVvQeuylV.KZRPnpmsNiyoGM9uT0z2RrFWzMm',  -- bcrypt('budi12345')
  'Budi Santoso',
  'pelanggan'
);

-- ------------------------------------------------------------------------------
-- LANGKAH 3: Insert Data Detail Pelanggan
-- ------------------------------------------------------------------------------
INSERT INTO public.pelanggan (id_user, nama_lengkap, alamat, no_telp, email, jenis_kelamin)
VALUES (
  (SELECT id_user FROM public.users WHERE username = 'budi_santoso'),
  'Budi Santoso',
  'Jl. Angkrek No. 12 Sumedang',
  '081234567890',
  'budi@gmail.com',
  'Laki-Laki'
);

-- ------------------------------------------------------------------------------
-- LANGKAH 4: Simpan ID pelanggan ke variabel lokal
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_id_pelanggan  INT;
  v_id_produk_kentang  INT;
  v_id_produk_jengkol  INT;
  v_harga_kentang  DECIMAL(12,2);
  v_harga_jengkol  DECIMAL(12,2);

  -- Harga tambahan bumbu & plastik (sesuai lib/pricing.ts)
  -- Balado Manis Pedas: +40000, Original Gurih: +50000
  -- Kemasan 1/2 kg: +34000, Kemasan 1x25 kg: +34000
  v_bumbu_balado   DECIMAL(12,2) := 40000;
  v_bumbu_original DECIMAL(12,2) := 50000;
  v_plastik_half   DECIMAL(12,2) := 34000;
  v_plastik_1x25   DECIMAL(12,2) := 34000;

  v_subtotal_kentang  DECIMAL(12,2);
  v_subtotal_jengkol  DECIMAL(12,2);
  v_grand_total       DECIMAL(12,2);

  v_id_pesanan_tunai    INT;
  v_id_pesanan_qris     INT;
  v_id_pesanan_transfer INT;

  v_today DATE := CURRENT_DATE;
BEGIN
  -- Ambil ID & harga produk dari katalog
  SELECT id_produk, harga INTO v_id_produk_kentang, v_harga_kentang
    FROM public.produk WHERE nama_produk = 'Kerupuk Kentang' LIMIT 1;

  SELECT id_produk, harga INTO v_id_produk_jengkol, v_harga_jengkol
    FROM public.produk WHERE nama_produk = 'Kerupuk Jengkol' LIMIT 1;

  SELECT id_pelanggan INTO v_id_pelanggan
    FROM public.pelanggan
    WHERE id_user = (SELECT id_user FROM public.users WHERE username = 'budi_santoso');

  -- Kalkulasi harga batch keranjang
  -- Item 1: Kerupuk Kentang | 2 Bal | Balado Manis Pedas | 1/2 kg
  v_subtotal_kentang := (v_harga_kentang + v_bumbu_balado + v_plastik_half) * 2;
  -- Item 2: Kerupuk Jengkol | 1 Bal | Original Gurih | 1x25 kg
  v_subtotal_jengkol := (v_harga_jengkol + v_bumbu_original + v_plastik_1x25) * 1;
  v_grand_total := v_subtotal_kentang + v_subtotal_jengkol;

  -- ==========================================================================
  -- PESANAN 1: Metode Pembayaran TUNAI
  -- Status pesanan: menunggu_diproses | Status bayar: pending
  -- ==========================================================================
  INSERT INTO public.pesanan (
    id_pelanggan, id_produk, tanggal_pesanan, jumlah,
    varian_rasa, ukuran_plastik, total_harga, status_pesanan
  ) VALUES (
    v_id_pelanggan, v_id_produk_kentang, v_today, 3,
    'Paket Keranjang (2 Varian)', 'Campur Sesuai Item',
    v_grand_total, 'menunggu_diproses'
  ) RETURNING id_pesanan INTO v_id_pesanan_tunai;

  -- Produksi untuk pesanan Tunai
  INSERT INTO public.produksi (id_pesanan, id_produk, tanggal_produksi, status_produksi)
    VALUES (v_id_pesanan_tunai, v_id_produk_kentang, v_today, 'menunggu');
  INSERT INTO public.produksi (id_pesanan, id_produk, tanggal_produksi, status_produksi)
    VALUES (v_id_pesanan_tunai, v_id_produk_jengkol, v_today, 'menunggu');

  -- Pembayaran Tunai
  INSERT INTO public.pembayaran (
    id_pesanan, id_pelanggan, metode_pembayaran,
    tanggal_pembayaran, jumlah_bayar, status_pembayaran,
    bukti_transfer
  ) VALUES (
    v_id_pesanan_tunai, v_id_pelanggan, 'tunai',
    v_today, v_grand_total, 'pending',
    '{"is_cart":true,"items":[{"id_produk":' || v_id_produk_kentang || ',"nama_produk":"Kerupuk Kentang","jumlah":2,"satuan":"Bal","varian_rasa":"Balado Manis Pedas","ukuran_plastik":"1/2 kg","subtotal":' || v_subtotal_kentang || '},{"id_produk":' || v_id_produk_jengkol || ',"nama_produk":"Kerupuk Jengkol","jumlah":1,"satuan":"Bal","varian_rasa":"Original Gurih","ukuran_plastik":"1x25 kg","subtotal":' || v_subtotal_jengkol || '}]}'
  );

  -- ==========================================================================
  -- PESANAN 2: Metode Pembayaran QRIS
  -- Status pesanan: menunggu_diproses | Status bayar: pending
  -- ==========================================================================
  INSERT INTO public.pesanan (
    id_pelanggan, id_produk, tanggal_pesanan, jumlah,
    varian_rasa, ukuran_plastik, total_harga, status_pesanan
  ) VALUES (
    v_id_pelanggan, v_id_produk_kentang, v_today, 3,
    'Paket Keranjang (2 Varian)', 'Campur Sesuai Item',
    v_grand_total, 'menunggu_diproses'
  ) RETURNING id_pesanan INTO v_id_pesanan_qris;

  INSERT INTO public.produksi (id_pesanan, id_produk, tanggal_produksi, status_produksi)
    VALUES (v_id_pesanan_qris, v_id_produk_kentang, v_today, 'menunggu');
  INSERT INTO public.produksi (id_pesanan, id_produk, tanggal_produksi, status_produksi)
    VALUES (v_id_pesanan_qris, v_id_produk_jengkol, v_today, 'menunggu');

  INSERT INTO public.pembayaran (
    id_pesanan, id_pelanggan, metode_pembayaran,
    tanggal_pembayaran, jumlah_bayar, status_pembayaran,
    bukti_transfer
  ) VALUES (
    v_id_pesanan_qris, v_id_pelanggan, 'qris',
    v_today, v_grand_total, 'pending',
    '{"is_cart":true,"items":[{"id_produk":' || v_id_produk_kentang || ',"nama_produk":"Kerupuk Kentang","jumlah":2,"satuan":"Bal","varian_rasa":"Balado Manis Pedas","ukuran_plastik":"1/2 kg","subtotal":' || v_subtotal_kentang || '},{"id_produk":' || v_id_produk_jengkol || ',"nama_produk":"Kerupuk Jengkol","jumlah":1,"satuan":"Bal","varian_rasa":"Original Gurih","ukuran_plastik":"1x25 kg","subtotal":' || v_subtotal_jengkol || '}]}'
  );

  -- ==========================================================================
  -- PESANAN 3: Metode Pembayaran TRANSFER BANK
  -- Status pesanan: menunggu_diproses | Status bayar: pending
  -- ==========================================================================
  INSERT INTO public.pesanan (
    id_pelanggan, id_produk, tanggal_pesanan, jumlah,
    varian_rasa, ukuran_plastik, total_harga, status_pesanan
  ) VALUES (
    v_id_pelanggan, v_id_produk_kentang, v_today, 3,
    'Paket Keranjang (2 Varian)', 'Campur Sesuai Item',
    v_grand_total, 'menunggu_diproses'
  ) RETURNING id_pesanan INTO v_id_pesanan_transfer;

  INSERT INTO public.produksi (id_pesanan, id_produk, tanggal_produksi, status_produksi)
    VALUES (v_id_pesanan_transfer, v_id_produk_kentang, v_today, 'menunggu');
  INSERT INTO public.produksi (id_pesanan, id_produk, tanggal_produksi, status_produksi)
    VALUES (v_id_pesanan_transfer, v_id_produk_jengkol, v_today, 'menunggu');

  INSERT INTO public.pembayaran (
    id_pesanan, id_pelanggan, metode_pembayaran,
    tanggal_pembayaran, jumlah_bayar, status_pembayaran,
    bukti_transfer
  ) VALUES (
    v_id_pesanan_transfer, v_id_pelanggan, 'transfer',
    v_today, v_grand_total, 'pending',
    '{"is_cart":true,"items":[{"id_produk":' || v_id_produk_kentang || ',"nama_produk":"Kerupuk Kentang","jumlah":2,"satuan":"Bal","varian_rasa":"Balado Manis Pedas","ukuran_plastik":"1/2 kg","subtotal":' || v_subtotal_kentang || '},{"id_produk":' || v_id_produk_jengkol || ',"nama_produk":"Kerupuk Jengkol","jumlah":1,"satuan":"Bal","varian_rasa":"Original Gurih","ukuran_plastik":"1x25 kg","subtotal":' || v_subtotal_jengkol || '}]}'
  );

  RAISE NOTICE '✅ Selesai! Pelanggan: Budi Santoso (ID: %)', v_id_pelanggan;
  RAISE NOTICE '✅ Grand Total per pesanan: Rp %', v_grand_total;
  RAISE NOTICE '✅ Pesanan Tunai     ID: %', v_id_pesanan_tunai;
  RAISE NOTICE '✅ Pesanan QRIS      ID: %', v_id_pesanan_qris;
  RAISE NOTICE '✅ Pesanan Transfer  ID: %', v_id_pesanan_transfer;
END $$;
