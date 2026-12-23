import { describe, expect, it } from 'vitest';

import { parseCsv, toCsv } from '../../server/csv.js';

describe('CSV', () => {
  it('recognizes a quoted field after whitespace without shifting later columns', () => {
    expect(
      parseCsv('id,name,qty\r\nA, "b, c",9\r\nB,\t"one\ntwo",3').rows,
    ).toEqual([
      { id: 'A', name: 'b, c', qty: '9' },
      { id: 'B', name: 'one\ntwo', qty: '3' },
    ]);
  });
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

it('keeps inch marks and the rows after them', () => {
  expect(parseCsv('name,qty\r\nMonitor 27" IPS,2\r\nPen,1').rows).toEqual([
    { name: 'Monitor 27" IPS', qty: '2' },
    { name: 'Pen', qty: '1' },
  ]);
});
it('escapes and restores formulas after spaces', () => {
  for (const name of [' =1', '\u00a0+1', "'  -2"]) {
    const csv = toCsv(['name'], [{ name }]);
    expect(csv).toContain("\n'" + name);
    expect(parseCsv(csv).rows).toEqual([{ name }]);
  }
});
it('counts data records rather than physical lines', () => {
  const csv = 'name\n' + '"a\nb"\n\n'.repeat(5000);
  expect(parseCsv(csv).rows).toHaveLength(5000);
  expect(() => parseCsv(csv + 'extra')).toThrow(/5,000/);
});
