import type { AdminResource } from './index.js';

// The Indonesian copy of the settings pages' wording (`./index.ts`).
const adminIdID: AdminResource = {
  pages: {
    itamSettings:
      'Pengaturan: Umum, MDM, Penerimaan dari surat jalan, Data demo; Panduan bisnis',
  },
  authz: {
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
      purchases: 'Pembelian',
      disposals: 'Penghapusan',
      audits: 'Stock opname',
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
      approvalRequested: {
        trigger: 'Sebuah permintaan diajukan untuk disetujui.',
        recipients: 'Penyetuju yang dipilih saat pengajuan.',
        rule: 'Sekali per pengajuan.',
        variables: { title: 'Nomor dan deskripsi permintaan.' },
      },
      approvalApproved: {
        trigger: 'Penyetuju menyetujui permintaan.',
        recipients:
          'Penanggung jawab permintaan, kecuali jika ia sendiri yang memutuskan.',
        rule: 'Sekali per keputusan.',
        variables: {
          title: 'Nomor dan deskripsi permintaan.',
          comment: 'Komentar penyetuju sebagaimana ditulis.',
        },
      },
      approvalRejected: {
        trigger: 'Penyetuju menolak permintaan.',
        recipients:
          'Penanggung jawab permintaan, kecuali jika ia sendiri yang memutuskan.',
        rule: 'Sekali per keputusan.',
        variables: {
          title: 'Nomor dan deskripsi permintaan.',
          comment: 'Komentar penyetuju sebagaimana ditulis.',
        },
      },
      purchaseRequested: { name: 'Pesanan pembelian menunggu persetujuan' },
      purchaseApproved: { name: 'Pesanan pembelian disetujui' },
      purchaseRejected: { name: 'Pesanan pembelian ditolak' },
      disposalRequested: { name: 'Penghapusan menunggu persetujuan' },
      disposalApproved: { name: 'Penghapusan disetujui' },
      disposalRejected: { name: 'Penghapusan ditolak' },
      auditStarted: {
        name: 'Stock opname dimulai',
        trigger: 'Stock opname dimulai.',
        recipients: 'Orang yang menghitung, kecuali yang memulainya.',
        rule: 'Sekali per stock opname dan orang.',
        variables: {
          name: 'Nama stock opname.',
          date: 'Tanggal selesai yang direncanakan.',
        },
      },
    },
  },
};

export default adminIdID;
