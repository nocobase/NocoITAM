import type { ImportExportResource } from './en-US.js';

const jaJP: ImportExportResource = {
  export: 'CSV をエクスポート',
  exportVisible_one: '表示中の列（{{count}} 列）',
  exportVisible_other: '表示中の列（{{count}} 列）',
  exportAll: 'すべての項目',
  exportLines: '明細ごと（明細 1 件 1 行）',
  import: 'CSV をインポート',
  importTitle: '{{object}}をインポート',
  step1: 'CSV ファイルを選択します。',
  step2:
    '列を対応付けて検証します。インポートするまでデータは書き込まれません。',
  step3: 'データを書き込みました。',
  file: 'CSV ファイル',
  fileLoaded: '{{name}} · {{rows}} 行',
  mapping: '列の対応付け',
  groupedRows:
    '同じ「{{field}}」を持つ行は 1 件のレコードになります。最初の行が書類本体、各行が明細になります。',
  byName: '{{collection}}の名前で照合',
  notMapped: '未対応付け',
  creates_one: '新規 {{count}} 件',
  creates_other: '新規 {{count}} 件',
  updates_one: '更新 {{count}} 件',
  updates_other: '更新 {{count}} 件',
  errors_one: 'エラーのある行 {{count}} 件',
  errors_other: 'エラーのある行 {{count}} 件',
  downloadErrors: 'エラー行をダウンロード',
  line: '行',
  problem: '問題',
  committed: 'インポートが完了しました。',
  validate: '検証',
  commit_one: '{{count}} 件をインポート',
  commit_other: '{{count}} 件をインポート',
  close: '閉じる',
  cancel: 'キャンセル',
  problems: {
    required: '{{field}}は必須です',
    notANumber: '{{field}}：「{{value}}」は数値ではありません',
    notADate: '{{field}}：「{{value}}」は日付ではありません（YYYY-MM-DD）',
    notAnOption: '{{field}}：「{{value}}」は選択肢（{{options}}）にありません',
    unknownItems: '{{field}}：不明な値 {{value}}',
    noMatch: '{{field}}：「{{value}}」という{{collection}}はありません',
    duplicate: '{{field}}：「{{value}}」は {{line}} 行目と重複しています',
    differs: '{{field}}が「{{group}}」の最初の行（{{line}} 行目）と異なります',
    groupFailed:
      '「{{group}}」はインポートされません：{{line}} 行目にエラーがあります',
    exists: 'このレコードは既に存在します',
    cannotCreate: 'このインポートは既存のレコードの更新のみ可能です',
  },
};

export default jaJP;
