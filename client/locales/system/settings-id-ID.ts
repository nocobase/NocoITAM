import type { LocaleResource } from '@nocobase/i18n';
import type settingsEnUS from './settings-en-US.js';

// The template's Settings copy (client/locales/system/settings-en-US.ts) in id-ID.
const settings: LocaleResource<typeof settingsEnUS> = {
  defaultAccess: { title: 'Cakupan data default' },
  listChanged: 'Daftar telah berubah. Silakan coba lagi.',
  setup: {
    title: 'Prasyarat fitur',
    checking: 'Memeriksa konfigurasi saat ini…',
    checkAgain: 'Periksa lagi',
    ready: 'Prasyarat yang diperiksa sudah siap.',
    missing: 'Tinjau item konfigurasi di bawah ini.',
    manageMembers: 'Kelola anggota',
    manageMembersFor: 'Kelola anggota {{role}}',
    unavailable: 'Tidak dapat memeriksa saat ini. Coba lagi.',
    signIn: 'Sesi Anda telah berakhir. Masuk lagi untuk memeriksa konfigurasi.',
    forbidden:
      'Anda tidak memiliki akses untuk memeriksa konfigurasi ini. Hubungi administrator.',
    invalid:
      'Prasyarat ini tidak dapat diverifikasi. Minta pengelola aplikasi untuk memeriksa konfigurasinya.',
  },
  permissionManagement: 'Manajemen izin',

  identityConflict: 'Email atau nama pengguna ini sudah digunakan.',
  signInAgain: 'Masuk lagi',

  title: 'Pengaturan sistem',
  back: 'Kembali',
  navigation: 'Navigasi pengaturan',
  personal: {
    title: 'Pengaturan pribadi',
    navigation: 'Navigasi pengaturan pribadi',
    empty: 'Belum ada pengaturan pribadi.',
    appearance: {
      title: 'Preferensi',
      description:
        'Pilihan yang sama dengan Bahasa dan Tema di menu akun; berlaku untuk Anda di browser ini.',
      pageDescription:
        'Pilih bahasa antarmuka, mode warna, dan tema Anda sendiri. Perubahan hanya berlaku untuk akun Anda.',
      languageSection: 'Bahasa',
      language: 'Bahasa antarmuka',
      appearanceSection: 'Mode warna dan tema',
      preset: 'Tema',
    },
  },
  home: {
    empty: 'Belum ada pengaturan yang tersedia untuk Anda.',
  },
  permissionManagementDescription:
    'Atur apa yang dapat dibuka dan dilakukan setiap peran, serta data yang dapat dilihatnya.',
  users: 'Pengguna',
  roles: 'Peran dan izin',

  newUser: 'Pengguna baru',

  newRole: 'Peran baru',
  editRole: 'Edit peran',
  name: 'Nama',

  enabled: 'Aktif',
  disabled: 'Nonaktif',

  cancel: 'Batal',
  saving: 'Menyimpan…',
  confirm: 'Konfirmasi',

  discardTitle: 'Buang perubahan?',
  discardHint: 'Perubahan Anda yang belum disimpan akan hilang.',
  failed: 'Permintaan tidak dapat diselesaikan. Coba lagi.',
  invalidRequest:
    'Beberapa nilai tidak valid. Periksa masukan atau filter Anda, lalu coba lagi.',
  retry: 'Coba lagi',
  loading: 'Memuat',
  denied: 'Anda tidak memiliki akses. Hubungi administrator.',
  missing: 'Data ini tidak ada atau telah dihapus.',
  conflict:
    'Permintaan bertentangan dengan data saat ini. Tinjau data terbaru sebelum mencoba lagi.',
  sessionEnded: 'Sesi Anda telah berakhir. Masuk lagi.',

  access: 'Akses',

  open: 'Buka pengaturan sistem',
  leave: 'Keluar dari pengaturan sistem',
  search: 'Cari pengaturan',
  clearSearch: 'Hapus pencarian',
  noMatches: 'Tidak ada pengaturan yang cocok',
};

export default settings;
