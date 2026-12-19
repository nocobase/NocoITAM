import type { AdminResource } from './index.js';

// The Indonesian copy of the settings pages' wording (`./index.ts`).
const adminIdID: AdminResource = {
  common: {
    loading: 'Memuat',
    retry: 'Coba lagi',
    signInAgain: 'Masuk lagi',
    loadFailed: 'Tidak dapat memuat {{what}}.',
    forbidden: 'Anda tidak memiliki akses ke {{what}}.',
    sessionEnded: 'Sesi Anda telah berakhir.',
    notFound: 'Catatan ini tidak ada atau telah dihapus.',
    backToList: 'Kembali ke daftar',
    cancel: 'Batal',
    save: 'Simpan',
    create: 'Buat',
    done: 'Selesai',
    actions: 'Tindakan',
    actionsFor: 'Tindakan untuk "{{name}}"',
    refresh: 'Muat ulang',
    loadMore: 'Muat lebih banyak',
    copy: 'Salin',
    copied: 'Tersalin',
    failed: 'Terjadi kesalahan. Coba lagi.',
    network:
      'Server tidak dapat dijangkau. Periksa koneksi Anda dan coba lagi.',
  },
  users: {
    what: 'pengguna',
    invite: 'Undang pengguna',
    managedRole: 'Dikelola oleh aplikasi',
    actions: {
      password: 'Atur ulang kata sandi',
      delete: 'Hapus',
    },
    dialogs: {
      passwordTitle: 'Atur ulang kata sandi',
      passwordDescription:
        'Kata sandi baru untuk "{{name}}". Sesi lainnya tetap masuk; keluarkan juga dari semua sesi jika kata sandi lama bocor.',
      inviteTitle: 'Undang pengguna',
      inviteDescription:
        'Setiap alamat menerima tautan untuk membuat akun, berlaku selama tujuh hari.',
    },
    fields: {
      newPassword: 'Kata sandi baru',
      confirmPassword: 'Konfirmasi kata sandi',
      roles: 'Peran',
      emails: 'Alamat email',
    },
    hints: {
      password: 'Minimal 8 karakter.',
      emails:
        'Satu per baris, atau dipisahkan dengan koma, titik koma, atau spasi.',
      rolesDefault:
        'Setiap pengguna yang masuk juga mendapat akses bawaan, apa pun perannya.',
    },
    errors: {
      name: 'Masukkan nama',
      emailFormat: 'Alamat email tidak valid',
      username:
        'Nama pengguna hanya boleh berisi huruf, angka, titik, tanda hubung, dan garis bawah',
      password: 'Kata sandi memerlukan minimal 8 karakter',
      mismatch: 'Kata sandi tidak cocok',
      roles: 'Pilih setidaknya satu peran',
      emailTaken: 'Alamat email ini sudah digunakan',
      usernameTaken: 'Nama pengguna ini sudah digunakan',
      lastAdministrator:
        'Administrator terakhir tidak dapat kehilangan peran ini.',
      self: 'Anda tidak dapat menghapus diri sendiri.',
      holdsRecords:
        'Pengguna ini masih menangani catatan (penanggung jawab aset atau permintaan terbuka, penanggung jawab orientasi, atau pemberi persetujuan permintaan tertunda), sehingga tidak dapat dihapus. Serahkan dulu kepada orang lain, atau nonaktifkan akunnya saja.',
      personHoldsAssets:
        'Orang yang terhubung dengan pengguna ini masih memegang perangkat, aksesori, atau lisensi, sehingga akun tidak dapat dihapus. Ambil kembali dulu, atau nonaktifkan akunnya saja.',
      emailsRequired: 'Masukkan setidaknya satu alamat',
      emailsInvalid: 'Alamat berikut tidak valid: {{list}}',
      emailsTooMany: 'Undang paling banyak {{max}} alamat sekaligus',
    },
    toasts: {
      password: 'Kata sandi "{{name}}" diatur ulang',
      deleted: 'Pengguna "{{name}}" dihapus',
    },
    confirm: {
      deleteTitle: 'Hapus pengguna "{{name}}"?',
      deleteBody:
        'Tindakan ini tidak dapat dibatalkan. Pengguna yang masih menjadi penanggung jawab catatan tidak dapat dihapus; nonaktifkan saja.',
    },
  },
  invitations: {
    title: 'Undangan tertunda',
    description:
      'Undangan yang belum diterima; setiap tautan hanya dapat digunakan sekali, selama tujuh hari.',
    invitedBy: 'Diundang oleh {{name}} · kedaluwarsa {{date}}',
    pending: 'Tertunda',
    expired: 'Kedaluwarsa',
    resend: 'Kirim ulang',
    copyLink: 'Salin tautan',
    revoke: 'Cabut',
    send: 'Kirim',
    sent: 'Undangan terkirim',
    linkOnly: 'Undangan dibuat; salin tautannya untuk mengirimnya sendiri',
    existing: 'Sudah memiliki akun',
    resultsTitle: 'Undangan',
    revokeTitle: 'Cabut undangan untuk {{email}}?',
    revokeBody: 'Tautan undangan tidak akan berfungsi lagi.',
    revoked: 'Undangan untuk {{email}} dicabut',
    resent: 'Undangan untuk {{email}} dikirim ulang',
    resentLink: 'Tautan baru dibuat; salin untuk mengirimnya sendiri',
    what: 'undangan',
  },
  permissionCheck: {
    someFields: '{{count}} dari {{total}} kolom',
    fieldsTitle: 'Kolom yang dibaca pengguna ini',
    noFields: 'Tidak ada kolom',
  },
  pages: {
    itamSettings:
      'Pengaturan: Umum, MDM, Alur, Penerimaan dari surat jalan, Data demo; Panduan bisnis',
  },
  authz: {
    settings: 'Pengaturan ITAM',
    settingsActions: { read: 'Lihat', update: 'Ubah' },
    collections: {
      manufacturers: 'Produsen',
      vendors: 'Vendor',
      categories: 'Kategori',
      models: 'Model',
      softwareProducts: 'Produk perangkat lunak',
      locations: 'Lokasi',
      departments: 'Departemen',
      onboardingKits: 'Paket karyawan baru',
      people: 'Personel',
      devices: 'Perangkat',
      stockItems: 'Item stok',
      entitlements: 'Lisensi',
      purchaseOrders: 'Pesanan pembelian',
      approvals: 'Persetujuan',
      attachmentLinks: 'Lampiran',
      repairs: 'Perbaikan',
      auditTasks: 'Tugas stock opname',
      disposals: 'Penghapusan',
      purchaseOrderLines: 'Baris pesanan pembelian',
      purchaseReceipts: 'Penerimaan pembelian',
      stockHoldings: 'Kepemilikan stok',
      stockMovements: 'Mutasi stok',
      entitlementSeats: 'Kursi lisensi',
      auditItems: 'Item stock opname',
      disposalDevices: 'Perangkat penghapusan',
      historyEvents: 'Riwayat',
      changeLogs: 'Log perubahan',
      allocations: 'Alokasi',
      reminders: 'Pengingat',
    },
    operations: {
      people: { markLeft: 'Tandai keluar' },
      devices: {
        assign: 'Serahkan',
        return: 'Kembalikan',
        transfer: 'Pindahtangankan',
        loan: 'Pinjamkan',
        reserve: 'Cadangkan',
        correctStatus: 'Koreksi status',
        export: 'Ekspor',
      },
      stockItems: {
        issue: 'Keluarkan dan ambil kembali',
        stockIn: 'Masukkan stok',
        export: 'Ekspor',
      },
      entitlements: {
        assignSeat: 'Berikan dan tarik kembali kursi',
        viewKey: 'Tampilkan kunci',
        export: 'Ekspor',
      },
      purchaseOrders: {
        submit: 'Ajukan untuk persetujuan',
        approve: 'Setujui atau tolak',
        order: 'Tandai sudah dipesan',
        receive: 'Terima',
        export: 'Ekspor',
      },
      approvals: { decide: 'Setujui atau tolak' },
      repairs: { complete: 'Selesaikan perbaikan' },
      auditTasks: {
        start: 'Mulai stock opname',
        count: 'Catat hasil penghitungan',
        finish: 'Selesaikan hitungan',
        resolve: 'Selesaikan perbedaan',
        cancel: 'Batalkan hitungan',
        export: 'Ekspor',
      },
      disposals: {
        submit: 'Ajukan untuk persetujuan',
        approve: 'Setujui atau tolak',
        execute: 'Laksanakan penghapusan',
        export: 'Ekspor',
      },
    },
  },
  notificationTemplates: {
    categories: {
      devices: 'Perangkat',
      people: 'Orang',
      comments: 'Komentar',
    },
    itamLanguage:
      'Dalam bahasa bawaan aplikasi, apa pun bahasa antarmuka penerima; teks komentar ditampilkan sebagaimana ditulis.',
    items: {
      loanOverdue: {
        name: 'Peminjaman terlambat',
        trigger:
          'Pemeriksaan malam hari menemukan perangkat yang dipinjam melewati tanggal pengembalian yang diharapkan.',
        recipients: 'Penanggung jawab perangkat.',
        rule: 'Sekali per perangkat dan tanggal pengembalian; peminjaman yang tetap terlambat tidak diberitahukan lagi.',
        variables: {
          deviceNo: 'Nomor perangkat.',
          date: 'Tanggal pengembalian yang diharapkan.',
        },
      },
      leaverRecovery: {
        name: 'Pengembalian karyawan keluar',
        trigger:
          'Tugas malam hari menyiapkan pengembalian untuk orang yang ditandai keluar namun masih memegang perangkat, stok, atau kursi lisensi.',
        recipients:
          'Setiap penanggung jawab sebagian aset tersebut, hanya diberi tahu bagiannya sendiri.',
        rule: 'Sekali per karyawan keluar dan penanggung jawab.',
        variables: {
          name: 'Nama karyawan yang keluar.',
          count: 'Berapa banyak asetnya yang harus diselesaikan penerima.',
        },
      },
      commentMentioned: {
        name: 'Disebut dalam komentar',
        trigger: 'Komentar pada sebuah catatan menyebut rekan dengan @.',
        recipients: 'Setiap rekan yang disebut.',
        rule: 'Sekali per komentar dan orang.',
        variables: {
          actor: 'Penulis komentar.',
          title: 'Catatan yang dikomentari.',
          text: 'Komentar, dipersingkat, dengan kata-kata penulisnya sendiri.',
        },
      },
      commentReplied: {
        name: 'Balasan di utas komentar',
        trigger:
          'Seseorang mengomentari catatan yang sudah dikomentari orang lain.',
        recipients:
          'Semua yang pernah menulis di utas; yang di-@ dalam balasan menerima notifikasi sebutan sebagai gantinya.',
        rule: 'Sekali per komentar dan orang.',
        variables: {
          actor: 'Penulis komentar.',
          title: 'Catatan yang dikomentari.',
          text: 'Komentar, dipersingkat, dengan kata-kata penulisnya sendiri.',
        },
      },
    },
  },
};

export default adminIdID;
