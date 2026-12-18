import { describe, expect, it } from 'vitest';

import { parseCsv, toCsv } from '../../server/csv.js';

describe('CSV', () => {
  it('reads quoted fields, doubled quotes, embedded newlines, CRLF and a BOM', () => {
    const table = parseCsv(
      '\uFEFFName,Notes\r\n"Acme, Inc.","said ""hi""\ntwice"\r\nBeta,\r\n\r\n',
    );
    expect(table.columns).toEqual(['Name', 'Notes']);
    expect(table.rows).toEqual([
      { Name: 'Acme, Inc.', Notes: 'said "hi"\ntwice' },
      { Name: 'Beta', Notes: '' },
    ]);
  });

  it('writes what it reads back', () => {
    const rows = [
      { name: 'Acme, Inc.', notes: 'said "hi"\ntwice' },
      { name: 'Beta', notes: '' },
    ];
    const csv = toCsv(['name', 'notes'], rows);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(parseCsv(csv).rows).toEqual(rows);
  });

  it('protects spreadsheet text before quoting headers and cells', () => {
    const values = ['=1+1', '+2', '-3', '@name', '\ttext', '\rtext', '\ntext'];
    const csv = toCsv(
      ['value'],
      values.map((value) => ({ value })),
      ['=header'],
    );
    expect(csv).toBe(
      `\uFEFF'=header\n'=1+1\n'+2\n'-3\n'@name\n'\ttext\n"'\rtext"\n"'\ntext"\n`,
    );
    expect(parseCsv(csv)).toEqual({
      columns: ['=header'],
      rows: values.map((value) => ({ '=header': value })),
    });
    const quoted = toCsv(
      ['value'],
      [{ value: '= "a,b"' }, { value: 'A-1' }, { value: -3 }],
    );
    expect(parseCsv(quoted).rows).toEqual([
      { value: '= "a,b"' },
      { value: 'A-1' },
      { value: '-3' },
    ]);
  });

  it('restores only the apostrophe added by the writer', () => {
    const rows = [
      "'+86",
      "''=1",
      "'-12.50",
      "'@home",
      "'\ttext",
      "'ordinary",
      "O'Neil",
      "'",
    ].map((name) => ({ name }));
    const csv = toCsv(['name'], rows);
    expect(csv).toContain("\n''+86\n'''=1\n''-12.50\n");
    expect(parseCsv(csv).rows).toEqual(rows);
  });

  it('writes numbers, booleans and objects, and nothing for a missing cell', () => {
    expect(toCsv(['a', 'b', 'c', 'd'], [{ a: 1, b: true, c: { x: 1 } }])).toBe(
      '\uFEFFa,b,c,d\n1,true,"{""x"":1}",\n',
    );
  });
});
