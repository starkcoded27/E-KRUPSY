import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PembungkusQcModal from '@/app/dashboard/staff-pembungkus/components/pembungkus-qc-modal';
import { ProduksiItem } from '@/app/dashboard/staff-pembungkus/types';

const sampleProduksi: ProduksiItem = {
  id_produksi: 12,
  id_pesanan: 105,
  id_produk: 3,
  tanggal_produksi: '2026-12-20',
  status_produksi: 'Menunggu QC',
  produk: {
    nama_produk: 'Kerupuk Udang Super',
    satuan: 'Bal',
  },
};

function createProps(overrides: Partial<React.ComponentProps<typeof PembungkusQcModal>> = {}) {
  return {
    verifTarget: sampleProduksi,
    qcStatus: 'Lolos Verifikasi',
    setQcStatus: jest.fn(),
    qcNotes: 'Kerenyahan dan rasa sesuai standar pabrik.',
    setQcNotes: jest.fn(),
    verifErrors: {},
    isLoading: false,
    onClose: jest.fn(),
    onSubmit: jest.fn((e) => {
      e.preventDefault();
      return Promise.resolve();
    }),
    ...overrides,
  };
}

describe('Unit 2 (Core Produksi QC .tsx): PembungkusQcModal', () => {
  it('[Positive] menampilkan info pesanan/produk, memilih status QC, mengisi catatan, dan mengirim form verifikasi', async () => {
    const user = userEvent.setup();
    const props = createProps();

    render(<PembungkusQcModal {...props} />);

    // Informasi target QC tampil
    expect(screen.getByText('Verifikasi Mutu & QC')).toBeInTheDocument();
    expect(screen.getByText(/Pesanan #105/i)).toBeInTheDocument();
    expect(screen.getByText(/Kerupuk Udang Super/i)).toBeInTheDocument();

    // Ubah status ke Cacat / Rusak lalu kembali ke Lolos Verifikasi
    await user.click(screen.getByRole('button', { name: /Cacat \/ Rusak/i }));
    expect(props.setQcStatus).toHaveBeenCalledWith('Cacat / Tidak Sesuai');

    await user.click(screen.getByRole('button', { name: /Lolos Verifikasi/i }));
    expect(props.setQcStatus).toHaveBeenCalledWith('Lolos Verifikasi');

    // Ketik catatan QC
    const textarea = screen.getByPlaceholderText(/Contoh: Kerenyahan/i);
    await user.type(textarea, ' OK');
    expect(props.setQcNotes).toHaveBeenCalled();

    // Submit verifikasi
    await user.click(screen.getByRole('button', { name: 'Simpan Verifikasi' }));
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
  });

  it('[Negative] tidak merender modal saat verifTarget=null dan menampilkan pesan error validasi saat verifErrors ada', () => {
    // Kasus verifTarget null
    const { container } = render(
      <PembungkusQcModal {...createProps({ verifTarget: null })} />
    );
    expect(container.firstChild).toBeNull();

    // Kasus ada pesan error validasi dan status Cacat / Tidak Sesuai terpilih
    render(
      <PembungkusQcModal
        {...createProps({
          qcStatus: 'Cacat / Tidak Sesuai',
          qcNotes: '',
          verifErrors: { keterangan: 'Catatan pemeriksaan fisik wajib diisi.' },
        })}
      />
    );
    expect(screen.getByText('Catatan pemeriksaan fisik wajib diisi.')).toBeInTheDocument();
  });

  it('[Edge Case] menonaktifkan tombol submit saat isLoading=true dan memicu onClose saat Batal diklik', async () => {
    const user = userEvent.setup();
    const loadingProps = createProps({ isLoading: true });

    render(<PembungkusQcModal {...loadingProps} />);

    const submitBtn = screen.getByRole('button', { name: 'Menyimpan...' });
    expect(submitBtn).toBeDisabled();
    await user.click(submitBtn);
    expect(loadingProps.onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Batal' }));
    expect(loadingProps.onClose).toHaveBeenCalledTimes(1);
  });
});
