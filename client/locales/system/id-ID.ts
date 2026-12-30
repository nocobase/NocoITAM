import settings from './settings-id-ID.js';
import type { SystemResource } from './en-US.js';
import deviceApprovalIdID from '#extensions/nocobase-device-approval/locales/id-ID';

/** The Indonesian copy of what the template ships; see `./en-US.ts`. */
const systemIdID: SystemResource = {
  'network.offline': 'Anda sedang offline. Periksa koneksi jaringan Anda.',
  'network.unstable':
    'Koneksi jaringan tidak stabil sehingga halaman belum dapat diperbarui otomatis. Menyambungkan kembali…',
  'network.retry': 'Coba lagi sekarang',
  'network.showMore': 'Tampilkan pemberitahuan lengkap',
  'network.showLess': 'Tampilkan lebih sedikit',
  'navigation.contentFailed': 'Navigasi ini tidak dapat dimuat.',
  databaseExplorer: {
    title: 'Penjelajah basis data',
    description: 'Telusuri koneksi basis data, tabel, dan kolom aplikasi.',
    connection: 'Koneksi',
    chooseConnection: 'Pilih koneksi',
    defaultConnection: 'Bawaan',
    schemaManagement: {
      managed: 'Dikelola oleh aplikasi',
      external: 'Dikelola secara eksternal',
    },
    tables: 'Tabel',
    tablesIn: 'Tabel di {{connection}}',
    searchTables: 'Cari berdasarkan nama atau judul tabel',
    clearSearch: 'Hapus pencarian',
    tableCount_one: '{{count}} tabel',
    tableCount_other: '{{count}} tabel',
    tablesMatched_one: '{{count}} dari {{total}} tabel cocok',
    tablesMatched_other: '{{count}} dari {{total}} tabel cocok',
    loadingTables_one: 'Memuat tabel… {{count}} sudah dibaca',
    loadingTables_other: 'Memuat tabel… {{count}} sudah dibaca',
    truncated_one:
      'Hanya {{count}} tabel pertama yang ditampilkan; pencarian hanya mencakup tabel tersebut.',
    truncated_other:
      'Hanya {{count}} tabel pertama yang ditampilkan; pencarian hanya mencakup tabel-tabel tersebut.',
    partial_one:
      'Pemuatan berhenti setelah {{count}} tabel; pencarian hanya mencakup tabel yang sudah dimuat.',
    partial_other:
      'Pemuatan berhenti setelah {{count}} tabel; pencarian hanya mencakup tabel yang sudah dimuat.',
    selectedHidden:
      'Tabel yang sedang dibuka, “{{table}}”, tidak cocok dengan pencarian.',
    kind: {
      table: 'Tabel',
      view: 'View',
      materializedView: 'Materialized view',
    },
    kindLabel: 'Jenis',
    collectionName: 'Nama',
    tableName: 'Tabel',
    schema: 'Skema',
    fields: 'Kolom',
    fieldsOf: 'Kolom {{table}}',
    searchFields: 'Cari berdasarkan nama, judul, atau tipe kolom',
    fieldCount_one: '{{count}} kolom',
    fieldCount_other: '{{count}} kolom',
    fieldsMatched_one: '{{count}} dari {{total}} kolom cocok',
    fieldsMatched_other: '{{count}} dari {{total}} kolom cocok',
    column: {
      field: 'Kolom',
      type: 'Tipe',
      nullable: 'Boleh kosong',
      references: 'Referensi',
    },
    primaryKey: 'Kunci primer',
    yes: 'Ya',
    no: 'Tidak',
    notReported: 'Tidak dilaporkan',
    notApplicable: 'Tidak berlaku',
    relationNullable: 'Relasi, bukan kolom basis data',
    nullableTag: {
      yes: 'Boleh kosong',
      no: 'Tidak boleh kosong',
      unknown: 'Boleh kosong atau tidak, tidak dilaporkan',
    },
    none: 'Tidak ada',
    warnings_one: '{{count}} catatan pemeriksaan',
    warnings_other: '{{count}} catatan pemeriksaan',
    warningDescription: 'Beberapa detail mungkin tidak lengkap.',
    backToTables: 'Semua tabel',
    selectTable: 'Pilih tabel untuk melihat kolomnya.',
    loading: 'Memuat',
    signIn: 'Masuk',
    retry: 'Coba lagi',
    notice: {
      unauthenticated: 'Sesi berakhir',
      forbidden: 'Anda tidak memiliki izin untuk menelusuri basis data',
      connectionNotFound: 'Koneksi ini tidak ada',
      tableNotFound: 'Tabel ini tidak ada pada koneksi tersebut',
      unavailable: 'Basis data sedang tidak tersedia',
      failed: 'Tidak dapat memuat informasi basis data',
      noConnections: 'Belum ada koneksi basis data yang dikonfigurasi',
      noTables: 'Koneksi ini tidak memiliki tabel',
      noFields: 'Tabel ini tidak memiliki kolom',
      unresolvable:
        'Definisi tersimpan tabel ini tidak cocok dengan database sehingga tidak dapat ditampilkan. Minta administrator untuk mencocokkannya.',
      nameConflict:
        'Nama sebuah tabel tidak sesuai dengan aturan penamaan koneksi, atau dua tabel mendapat nama yang sama menurut aturan itu, sehingga tabel tidak dapat didaftar. Ganti nama tabel atau ubah pengaturan penamaan koneksi.',
      tableNameConflict:
        'Nama tabel ini tidak sesuai dengan aturan penamaan koneksi atau menghasilkan nama yang sama dengan tabel lain, sehingga detailnya tidak dapat ditampilkan. Ganti nama tabel atau ubah pengaturan penamaan koneksi.',
      readDenied: 'Akun database tidak diizinkan membaca skema ini',
      invalidRequest: 'Database menolak permintaan ini',
      timeout: 'Database tidak merespons tepat waktu',
    },
    hint: {
      noConnections:
        'Tambahkan di database.connections pada config.yml, lalu mulai ulang aplikasi.',
      noTables: 'Tabel akan muncul di sini setelah dibuat di basis data ini.',
      noFields: 'Kolom akan muncul di sini setelah ditambahkan ke tabel ini.',
    },
    refresh: 'Segarkan',
    tableComment: 'Komentar:',
    structureView: 'Tampilan struktur',
    view: { logical: 'Definisi logis', physical: 'Struktur fisik' },
    attribute: {
      default: 'Bawaan {{value}}',
      autoIncrement: 'Naik otomatis',
      unique: 'Unik',
      length: 'Panjang {{value}}',
      precision: 'Presisi {{value}}',
      values_one: '{{count}} opsi',
      values_other: '{{count}} opsi',
    },
    relation: {
      belongsTo: 'Banyak ke satu',
      hasOne: 'Satu ke satu',
      hasMany: 'Satu ke banyak',
      belongsToMany: 'Banyak ke banyak',
    },
    indexes: 'Indeks',
    constraints: 'Batasan',
    itemCount_one: '{{count}} item',
    itemCount_other: '{{count}} item',
    index: { partial: 'Parsial', valid: 'Valid', invalid: 'Tidak valid' },
    sql: {
      viewDefinition: 'Definisi view (SQL hanya baca)',
      copy: 'Salin SQL',
      copied: 'SQL disalin',
      copyFailed: 'SQL tidak dapat disalin',
      expand: 'Tampilkan semua',
      collapse: 'Tampilkan lebih sedikit',
    },
    physical: {
      loading: 'Membaca struktur fisik',
      columns: 'Kolom fisik',
      foreignKeys: 'Kunci asing',
      indexes: 'Indeks',
      constraints: 'Batasan unik dan pemeriksaan',
      noDefault: 'Tidak ada nilai bawaan',
    },
    warning: {
      partial: 'Hanya sebagian {{aspect}} yang dapat dibaca.',
      incomplete: 'Hanya sebagian {{aspect}} yang dapat dibaca.',
      unsupported: 'Database ini tidak menyediakan {{aspect}}.',
      jsonDefault:
        'Nilai bawaan sebuah kolom JSON bukan JSON yang valid; nilai ditampilkan seperti yang ditulis database.',
    },
    aspect: {
      columns: 'kolom fisik',
      primaryKey: 'kunci primer',
      uniqueConstraints: 'batasan unik',
      indexes: 'indeks',
      foreignKeys: 'kunci asing',
      checkConstraints: 'batasan pemeriksaan',
      comments: 'komentar',
      viewDefinition: 'definisi view',
      unknown: 'struktur',
    },
  },
  pendingFeedback: {
    working: 'Memproses…',
    longWait:
      'Ini memakan waktu lebih lama dari biasanya. Anda dapat terus menunggu.',
  },
  taskProgress: {
    queued: 'Menunggu dimulai',
    running: 'Sedang berjalan',
    completed: 'Selesai',
    failed: 'Gagal',
    canceled: 'Dibatalkan',
    count: '{{processed}} dari {{total}}',
    processed: '{{processed}} diproses',
    background: 'Tugas tetap berjalan meskipun Anda meninggalkan halaman ini.',
  },
  listFeedback: {
    loading: 'Memuat',
    forbidden: 'Akses ditolak',
    unauthenticated: 'Sesi berakhir',
    refreshFailed: 'Gagal memperbarui; menampilkan data sebelumnya',
    retry: 'Coba lagi',
    retrying: 'Mencoba lagi…',
    clear: 'Hapus filter',
    signIn: 'Masuk',
  },
  flowDiagram: {
    controls: 'Kontrol diagram',
    fitView: 'Sesuaikan dengan tampilan',
    fullscreen: 'Layar penuh',
    exitFullscreen: 'Keluar dari layar penuh',
    escapeHint: 'Tekan Escape untuk keluar',
    leavesTo: 'Menuju ke',
    arrivesFrom: 'Datang dari',
    otherRoutes: 'Rute lainnya',
    minimap: 'Ikhtisar diagram',

    configure: 'Atur',
    overview: 'Ikhtisar diagram',
    actualSize: 'Ukuran sebenarnya',
    states: 'Status',
    transitions: 'Transisi',
    configurable: 'Parameter',
    current: 'Saat ini',
    visited: 'Telah dilalui',
    initial: 'Awal',
    final: 'Akhir',
    state: 'Status',
    zoomOut: 'Perkecil',
    zoomIn: 'Perbesar',
    fit: 'Sesuaikan dengan tampilan',

    empty: 'Tidak ada status untuk ditampilkan.',
    loading: 'Menata diagram…',
    failed: 'Tidak dapat menata diagram ini.',
    nodeHelp: 'Tekan Enter atau Spasi untuk memilih status.',
    edgeHelp: 'Tekan Enter atau Spasi untuk memilih transisi.',
  },
  settings,

  'auth.passwordResetSuccess':
    'Kata sandi Anda telah diatur ulang. Masuk dengan kata sandi baru Anda.',
  'auth.requestNewResetLink': 'Minta tautan atur ulang baru',

  // The UI Library block of the `/device` page; the keys below may reword it.
  ...deviceApprovalIdID,
  'auth.welcome': 'Selamat datang kembali',
  'auth.loginDescription':
    'Masuk dengan nama pengguna atau email dan kata sandi Anda.',
  'auth.registerTitle': 'Buat akun',
  'auth.registerDescription': 'Buat akun untuk memulai.',
  'auth.registrationAccepted': 'Permintaan pendaftaran terkirim',
  'auth.registrationGuidance':
    'Coba masuk dengan nama pengguna dan kata sandi yang Anda kirimkan. Jika email ini sudah memiliki akun, detail baru tidak akan berlaku. Masuk dengan akun asli Anda atau pulihkan kata sandi. Sebelum masuk, ikuti petunjuk verifikasi dari aplikasi jika ada.',
  'auth.forgotTitle': 'Lupa kata sandi',
  'auth.forgotDescription':
    'Masukkan email Anda dan kami akan mengirim tautan atur ulang jika akunnya ada.',
  'auth.passwordResetUnavailable':
    'Atur ulang kata sandi mandiri tidak diaktifkan. Hubungi administrator untuk mengatur ulang kata sandi Anda.',
  'auth.capabilityLoadFailed':
    'Tidak dapat memeriksa ketersediaan atur ulang kata sandi.',
  'auth.retry': 'Coba lagi',
  'auth.loading': 'Memuat',
  'auth.resetDescription': 'Pilih kata sandi baru untuk akun Anda.',
  'auth.resetTitle': 'Atur ulang kata sandi',
  'auth.identifier': 'Nama pengguna atau email',
  'auth.password': 'Kata sandi',
  'auth.signIn': 'Masuk',
  'auth.signingIn': 'Sedang masuk…',
  'auth.hidePassword': 'Sembunyikan kata sandi',
  'auth.showPassword': 'Tampilkan kata sandi',
  'auth.forgotLink': 'Lupa kata sandi?',
  'auth.noAccount': 'Belum punya akun?',
  'auth.signUp': 'Daftar',
  'auth.createAccount': 'Buat akun',
  'auth.creatingAccount': 'Membuat akun…',
  'auth.name': 'Nama',
  'auth.username': 'Nama pengguna',
  'auth.email': 'Email',
  'auth.confirmPassword': 'Konfirmasi kata sandi',
  'auth.existingAccount': 'Sudah punya akun?',
  'auth.passwordMismatch': 'Kata sandi tidak cocok.',
  'auth.resetting': 'Mengatur ulang…',
  'auth.newPassword': 'Kata sandi baru',
  'auth.confirmNewPassword': 'Konfirmasi kata sandi baru',
  'auth.invalidResetLink':
    'Tautan atur ulang kata sandi ini tidak valid atau sudah kedaluwarsa.',
  'auth.backToSignIn': 'Kembali ke halaman masuk',
  'auth.sendResetLink': 'Kirim tautan atur ulang',
  'auth.sending': 'Mengirim…',
  'auth.resetSent': 'Jika akunnya ada, tautan atur ulang telah dikirim.',
  'auth.rememberPassword': 'Ingat kata sandi Anda?',
  'auth.methods': 'Metode masuk',
  'auth.or': 'Atau lanjutkan dengan',
  'auth.continueWith': 'Lanjutkan dengan {provider}',
  'auth.about': 'Tentang aplikasi ini',
  'auth.platform': 'Platform aplikasi berbasis AI',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Build reliable business systems',
  'auth.marketingDescription':
    'Berikan AI kerangka frontend yang fleksibel untuk membentuk setiap pengalaman, sementara NocoBase mengamankan data, izin, dan tata kelola di bawahnya.',
  'auth.frontend': 'Frontend berbasis AI',
  'auth.frontendDescription':
    'Susun antarmuka dengan bebas di atas kerangka yang fleksibel.',
  'auth.foundation': 'Fondasi NocoBase',
  'auth.foundationDescription':
    'Data, kontrol akses, dan tata kelola yang andal.',
  'auth.extensible': 'Dapat diperluas',
  'auth.extensibleDescription':
    'Sesuaikan lewat konfigurasi, titik ekstensi, plugin, atau dengan mengambil alih bagian kode sumber.',
  'auth.marketingFooter': 'Bebas di atas. Tenang di bawah.',
  'status.loading': 'Memuat',
  'status.refreshing': 'Memperbarui',
  'status.loadingPage': 'Memuat halaman',
  'status.denied': 'Akses ditolak',
  'status.pageFailed': 'Tidak dapat memuat halaman',
  'status.retry': 'Coba lagi',
  'status.reloadPage': 'Muat ulang halaman',
  'status.retryFailedDescription':
    'Masih tidak dapat dimuat. Memuat ulang seluruh halaman mungkin membantu; perubahan yang belum disimpan di halaman ini bisa hilang.',
  'navigation.brandHome': 'Beranda NocoBase',
  'routeOverlay.close': 'Tutup',
  'routeOverlay.discardTitle': 'Buang perubahan?',
  'routeOverlay.discardDescription':
    'Perubahan Anda belum disimpan dan akan hilang.',
  'routeOverlay.keepEditing': 'Lanjutkan mengedit',
  'routeOverlay.discard': 'Buang',
  'status.deniedDescription':
    'Anda tidak memiliki izin untuk mengakses {{label}}.',
  'status.deniedPage': 'Anda tidak memiliki izin untuk mengakses halaman ini.',
  'status.routeFailedDescription':
    'Rute {{label}} dari {{packageName}} tidak dapat dimuat.',
  shell: {
    basedOnTemplate: 'Berdasarkan template {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Build reliable business systems',
  },
  home: {
    platform: 'NocoBase · Platform aplikasi berbasis AI',
    title: 'Jelaskan, dan agen Anda yang membangunnya',
    description:
      'Aplikasi ini dikembangkan dengan berbicara kepada agen pemrograman Anda. Sampaikan kebutuhan bisnis dengan kata-kata sederhana, dan agen menulis halaman, model data, API, dan proses bisnis di proyek ini.',
    steps: {
      describe: {
        title: 'Jelaskan kebutuhannya',
        description:
          'Sebutkan siapa penggunanya, data apa yang disimpan, dan apa yang harus terjadi.',
      },
      build: {
        title: 'Biarkan agen membangun',
        description:
          'Agen membaca proyek ini dan kemampuan bawaannya, lalu menulis kodenya.',
      },
      review: {
        title: 'Periksa dan sempurnakan',
        description:
          'Muat ulang halaman untuk mencobanya, lalu minta perubahan dengan cara yang sama.',
      },
    },
    example: {
      title: 'Coba permintaan seperti ini',
      text: 'Bangun aplikasi pesanan pembelian.\n\nSebuah pesanan memiliki nomor, barang, pemohon, jumlah, dan status persetujuan. Pemohon membuat pesanan dan hanya melihat pesanan miliknya sendiri; peninjau melihat semua pesanan yang menunggu dan menyetujui atau menolaknya.\nSetelah keputusan diambil, beri tahu pemohon di kotak masuk dengan tautan ke pesanan tersebut.',
      hint: 'Tempelkan ke Claude Code, Codex, Cursor, atau agen pemrograman apa pun yang dibuka di proyek ini.',
    },
    capabilitiesTitle: 'Kemampuan bawaan',
    capabilitiesDescription:
      'Agen Anda langsung menggunakan kemampuan ini alih-alih membangunnya dari awal. Buka salah satunya untuk mendapatkan prompt yang dapat Anda ubah dan salin.',
    capabilitiesDescriptionWithNotEnabled:
      'Fitur ini disertakan dengan aplikasi dan dipakai ulang oleh agen Anda saat membangun. Yang bertanda Belum diaktifkan sudah terpasang: buka untuk melihat cara mengaktifkannya.',
    notEnabled: 'Belum diaktifkan',
    notEnabledLabel: '{{title}}, belum diaktifkan. Lihat cara mengaktifkannya',
    prompt: {
      copy: 'Salin',
      copiedShort: 'Tersalin',
      copied: 'Prompt tersalin',
      copyFailed:
        'Tidak dapat menyalin. Pilih teksnya dan salin secara manual.',
    },
    capabilities: {
      auth: {
        title: 'Autentikasi',
        description:
          'Masuk, pendaftaran, atur ulang kata sandi, dan single sign-on perusahaan.',
      },

      authorization: {
        title: 'Izin',
        description:
          'Atur siapa yang dapat membuka halaman mana, menjalankan tindakan mana, dan melihat catatan mana.',
      },
      workflow: {
        title: 'Alur kerja',
        description:
          'Gerakkan catatan bisnis melalui tahapan, dengan penantian, batas waktu, percobaan ulang, dan riwayat siapa melakukan apa.',
      },
      approvals: {
        title: 'Persetujuan',
        description:
          'Ajukan dan proses persetujuan, tinjau catatannya, dan kelola alur berversi.',
      },
      scheduler: {
        title: 'Tugas terjadwal',
        description:
          'Jalankan pekerjaan bisnis pada waktu yang ditentukan, dan lihat eksekusi berikutnya beserta hasilnya.',
      },
      notification: {
        title: 'Notifikasi',
        description:
          'Kirim pesan dalam aplikasi, email, atau pesan bot grup saat sesuatu terjadi.',
      },
      mail: {
        title: 'Surel',
        description:
          'Hubungkan kotak surat pribadi, lalu baca, balas, dan kirim email bisnis.',
      },
      file: {
        title: 'File',
        description:
          'Unggah file, lampirkan ke catatan, dan pratinjau atau unduh file.',
      },

      agents: {
        title: 'AI Agent',
        description:
          'Asisten obrolan bawaan dengan keterampilan, pilihan model, dan pelacakan penggunaan.',
      },
      knowledge: {
        title: 'Basis pengetahuan',
        description:
          'Atur dokumen dan pedoman tim, cari berdasarkan makna, dan berikan kepada AI Agent sebagai konteks.',
      },
      users: {
        title: 'Pengguna',
        description: 'Undang anggota serta kelola akun dan departemen.',
      },
      apiKeys: {
        title: 'Kunci API',
        description:
          'Terbitkan kunci untuk integrasi dan skrip, lalu tinjau atau cabut kapan saja.',
      },
      databaseExplorer: {
        title: 'Penjelajah Database',
        description:
          'Telusuri tabel, kolom, indeks, dan batasan di database aplikasi, hanya baca.',
      },
      appearance: {
        title: 'Tampilan dan bahasa',
        description:
          'Ganti tema, mode terang atau gelap, dan bahasa antarmuka.',
      },
    },
  },

  appearance: {
    title: 'Tema',
    mode: 'Mode warna',
    preset: 'Tema',
    light: 'Terang',
    dark: 'Gelap',
    system: 'Ikuti sistem',
    themes: { default: 'Lapang', compact: 'Ringkas' },
    saveFailed: 'Preferensi Anda tidak dapat disimpan. Silakan coba lagi.',
  },
  app: {
    title: 'NocoBase',
  },
  actions: {
    close: 'Tutup',
    done: 'Selesai',
    save: 'Simpan',
    cancel: 'Batal',
    confirm: 'Konfirmasi',
    language: 'Bahasa',
  },
  notices: {
    serverLocaleFallback:
      'Server tidak mendukung bahasa ini, sehingga pesan server akan menggunakan bahasa Inggris.',
    languageChangeFailed:
      'Tidak dapat menyelesaikan perubahan bahasa. Silakan coba lagi.',
  },
  account: {
    signOutFailed: 'Gagal keluar. Silakan coba lagi.',
    openMenu: 'Buka menu akun',
    fallback: 'Akun',
    signOut: 'Keluar',
    signingOut: 'Sedang keluar…',
  },
  navigation: {
    resources: 'Sumber daya',
    home: 'Beranda',
    open: 'Buka navigasi',
    close: 'Tutup navigasi',
    expand: 'Bentangkan navigasi',
    collapse: 'Ciutkan navigasi',
    toggle: 'Bentangkan atau ciutkan navigasi',
    label: 'Navigasi aplikasi',
    description: 'Buka halaman aplikasi ini.',
    breadcrumb: 'Jejak navigasi',
    breadcrumbMore: 'Tampilkan tingkat di antaranya',
    moreActions: 'Tindakan lainnya',
    back: 'Kembali',
    backTo: 'Kembali ke {{label}}',
  },
  dataTable: {
    noResults: 'Tidak ada hasil',
    sortAscending: 'Naik',
    sortDescending: 'Turun',
    sort: 'Urutkan',
    sortBy: 'Urutkan menurut',
    filters: 'Filter',
    filtersApplied: 'Filter ({{count}})',
    selectPage: 'Pilih semua di halaman ini',
    hideColumn: 'Sembunyikan',
    view: 'Tampilan',
    toggleColumns: 'Tampilkan/sembunyikan kolom',
    selectedCount: '{{selected}} dari {{total}} baris dipilih.',
    rowsPerPage: 'Baris per halaman',
    pageOf: 'Halaman {{page}} dari {{pageCount}}',
    firstPage: 'Ke halaman pertama',
    previousPage: 'Ke halaman sebelumnya',
    nextPage: 'Ke halaman berikutnya',
    lastPage: 'Ke halaman terakhir',
    filter: 'Filter',
    conditionField: 'Kolom',
    conditionOp: 'Kondisi',
    conditionValue: 'Nilai',
    addCondition: 'Tambah filter',
    removeCondition: 'Hapus {{condition}}',
    ops: {
      eq: 'sama dengan',
      ne: 'tidak sama dengan',
      contains: 'berisi',
      gte: 'paling sedikit',
      lte: 'paling banyak',
      empty: 'kosong',
      notEmpty: 'tidak kosong',
    },
    resizeColumn:
      'Seret untuk mengubah lebar; klik dua kali untuk menyesuaikan dengan isi',
  },
  datePicker: {
    placeholder: 'Pilih tanggal',
    rangePlaceholder: 'Pilih rentang tanggal',
    clear: 'Hapus',
  },
};

export default systemIdID;
