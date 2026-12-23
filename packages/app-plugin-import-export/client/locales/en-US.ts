import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  truncated: 'Only the first 5,000 records were exported.',
  rowLimit:
    'Import up to 5,000 data rows per file. Split the file and try again.',
  export: 'Export CSV',
  exportVisible_one: 'Visible column ({{count}})',
  exportVisible_other: 'Visible columns ({{count}})',
  exportAll: 'All fields',
  exportLines: 'By line (one row per line)',
  import: 'Import CSV',
  importExport: 'Import / export',
  importTitle: 'Import {{object}}',
  step1: 'The first row holds the column names; you match them to fields next.',
  step2: 'Map the columns and validate; nothing is written until you import.',
  step3: 'Rows were written.',
  file: 'CSV file',
  fileLoaded: '{{name}} · {{rows}} rows',
  chooseFile: 'Choose a CSV file',
  dropHint: 'Click to choose, or drop a file here',
  replaceFile: 'Click to choose another file',
  readFailed:
    'The file could not be read. Choose it again or pick another file.',
  mapping: 'Column mapping',
  mappingField: 'Field',
  mappingColumn: 'Column in the file',
  groupedRows:
    'Rows sharing a "{{field}}" make one record, and every row is a line. Each document field takes the first value a row of the group states; a later row may leave it empty or repeat it, but not change it. Without that column, each row is a record of its own.',
  byName: 'matched by {{collection}} name',
  notMapped: 'Not mapped',
  creates_one: '{{count}} to create',
  creates_other: '{{count}} to create',
  updates_one: '{{count}} to update',
  updates_other: '{{count}} to update',
  errors_one: '{{count}} row with errors',
  errors_other: '{{count}} rows with errors',
  downloadErrors: 'Download error rows',
  line: 'Line',
  problem: 'Problem',
  committed: 'Import finished.',
  validate: 'Validate',
  commit_one: 'Import {{count}} record',
  commit_other: 'Import {{count}} records',
  close: 'Close',
  cancel: 'Cancel',
  problems: {
    conflict: 'The identifiers match different records.',
    writeFailed:
      'The database could not save this row. Check the values and try again.',
    required: '{{field}} is required',
    notANumber: '{{field}}: "{{value}}" is not a number',
    notADate: '{{field}}: "{{value}}" is not a date (YYYY-MM-DD)',
    notAnOption: '{{field}}: "{{value}}" is not one of {{options}}',
    unknownItems: '{{field}}: unknown {{value}}',
    noMatch: '{{field}}: no {{collection}} named "{{value}}"',
    ambiguous:
      '{{field}}: more than one {{collection}} is named "{{value}}"; use its ID',
    duplicate: '{{field}}: "{{value}}" also appears on line {{line}}',
    differs: '{{field}} differs from line {{line}} of "{{group}}"',
    groupFailed: '"{{group}}" not imported: line {{line}} has a problem',
    exists: 'This record already exists',
    cannotCreate: 'This import only updates existing records',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type ImportExportResource = LocaleResource<typeof enUS>;

export default enUS;
