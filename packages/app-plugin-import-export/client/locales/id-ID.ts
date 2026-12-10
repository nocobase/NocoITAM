import type { ImportExportResource } from './en-US.js';

const idID: ImportExportResource = {
  export: 'Ekspor CSV',
  exportVisible_one: 'Kolom yang tampil ({{count}})',
  exportVisible_other: 'Kolom yang tampil ({{count}})',
  exportAll: 'Semua bidang',
  exportLines: 'Per rincian (satu baris per rincian)',
  import: 'Impor CSV',
  importTitle: 'Impor {{object}}',
  step1:
    'Baris pertama berisi nama kolom; berikutnya Anda mencocokkannya dengan field.',
  step2:
    'Petakan kolom dan validasi; tidak ada yang ditulis sampai Anda mengimpor.',
  step3: 'Baris telah ditulis.',
  file: 'File CSV',
  fileLoaded: '{{name}} · {{rows}} baris',
  chooseFile: 'Pilih file CSV',
  dropHint: 'Klik untuk memilih, atau seret file ke sini',
  replaceFile: 'Klik untuk memilih file lain',
  mapping: 'Pemetaan kolom',
  mappingField: 'Field',
  mappingColumn: 'Kolom di file',
  groupedRows:
    'Baris dengan "{{field}}" yang sama membentuk satu catatan: baris pertama menyatakan dokumennya, setiap baris adalah satu baris rincian. Tanpa kolom itu, setiap baris menjadi satu catatan tersendiri.',
  byName: 'dicocokkan berdasarkan nama {{collection}}',
  notMapped: 'Tidak dipetakan',
  creates_one: '{{count}} akan dibuat',
  creates_other: '{{count}} akan dibuat',
  updates_one: '{{count}} akan diperbarui',
  updates_other: '{{count}} akan diperbarui',
  errors_one: '{{count}} baris bermasalah',
  errors_other: '{{count}} baris bermasalah',
  downloadErrors: 'Unduh baris galat',
  line: 'Baris',
  problem: 'Masalah',
  committed: 'Impor selesai.',
  validate: 'Validasi',
  commit_one: 'Impor {{count}} data',
  commit_other: 'Impor {{count}} data',
  close: 'Tutup',
  cancel: 'Batal',
  problems: {
    required: '{{field}} wajib diisi',
    notANumber: '{{field}}: "{{value}}" bukan angka',
    notADate: '{{field}}: "{{value}}" bukan tanggal (YYYY-MM-DD)',
    notAnOption: '{{field}}: "{{value}}" bukan salah satu dari {{options}}',
    unknownItems: '{{field}}: tidak dikenal: {{value}}',
    noMatch: '{{field}}: tidak ada {{collection}} bernama "{{value}}"',
    duplicate: '{{field}}: "{{value}}" juga ada di baris {{line}}',
    differs:
      '{{field}} berbeda dari baris pertama "{{group}}" (baris {{line}})',
    groupFailed: '"{{group}}" tidak diimpor: baris {{line}} bermasalah',
    exists: 'Data ini sudah ada',
    cannotCreate: 'Impor ini hanya memperbarui data yang sudah ada',
  },
};

export default idID;
