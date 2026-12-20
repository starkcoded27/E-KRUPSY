import { generateChartData } from '@/lib/chart-data';

describe('Unit 4: generateChartData (lib/chart-data.ts)', () => {
  const refDate = new Date(2026, 10, 10); // 10 Nov 2026

  it('[Positive] menghitung summary omset, lunas, pending, dan pengelompokan periode dengan benar', () => {
    const orders = [
      {
        tanggal_pesanan: '2026-11-10',
        total_harga: 200000,
        status_pesanan: 'selesai',
        pembayaran: [{ status_pembayaran: 'lunas' }],
      },
      {
        tanggal_pesanan: '2026-11-10',
        total_harga: 150000,
        status_pesanan: 'diproses',
        pembayaran: [{ status_pembayaran: 'menunggu_verifikasi' }],
      },
    ];

    const chart = generateChartData(orders, refDate);

    expect(chart.summary).toEqual({
      totalOmset: 350000,
      totalLunas: 200000,
      totalPending: 150000,
      totalTransaksi: 2,
    });
    expect(chart.harian).toHaveLength(7);
    expect(chart.mingguan).toHaveLength(5);
    expect(chart.bulanan).toHaveLength(12);
    expect(chart.tahunan).toHaveLength(4);
  });

  it('[Negative] mengabaikan pesanan berstatus dibatalkan dari perhitungan omset dan transaksi', () => {
    const orders = [
      {
        tanggal_pesanan: '2026-11-10',
        total_harga: 500000,
        status_pesanan: 'dibatalkan',
        pembayaran: [{ status_pembayaran: 'lunas' }],
      },
      {
        tanggal_pesanan: '2026-11-10',
        total_harga: 100000,
        status_pesanan: 'selesai',
        pembayaran: [{ status_pembayaran: 'lunas' }],
      },
    ];

    const chart = generateChartData(orders, refDate);

    expect(chart.summary.totalOmset).toBe(100000);
    expect(chart.summary.totalTransaksi).toBe(1);
  });

  it('[Edge Case] menangani array kosong, tanggal acuan otomatis di masa depan, hari Minggu, dan pesanan di luar rentang', () => {
    const emptyChart = generateChartData([], refDate);
    expect(emptyChart.summary).toEqual({
      totalOmset: 0,
      totalLunas: 0,
      totalPending: 0,
      totalTransaksi: 0,
    });

    // Tanpa customRefDate dengan tanggal masa depan (menutup cabang refTime otomatis)
    const futureChart = generateChartData([
      {
        tanggal_pesanan: '2099-05-10',
        total_harga: 75000,
        status_pesanan: 'selesai',
        pembayaran: [{ status_pembayaran: 'lunas' }],
      },
      {
        tanggal_pesanan: '2000-01-01', // di luar rentang harian/mingguan/bulanan/tahunan 2099
        total_harga: 25000,
        status_pesanan: 'baru',
      },
    ]);
    expect(futureChart.summary.totalOmset).toBe(100000);
    expect(futureChart.summary.totalLunas).toBe(75000);
    expect(futureChart.summary.totalPending).toBe(25000);

    // Uji dengan refDate tepat di hari Minggu (day === 0)
    const sundayChart = generateChartData(
      [{ tanggal_pesanan: '2026-11-08', total_harga: 50000, status_pesanan: 'selesai' }],
      new Date(2026, 10, 8)
    );
    expect(sundayChart.summary.totalTransaksi).toBe(1);
  });
});
