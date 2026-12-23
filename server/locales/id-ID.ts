import type { AppServerResource } from './en-US.js';

const idID: AppServerResource = {
  notifications: {
    approvalRequested: 'Persetujuan diminta: {{title}}',
    commentMentioned: '{{actor}} menyebut Anda di {{title}}',
    commentReplied: '{{actor}} membalas di {{title}}',
    approvalApproved: 'Disetujui: {{title}}',
    approvalRejected: 'Ditolak: {{title}}',
    approvalBody: 'Sebuah permintaan menunggu keputusan Anda',
    approvalNoComment: 'Pemberi persetujuan tidak menulis komentar',
    auditStarted: 'Stock opname dimulai: {{name}}',
    auditStartedBody: 'Direncanakan hingga {{date}}',
    loanOverdue: 'Peminjaman terlambat: {{deviceNo}}',
    loanOverdueBody: 'Seharusnya kembali pada {{date}}',
    leaverRecovery: 'Ambil kembali aset dari {{name}}',
    leaverRecoveryBody:
      '{{count}} aset yang dipegangnya menjadi tanggung jawab Anda',
  },
  scheduler: {
    deviceSync: {
      title: 'Sinkronisasi perangkat',
      description:
        'Mengambil daftar perangkat dari platform MDM yang terhubung (Intune, Jamf Pro), memperbarui informasi MDM, dan menautkan perangkat di register berdasarkan nomor seri. Tidak melakukan apa pun jika tidak ada platform yang terhubung.',
    },
    leavers: {
      title: 'Pembaruan status kepegawaian',
      description:
        'Menandai karyawan baru sebagai aktif saat hari pertamanya tiba, dan orang yang mencapai tanggal keluar sebagai sudah keluar. Berjalan sebelum pemeliharaan harian, sehingga pengingat hari itu menampilkan aset yang masih dipegang mereka.',
    },
    daily: {
      title: 'Pemeliharaan aset harian',
      description:
        'Memperpanjang tanggal berakhir langganan yang diperpanjang otomatis, melepas reservasi kedaluwarsa, dan memperbarui pengingat “Perlu perhatian” di ruang kerja.',
    },
    monthly: {
      title: 'Penyusutan aset bulanan',
      description:
        'Menghitung ulang nilai buku dan akumulasi penyusutan setiap perangkat sesuai metode penyusutannya.',
    },
    prune: {
      title: 'Bersihkan tanda terima pengiriman',
      description:
        'Menghapus tanda terima kedaluwarsa yang dipakai untuk mencegah pengiriman ganda.',
    },
  },
};

export default idID;
