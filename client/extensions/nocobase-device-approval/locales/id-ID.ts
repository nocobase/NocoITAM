import type { DeviceApprovalLocale } from './en-US.js';

const idID: DeviceApprovalLocale = {
  formFeedback: {
    required: 'Isi kolom ini.',
    invalidValue: 'Periksa nilai ini.',
    field: 'Nilai ini ditolak. Periksa lalu coba lagi.',
    invalid: 'Periksa kolom yang ditandai lalu coba lagi.',
    failed: 'Gagal menyimpan. Masukan Anda tetap tersimpan. Coba lagi.',
    network:
      'Tidak dapat terhubung. Periksa koneksi Anda lalu coba lagi. Masukan Anda tetap tersimpan.',
    denied:
      'Akses Anda saat ini tidak dapat mengirim formulir ini. Masukan Anda tetap tersimpan.',
  },
  'deviceApproval.title': 'Otorisasi perangkat',
  'deviceApproval.description':
    'Baris perintah atau perangkat lain meminta untuk masuk sebagai Anda. Setujui hanya jika Anda sendiri yang memulai proses masuk tersebut.',
  'deviceApproval.enterCode': 'Masukkan kode yang ditampilkan perangkat Anda.',
  'deviceApproval.codeLabel': 'Kode',
  'deviceApproval.continue': 'Lanjutkan',
  'deviceApproval.checking': 'Memeriksa kode…',
  'deviceApproval.confirm':
    'Pastikan kode ini sama dengan yang ditampilkan perangkat Anda.',
  'deviceApproval.client': 'Diminta oleh {{client}}',
  'deviceApproval.approve': 'Setujui',
  'deviceApproval.approving': 'Menyetujui…',
  'deviceApproval.deny': 'Tolak',
  'deviceApproval.denying': 'Menolak…',
  'deviceApproval.approved':
    'Perangkat disetujui. Kembali ke terminal Anda untuk melanjutkan; Anda dapat menutup halaman ini.',
  'deviceApproval.denied':
    'Permintaan ditolak. Perangkat tidak masuk; Anda dapat menutup halaman ini.',
  'deviceApproval.expired':
    'Kode ini sudah kedaluwarsa. Mulai lagi proses masuk di perangkat Anda.',
  'deviceApproval.invalid':
    'Kode ini tidak valid. Cocokkan dengan perangkat Anda dan coba lagi.',
  'deviceApproval.notYours': 'Kode ini sedang disetujui oleh akun lain.',
  'deviceApproval.error': 'Terjadi kesalahan. Coba lagi.',
  'deviceApproval.retry': 'Coba lagi',
  'deviceApproval.otherCode': 'Masukkan kode lain',
};

export default idID;
