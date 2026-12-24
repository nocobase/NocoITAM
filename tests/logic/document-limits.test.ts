// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { zipSync } from 'fflate';
import ExcelJS from 'exceljs';
import { loadText } from '../../server/providers/itam/document-text.js';

it('reads normal workbooks and refuses oversized office archives before opening them', async () => {
  const book = new ExcelJS.Workbook();
  book.addWorksheet('Quote').addRow(['Monitor', 2]);
  const bytes = await book.xlsx.writeBuffer();
  expect(await loadText('xlsx', new Uint8Array(bytes))).toBe(
    '--- Quote ---\nrow 1\tMonitor\t2',
  );
  const many = Object.fromEntries(
    Array.from({ length: 513 }, (_, i) => [String(i), new Uint8Array()]),
  );
  for (const archive of [
    zipSync(many),
    zipSync({ data: new Uint8Array(100000) }),
  ]) {
    await expect(loadText('docx', archive)).rejects.toThrow(
      'Office archive exceeds',
    );
  }
});

it('stops a parser when its time budget expires', async () => {
  vi.useFakeTimers();
  try {
    const pending = loadText('xlsx', new Uint8Array());
    vi.advanceTimersByTime(10000);
    await expect(pending).rejects.toThrow('timed out');
  } finally {
    vi.useRealTimers();
  }
});

it('refuses more than 10,000 nonempty rows across sheets', async () => {
  const book = new ExcelJS.Workbook();
  for (const name of ['First', 'Second']) {
    const sheet = book.addWorksheet(name);
    for (let i = 0; i < 5001; i++) sheet.addRow([i]);
  }
  const bytes = await book.xlsx.writeBuffer();
  await expect(loadText('xlsx', new Uint8Array(bytes))).rejects.toThrow(
    'Too many spreadsheet rows',
  );
});

it('checks the PDF page count before extracting text', async () => {
  const pages = Array.from(
    { length: 101 },
    () => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 10 10] >>',
  );
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count 101 /Kids [${pages.map((_, i) => `${i + 3} 0 R`).join(' ')}] >>`,
    ...pages,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  const size = objects.length + 1;
  pdf += `xref\n0 ${size}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`;
  await expect(loadText('pdf', Buffer.from(pdf))).rejects.toThrow(
    'Too many PDF pages',
  );
});
