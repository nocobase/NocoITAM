import { parentPort, workerData } from 'node:worker_threads';
import { unzipSync, zipSync } from 'fflate';

const { bytes, ext, limit } = workerData as {
  bytes: Uint8Array;
  ext: string;
  limit: number;
};

// Bound allocations from the ZIP directory before decoding each entry.
// Give the office readers only the checked, stored entries so they cannot
// independently inflate the original bytes using different ZIP metadata.
function boundedOfficeArchive(input: Uint8Array): Uint8Array {
  let entries = 0,
    total = 0;
  const files = unzipSync(input, {
    filter({ originalSize, size, compression }) {
      total += originalSize;
      if (
        ++entries > 512 ||
        total > 32 * 1024 * 1024 ||
        originalSize > 200 * size ||
        (compression === 0 && originalSize !== size)
      )
        throw new Error('Office archive exceeds the document limits');
      return true;
    },
  });
  return zipSync(files, { level: 0 });
}

async function loadText(ext: string, bytes: Uint8Array): Promise<string> {
  if (ext !== 'pdf') bytes = boundedOfficeArchive(bytes);
  if (ext === 'docx') {
    const mammoth = await import('mammoth');
    const { value } = await mammoth.extractRawText({
      buffer: Buffer.from(bytes),
    });
    return value;
  }
  if (ext === 'pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    if (pdf.numPages > 100) throw new Error('Too many PDF pages');
    const { text } = await extractText(pdf, { mergePages: false });
    return text
      .map((page, index) => `--- page ${String(index + 1)} ---\n${page}`)
      .join('\n\n');
  }
  // A spreadsheet: each sheet under its name, each row its cells by tabs, so
  // "Sheet1 row 4" in the reading names a row a person can find.
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
  let text = '';
  let count = 0;
  for (const sheet of workbook.worksheets) {
    if (sheet.actualRowCount + count > 10000)
      throw new Error('Too many spreadsheet rows');
    count += sheet.actualRowCount;
    text += (text ? '\n\n' : '') + `--- ${sheet.name} ---`;
    sheet.eachRow({ includeEmpty: false }, (row, number) => {
      if (text.length > limit) return;
      const cells = (row.values as unknown[])
        .slice(1)
        .map((cell) => cellText(cell));
      if (cells.some(Boolean))
        text += `\nrow ${String(number)}\t${cells.join('\t')}`;
    });
  }
  return text;
}

function cellText(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  if (typeof cell === 'object') {
    const value = cell as {
      text?: unknown;
      result?: unknown;
      richText?: { text: string }[];
    };
    if (value.richText) return value.richText.map((run) => run.text).join('');
    if (value.result !== undefined) return cellText(value.result);
    if (typeof value.text === 'string') return value.text;
    return '';
  }
  return typeof cell === 'string' ||
    typeof cell === 'number' ||
    typeof cell === 'boolean'
    ? String(cell).replace(/[\t\n]+/g, ' ')
    : '';
}

const text = await loadText(ext, bytes);
parentPort?.postMessage(text.trim().slice(0, limit + 1));
