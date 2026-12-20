import React from 'react';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PelangganCartDrawer from '@/app/dashboard/pelanggan/components/pelanggan-cart-drawer';
import { CartItem } from '@/app/dashboard/pelanggan/types';

const sampleCart: CartItem[] = [
  {
    cart_id: 'cart-1',
    produk: {
      id_produk: 1,
      nama_produk: 'Kerupuk Udang Super',
      satuan: 'Bal',
      harga: 100000,
      stok: 20,
      deskripsi: 'Kerupuk udang gurih',
      gambar_url: '/img/udang.jpg',
    },
    jumlah: 2,
    varian_rasa: 'balado',
    ukuran_plastik: '1/2 kg',
    harga_per_bal: 174000,
    total_harga: 348000,
  },
  {
    cart_id: 'cart-2',
    produk: {
      id_produk: 2,
      nama_produk: 'Kerupuk Kentang',
      satuan: 'Bal',
      harga: 90000,
      stok: 15,
      deskripsi: 'Kerupuk kentang renyah',
    },
    jumlah: 1,
    varian_rasa: 'keju',
    ukuran_plastik: '12x25 kg',
    harga_per_bal: 160000,
    total_harga: 160000,
  },
];

function createDefaultProps(overrides: Partial<React.ComponentProps<typeof PelangganCartDrawer>> = {}) {
  return {
    isOpen: true,
    cart: sampleCart,
    cartMetode: 'tunai',
    setCartMetode: jest.fn(),
    isSubmittingCart: false,
    onClose: jest.fn(),
    onClearCart: jest.fn(),
    onRemoveItem: jest.fn(),
    onUpdateQty: jest.fn(),
    onCheckout: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('Unit 5 (Core UI .tsx): PelangganCartDrawer (keranjang & checkout)', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('[Positive] merender daftar item keranjang, menghitung total bal/harga, dan memicu aksi qty, hapus, metode bayar, dan checkout', async () => {
    const user = userEvent.setup();
    const props = createDefaultProps();

    render(<PelangganCartDrawer {...props} />);

    // Memastikan item & ringkasan total tampil
    expect(screen.getByText('Keranjang Belanja')).toBeInTheDocument();
    expect(screen.getByText('2 varian kerupuk siap dipesan')).toBeInTheDocument();
    expect(screen.getByText('Kerupuk Udang Super')).toBeInTheDocument();
    expect(screen.getByText('Rasa: Balado Manis Pedas')).toBeInTheDocument();
    expect(screen.getByText('Total Pembayaran (3 Bal):')).toBeInTheDocument();
    expect(screen.getByText(`Rp ${(508000).toLocaleString('id-ID')}`)).toBeInTheDocument();

    // Ubah metode pembayaran ke Transfer Bank
    await user.click(screen.getByRole('button', { name: 'Transfer Bank' }));
    expect(props.setCartMetode).toHaveBeenCalledWith('transfer');

    // Hapus 1 item
    const deleteButtons = screen.getAllByTitle('Hapus item ini');
    await user.click(deleteButtons[0]);
    expect(props.onRemoveItem).toHaveBeenCalledWith('cart-1');

    // Kosongkan keranjang & checkout
    await user.click(screen.getByRole('button', { name: 'Kosongkan' }));
    expect(props.onClearCart).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Checkout & Pesan Semua/i }));
    expect(props.onCheckout).toHaveBeenCalledTimes(1);
  });

  it('[Positive] menampilkan daftar rekening resmi saat metode transfer dan menyalin nomor rekening', async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const props = createDefaultProps({ cartMetode: 'transfer' });

    render(<PelangganCartDrawer {...props} />);

    expect(screen.getByText('Pilihan Rekening Resmi Pabrik Kerupuk Diansyah:')).toBeInTheDocument();
    expect(screen.getByText('Bank BCA')).toBeInTheDocument();

    const salinButtons = screen.getAllByRole('button', { name: 'Salin' });
    await user.click(salinButtons[0]);
    expect(screen.getByText('Tersalin')).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(2500);
    });
    expect(screen.queryByText('Tersalin')).not.toBeInTheDocument();
  });

  it('[Negative] tidak merender apa pun saat isOpen=false dan menonaktifkan checkout saat isSubmittingCart=true', async () => {
    // Kasus tertutup
    const closedProps = createDefaultProps({ isOpen: false });
    const { container } = render(<PelangganCartDrawer {...closedProps} />);
    expect(container.firstChild).toBeNull();

    // Kasus sedang submit checkout (mencegah klik dobel)
    const user = userEvent.setup();
    const submittingProps = createDefaultProps({ isSubmittingCart: true });
    render(<PelangganCartDrawer {...submittingProps} />);

    const submitBtn = screen.getByRole('button', { name: /Memproses.../i });
    expect(submitBtn).toBeDisabled();
    await user.click(submitBtn);
    expect(submittingProps.onCheckout).not.toHaveBeenCalled();
  });

  it('[Edge Case] menampilkan state keranjang kosong dan memicu onUpdateQty (+ / -) serta onClose', async () => {
    const user = userEvent.setup();

    // Kasus keranjang kosong
    const emptyProps = createDefaultProps({ cart: [] });
    const { unmount } = render(<PelangganCartDrawer {...emptyProps} />);
    expect(screen.getByText('Keranjang Masih Kosong')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kosongkan' })).not.toBeInTheDocument();
    unmount();

    // Kasus update qty (- dan +) dan tutup drawer
    const props = createDefaultProps({ cart: [sampleCart[0]] });
    render(<PelangganCartDrawer {...props} />);

    // Tombol - dan + berada tepat sebelum & sesudah angka qty
    const qtyEl = screen.getByText('2');
    const qtyContainer = qtyEl.parentElement!;
    const buttons = qtyContainer.querySelectorAll('button');
    await user.click(buttons[0]); // -1
    await user.click(buttons[1]); // +1

    expect(props.onUpdateQty).toHaveBeenNthCalledWith(1, 'cart-1', -1);
    expect(props.onUpdateQty).toHaveBeenNthCalledWith(2, 'cart-1', 1);

    await user.click(screen.getByRole('button', { name: 'Kembali Belanja' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
