/**
 * RFC 4180 CSV parsing and writing, small enough to own: quoted fields,
 * doubled quotes, embedded newlines, CRLF, an optional BOM.
 */
export interface CsvTable {
  readonly columns: readonly string[];
  readonly rows: readonly Readonly<Record<string, string>>[];
}

// Escape one more apostrophe even when the source already has one or more.
// Reading removes exactly one, before matching records or parsing numbers.
const spreadsheetPrefix = /^'*\s*[=+@\t\r\n-]/;

function readCsvCell(text: string): string {
  return text.startsWith("'") && spreadsheetPrefix.test(text)
    ? text.slice(1)
    : text.trim();
}

export const MAX_CSV_ROWS = 5000;
export class CsvLimitError extends Error {
  constructor() {
    super('A CSV file can contain up to 5,000 data rows.');
  }
}

function recordsOf(text: string): string[][] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const records: string[][] = [];
  let record: string[] = [];
  function finish() {
    if (record.length > 1 || (record[0] ?? '').trim()) {
      if (records.length > MAX_CSV_ROWS) throw new CsvLimitError();
      records.push(record);
    }
    record = [];
  }
  let field = '';
  let quoted = false;
  // A quote can open a field after padding, but never after an inch mark.
  let atFieldStart = true;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else quoted = false;
      } else field += char;
      continue;
    }
    if (char === '"' && atFieldStart) {
      field = '';
      quoted = true;
      atFieldStart = false;
    } else if (char === ',') {
      record.push(field);
      field = '';
      atFieldStart = true;
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      record.push(field);
      finish();
      field = '';
      atFieldStart = true;
    } else {
      if (atFieldStart && char.trim()) atFieldStart = false;
      field += char;
    }
  }
  if (field.length > 0 || record.length > 0) {
    record.push(field);
    finish();
  }
  return records;
}

export function withinRowLimit(text: string): boolean {
  try {
    recordsOf(text);
    return true;
  } catch (error) {
    if (error instanceof CsvLimitError) return false;
    throw error;
  }
}

export function parseCsv(text: string): CsvTable {
  const [header, ...body] = recordsOf(text);
  const columns = (header ?? []).map(readCsvCell);
  return {
    columns,
    rows: body.map((row) =>
      Object.fromEntries(
        columns.map((column, i) => [column, readCsvCell(row[i] ?? '')]),
      ),
    ),
  };
}

/** Spreadsheet readers can evaluate text even inside a quoted CSV field. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  const safe = spreadsheetPrefix.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * Writes `rows` by `columns`, with a byte order mark so Excel reads it as
 * UTF-8. `header` is the first line when the columns go by other names.
 */
export function toCsv(
  columns: readonly string[],
  rows: readonly Readonly<Record<string, unknown>>[],
  header: readonly string[] = columns,
): string {
  const lines = [header.map(csvCell).join(',')];
  for (const row of rows)
    lines.push(columns.map((column) => csvCell(row[column])).join(','));
  return `\uFEFF${lines.join('\n')}\n`;
}
