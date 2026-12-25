import { describe, expect, it, vi } from 'vitest';

import { toCsv } from '../../server/csv.js';

import {
  commitImport,
  previewImport,
  validateImport,
} from '../../server/imports.js';
import type {
  RecordImportReport,
  RecordImportRow,
} from '../../server/tokens.js';
import { ImportReportSchema } from '../../server/routes/schemas.js';
import { memoryImport } from '../helpers/collection.js';

const access = { actor: 'ann' };

/** A row's problems in English, as a reader without the client's wording sees them. */
const messages = (row: RecordImportRow | undefined) =>
  row?.problems.map((problem) => problem.message);

describe('preview', () => {
  it('suggests a column for each field by its key or an alias, ignoring case and punctuation', () => {
    const { definition } = memoryImport();
    const preview = previewImport(
      definition,
      'SKU,Product Name,Category,Price,Ignored\nA-1,Pen,Office Supplies,2,x\n',
    );
    expect(preview.columns).toEqual([
      'SKU',
      'Product Name',
      'Category',
      'Price',
      'Ignored',
    ]);
    expect(preview.total).toBe(1);
    expect(preview.mapping).toEqual({
      code: 'SKU',
      name: 'Product Name',
      categoryId: 'Category',
      price: 'Price',
    });
    expect(preview.groupBy).toBeUndefined();
  });
});

describe('validate and commit', () => {
  const mapping = {
    code: 'code',
    name: 'name',
    categoryId: 'category',
    price: 'price',
    active: 'active',
    launchedOn: 'launched',
    kind: 'kind',
    tags: 'tags',
  };

  it('restores escaped text and negative decimal strings before a matched update', async () => {
    const { definition, written } = memoryImport();
    const csv = toCsv(
      ['code', 'name', 'price'],
      [{ code: 'A-1', name: '\tName', price: '-12.50' }],
    );
    const preview = previewImport(definition, csv);
    expect(preview.sample).toEqual([
      { code: 'A-1', name: '\tName', price: '-12.50' },
    ]);
    const report = await commitImport(definition, csv, preview.mapping, access);
    expect(report).toMatchObject({ errors: 0, updates: 1 });
    expect(written.updated[0]).toMatchObject({
      id: 'p1',
      values: { name: '\tName', price: -12.5 },
    });
  });

  it('reads every cell by its type and reports each problem with its line', async () => {
    const { definition, written } = memoryImport();
    const csv = [
      'code,name,category,price,active,launched,kind,tags',
      'B-1,Stapler,office supplies,"1,200",yes,2026/3/4,good,new;sale',
      'B-2,,Nowhere,abc,no,04.03.2026,thing,old',
      'B-1,Copy,Москва-склад,1,1,2026-01-01,service,',
    ].join('\n');
    const report = await validateImport(definition, csv, mapping, access);
    expect(report).toMatchObject({ total: 3, creates: 1, errors: 2 });
    expect(report.rows[0]).toMatchObject({
      line: 2,
      status: 'create',
      values: {
        source: 'import',
        code: 'B-1',
        categoryId: 'c1',
        price: 1200,
        active: true,
        launchedOn: '2026-03-04',
        kind: 'good',
        tags: ['new', 'sale'],
      },
    });
    expect(messages(report.rows[1])).toEqual([
      'name: required',
      'categoryId: no categories named "Nowhere"',
      'price: not a number (abc)',
      'launchedOn: expected YYYY-MM-DD (04.03.2026)',
      'kind: expected one of good / service (thing)',
      'tags: unknown old',
    ]);
    // A name in any script matches; a value repeated in the file does not.
    expect(report.rows[2]?.values.categoryId).toBe('c2');
    expect(messages(report.rows[2])).toEqual([
      'code: duplicated in the file (line 2)',
    ]);
    expect(written.created).toEqual([]);
  });

  it('refuses a date that does not exist, in either spelling', async () => {
    const { definition } = memoryImport();
    const report = await validateImport(
      definition,
      'code,name,launched\nB-1,Pen,2026/13/45\nB-2,Ink,2026-02-30\nB-3,Cap,2028-02-29\n',
      { code: 'code', name: 'name', launchedOn: 'launched' },
      access,
    );
    expect(report.rows.map(messages)).toEqual([
      ['launchedOn: expected YYYY-MM-DD (2026/13/45)'],
      ['launchedOn: expected YYYY-MM-DD (2026-02-30)'],
      [],
    ]);
  });

  it('refuses a number cell that holds only separators', async () => {
    const { definition } = memoryImport();
    const report = await validateImport(
      definition,
      'code,name,price\nB-1,Pen,",,"\nB-2,Ink,", ,"\nB-3,Cap,"1,200"\nB-4,Nib,0\n',
      { code: 'code', name: 'name', price: 'price' },
      access,
    );
    expect(report.rows.map(messages)).toEqual([
      ['price: not a number (,,)'],
      ['price: not a number (, ,)'],
      [],
      [],
    ]);
    expect(report.rows[2]?.values.price).toBe(1200);
    expect(report.rows[3]?.values.price).toBe(0);
  });

  it('says what each problem is with a code and what the wording names', async () => {
    const { definition } = memoryImport();
    const report = await validateImport(
      definition,
      'code,name,category,kind\nB-1,,Nowhere,thing\nB-1,Pen,,\n',
      { code: 'code', name: 'name', categoryId: 'category', kind: 'kind' },
      access,
    );
    expect(report.rows[0]?.problems).toEqual([
      expect.objectContaining({ code: 'required', field: 'name' }),
      expect.objectContaining({
        code: 'noMatch',
        field: 'categoryId',
        params: { value: 'Nowhere', collection: 'categories' },
      }),
      expect.objectContaining({
        code: 'notAnOption',
        field: 'kind',
        params: { value: 'thing', options: ['good', 'service'] },
      }),
    ]);
    expect(report.rows[1]?.problems).toEqual([
      expect.objectContaining({
        code: 'duplicate',
        field: 'code',
        params: { value: 'B-1', line: 2 },
      }),
    ]);
  });

  it('reads a file in the reader’s language: columns by label, options and booleans by theirs', async () => {
    const { definition } = memoryImport();
    const labels = {
      fields: { code: '编号', name: '名称', kind: '类型', active: '启用' },
      options: {
        kind: { good: '商品', service: '服务' },
        tags: { new: '新品', sale: '促销' },
        active: { true: '是的', false: '停用' },
      },
    };
    const csv =
      '编号,名称,类型,启用,tags\nF-1,Pen,服务,停用,新品;促销\nF-2,Cup,商品,是的,\n';
    const preview = previewImport(definition, csv, labels);
    expect(preview.mapping).toMatchObject({
      code: '编号',
      name: '名称',
      kind: '类型',
      active: '启用',
      tags: 'tags',
    });
    const report = await validateImport(
      definition,
      csv,
      preview.mapping,
      access,
      labels,
    );
    expect(report.errors).toBe(0);
    expect(report.rows.map((row) => row.values)).toMatchObject([
      { kind: 'service', active: false, tags: ['new', 'sale'] },
      { kind: 'good', active: true },
    ]);
  });

  it('checks the application’s rules when validating, and leaves them to the writes when committing', async () => {
    const checked: unknown[] = [];
    const { definition, written } = memoryImport({
      check: async (values, given, id) => {
        checked.push([values.code, given, id]);
        return values.name === 'Bad'
          ? [{ message: 'Name is reserved', field: 'name' }]
          : [];
      },
    });
    const csv = 'code,name\nA-1,Bad\nG-1,Good\nG-2,\n';
    const mapping = { code: 'code', name: 'name' };
    const report = await validateImport(definition, csv, mapping, access);
    // A row the plugin already refused is not checked again.
    expect(checked).toEqual([
      ['A-1', access, 'p1'],
      ['G-1', access, undefined],
    ]);
    expect(report.rows[0]?.problems).toEqual([
      { code: 'rejected', field: 'name', message: 'Name is reserved' },
    ]);
    expect(report).toMatchObject({ creates: 1, updates: 0, errors: 2 });
    checked.length = 0;
    await commitImport(definition, csv, mapping, access);
    expect(checked).toEqual([]);
    expect(written.created).toHaveLength(1);
  });

  it('updates the record a match field finds and creates the rest', async () => {
    const { definition, written } = memoryImport();
    const report = await commitImport(
      definition,
      'code,name\na-1,Pen\nC-1,Ruler\n',
      { code: 'code', name: 'name' },
      access,
    );
    expect(report).toMatchObject({ creates: 1, updates: 1, errors: 0 });
    expect(report.rows.map((row) => [row.status, row.id])).toEqual([
      ['updated', 'p1'],
      ['created', 'new-1'],
    ]);
    expect(written.updated).toEqual([
      { id: 'p1', values: { code: 'a-1', name: 'Pen' } },
    ]);
  });

  it('hides SQL in thrown write errors and writes the remaining rows', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { definition } = memoryImport({
      create: async (values) => {
        if (values.name === 'Bad')
          throw new Error('INSERT INTO products failed');
        return { id: 'ok' };
      },
    });
    const report = await commitImport(
      definition,
      'code,name\nD-1,Bad\nD-2,Good\n',
      { code: 'code', name: 'name' },
      access,
    );
    expect(log).toHaveBeenCalledWith(
      expect.any(String),
      new Error('INSERT INTO products failed'),
    );
    log.mockRestore();
    expect(report.rows.map((row) => [row.status, row.problems])).toEqual([
      [
        'error',
        [
          {
            code: 'writeFailed',
            message:
              'The database could not save this row. Check the values and try again.',
          },
        ],
      ],
      ['created', []],
    ]);
  });

  it('fails a matched row when the collection cannot update, already when validating', async () => {
    const { definition } = memoryImport({ update: undefined });
    for (const step of [validateImport, commitImport]) {
      const report = await step(
        definition,
        'code,name\nA-1,Pen\n',
        { code: 'code', name: 'name' },
        access,
      );
      expect(report.rows[0]).toMatchObject({
        status: 'error',
        problems: [{ code: 'exists' }],
      });
    }
  });

  it('matches a reference by the id an export wrote, as written or retyped, looking each collection up once', async () => {
    const lookups: string[] = [];
    const uuid = '0F8FAD5B-D9CB-469F-A165-70867728950E';
    const { definition, written } = memoryImport({
      fields: [
        { key: 'code', type: 'text', required: true },
        {
          key: 'categoryId',
          type: 'reference',
          reference: 'categories',
        },
        { key: 'parentId', type: 'reference', reference: 'categories' },
      ],
      lookup: async (collection) => {
        lookups.push(collection);
        return [
          { id: uuid, names: ['Office'] },
          { id: 'b2c4e6f8-1a3b-4c5d-8e9f-0a1b2c3d4e5f', names: ['Store'] },
        ];
      },
    });
    const report = await commitImport(
      definition,
      [
        'code,category,parent',
        `U-1,${uuid},b2c4e6f8-1a3b-4c5d-8e9f-0a1b2c3d4e5f`,
        `U-2,${uuid.toLowerCase()},B2C4E6F8_1A3B_4C5D_8E9F_0A1B2C3D4E5F`,
        'U-3,office,0f8fad5b-0000-0000-0000-000000000000',
      ].join('\n'),
      { code: 'code', categoryId: 'category', parentId: 'parent' },
      access,
    );
    expect(lookups).toEqual(['categories']);
    expect(report.rows.map((row) => [row.status, messages(row)])).toEqual([
      ['created', []],
      ['created', []],
      [
        'error',
        [
          'parentId: no categories named "0f8fad5b-0000-0000-0000-000000000000"',
        ],
      ],
    ]);
    expect(written.created).toEqual([
      {
        source: 'import',
        code: 'U-1',
        categoryId: uuid,
        parentId: 'b2c4e6f8-1a3b-4c5d-8e9f-0a1b2c3d4e5f',
      },
      {
        source: 'import',
        code: 'U-2',
        categoryId: uuid,
        parentId: 'b2c4e6f8-1a3b-4c5d-8e9f-0a1b2c3d4e5f',
      },
    ]);
  });

  describe('a reference that normalises to more than one record', () => {
    const definitionWith = (
      entries: { id: string; names: string[] }[],
      written: Record<string, unknown>[],
    ) =>
      memoryImport({
        fields: [
          { key: 'code', type: 'text', required: true },
          { key: 'categoryId', type: 'reference', reference: 'categories' },
        ],
        lookup: async () => entries,
        create: async (values) => {
          written.push({ ...values });
          return { id: `new-${written.length}` };
        },
      }).definition;
    const run = async (entries: { id: string; names: string[] }[]) => {
      const written: Record<string, unknown>[] = [];
      const definition = definitionWith(entries, written);
      const csv = 'code,category\nR-1,ab12\nR-2,AB_12\nR-3,ABC\nR-4,Store\n';
      const mapping = { code: 'code', categoryId: 'category' };
      const validated = await validateImport(definition, csv, mapping, access);
      const committed = await commitImport(definition, csv, mapping, access);
      return { validated, committed, written };
    };
    const outcome = (report: RecordImportReport) =>
      report.rows.map((row) => [row.values.categoryId ?? null, row.problems]);

    it('refuses it in either lookup order, and takes an id written exactly', async () => {
      const entries = [
        { id: 'AB-12', names: ['Office'] },
        { id: 'AB_12', names: ['Store'] },
        { id: 'ab-c', names: ['Desk'] },
        { id: 'c9', names: ['ABC'] },
      ];
      const forward = await run(entries);
      const reversed = await run([...entries].reverse());
      const ambiguous = (value: string) => [
        null,
        [
          {
            code: 'ambiguous',
            field: 'categoryId',
            message: `categoryId: more than one categories named "${value}"`,
            params: { value, collection: 'categories' },
          },
        ],
      ];
      const expected = [
        ambiguous('ab12'),
        // Written exactly, an id names its own record.
        ['AB_12', []],
        // A name and another record's id normalise alike.
        ambiguous('ABC'),
        ['AB_12', []],
      ];
      for (const { validated, committed, written } of [forward, reversed]) {
        expect(outcome(validated)).toEqual(expected);
        expect(outcome(committed)).toEqual(expected);
        // Both reports are what the routes declare they answer.
        expect(ImportReportSchema.safeParse(validated).error).toBeUndefined();
        expect(ImportReportSchema.safeParse(committed).error).toBeUndefined();
        expect(written).toEqual([
          { source: 'import', code: 'R-2', categoryId: 'AB_12' },
          { source: 'import', code: 'R-4', categoryId: 'AB_12' },
        ]);
      }
    });

    it('fails the whole group a row of which names it', async () => {
      const groups: unknown[] = [];
      const { definition } = memoryImport({
        fields: [
          { key: 'orderKey', type: 'text', required: true },
          { key: 'vendorId', type: 'reference', reference: 'vendors' },
          { key: 'item', type: 'text', required: true },
        ],
        match: undefined,
        existing: undefined,
        defaults: undefined,
        group: { by: 'orderKey', lines: { item: 'name' } },
        lookup: async () => [
          { id: 'AB-12', names: ['Acme'] },
          { id: 'AB_12', names: ['Beta'] },
        ],
        createGroup: async (header, lines) => {
          groups.push({ header, lines });
          return { id: 'order' };
        },
      });
      const csv = 'order,vendor,item\nPO-1,,Pen\nPO-1,ab12,Ruler\n';
      const mapping = { orderKey: 'order', vendorId: 'vendor', item: 'item' };
      for (const step of [validateImport, commitImport]) {
        const report = await step(definition, csv, mapping, access);
        expect(report.rows.map((row) => row.problems[0]?.code)).toEqual([
          'groupFailed',
          'ambiguous',
        ]);
        expect(report).toMatchObject({ creates: 0, errors: 2 });
        expect(ImportReportSchema.safeParse(report).error).toBeUndefined();
      }
      expect(groups).toEqual([]);
    });
  });

  it('passes what authorize answered to every hook', async () => {
    const seen: unknown[] = [];
    const { definition } = memoryImport({
      lookup: async (_collection, given) => {
        seen.push(given);
        return [{ id: 'c1', names: ['Office'] }];
      },
      existing: async (_match, given) => {
        seen.push(given);
        return [];
      },
      create: async (_values, given) => {
        seen.push(given);
        return { id: 'x' };
      },
    });
    await commitImport(
      definition,
      'code,name,category\nE-1,Pen,Office\n',
      { code: 'code', name: 'name', categoryId: 'category' },
      access,
    );
    expect(seen).toEqual([access, access, access]);
  });
});

describe('grouped imports', () => {
  const grouped = (
    options: {
      keyRequired?: boolean;
      defaults?: Record<string, unknown>;
    } = {},
  ) => {
    const groups: {
      header: Record<string, unknown>;
      lines: Record<string, unknown>[];
    }[] = [];
    const { definition } = memoryImport({
      fields: [
        {
          key: 'orderKey',
          type: 'text',
          required: options.keyRequired ?? true,
        },
        { key: 'supplier', type: 'text', required: true },
        { key: 'note', type: 'text' },
        { key: 'item', type: 'text', required: true },
        { key: 'quantity', type: 'number', required: true },
      ],
      match: undefined,
      existing: undefined,
      defaults: options.defaults,
      group: {
        by: 'orderKey',
        lines: { item: 'name', quantity: 'quantity' },
      },
      createGroup: async (header, lines) => {
        if (header.supplier === 'Refused') throw new Error('Supplier blocked');
        groups.push({
          header: { ...header },
          lines: lines.map((l) => ({ ...l })),
        });
        return { id: `order-${groups.length}` };
      },
    });
    return { definition, groups };
  };
  const mapping = {
    orderKey: 'order',
    supplier: 'supplier',
    note: 'note',
    item: 'item',
    quantity: 'qty',
  };

  it('makes one record per key, its header from the first row', async () => {
    const { definition, groups } = grouped();
    expect(previewImport(definition, 'order\n1\n').groupBy).toBe('orderKey');
    const report = await commitImport(
      definition,
      [
        'order,supplier,item,qty',
        'PO-1,Acme,Pen,2',
        'PO-1,,Ruler,3',
        'PO-2,Beta,Desk,1',
      ].join('\n'),
      mapping,
      access,
    );
    expect(report.rows.map((row) => [row.status, row.id])).toEqual([
      ['created', 'order-1'],
      ['created', 'order-1'],
      ['created', 'order-2'],
    ]);
    // Two documents, however many rows they span.
    expect(report).toMatchObject({ total: 3, creates: 2, errors: 0 });
    expect(groups).toEqual([
      {
        header: { supplier: 'Acme' },
        lines: [
          { name: 'Pen', quantity: 2 },
          { name: 'Ruler', quantity: 3 },
        ],
      },
      { header: { supplier: 'Beta' }, lines: [{ name: 'Desk', quantity: 1 }] },
    ]);
  });

  it('makes one record per row when the key column is not mapped', async () => {
    const { definition, groups } = grouped();
    const { orderKey: _unmapped, ...withoutKey } = mapping;
    const report = await commitImport(
      definition,
      ['supplier,item,qty', 'Acme,Pen,2', 'Beta,Desk,1', ',Lamp,1'].join('\n'),
      withoutKey,
      access,
    );
    // Each row states its own document, so the last, with no supplier, fails.
    expect(report.rows.map((row) => [row.status, messages(row)])).toEqual([
      ['created', []],
      ['created', []],
      ['error', ['supplier: required']],
    ]);
    expect(groups).toEqual([
      { header: { supplier: 'Acme' }, lines: [{ name: 'Pen', quantity: 2 }] },
      { header: { supplier: 'Beta' }, lines: [{ name: 'Desk', quantity: 1 }] },
    ]);
  });

  it('writes no part of a group whose row fails or contradicts the first', async () => {
    const { definition, groups } = grouped();
    const report = await commitImport(
      definition,
      [
        'order,supplier,item,qty',
        'PO-1,Acme,Pen,2',
        'PO-1,Other,Ruler,3',
        'PO-2,,Desk,1',
        'PO-3,Refused,Chair,1',
        'PO-4,Beta,Lamp,x',
      ].join('\n'),
      mapping,
      access,
    );
    expect(report.rows.map((row) => [row.line, messages(row)])).toEqual([
      [2, ['"PO-1" not imported: line 3 failed']],
      [3, ['supplier: differs from line 2 of "PO-1"']],
      [4, ['supplier: required']],
      [
        5,
        [
          'The database could not save this row. Check the values and try again.',
        ],
      ],
      [6, ['quantity: not a number (x)']],
    ]);
    expect(report.errors).toBe(5);
    expect(groups).toEqual([]);
  });

  it('checks each document with its lines when validating, and the whole group fails', async () => {
    const { definition } = grouped();
    const seen: unknown[] = [];
    const checked = {
      ...definition,
      checkGroup: async (
        header: Readonly<Record<string, unknown>>,
        lines: readonly Readonly<Record<string, unknown>>[],
      ) => {
        seen.push([header.supplier, lines.length]);
        return header.supplier === 'Acme'
          ? [{ message: 'Ruler is not sold', field: 'item', line: 1 }]
          : [];
      },
    };
    const report = await validateImport(
      checked,
      [
        'order,supplier,item,qty',
        'PO-1,Acme,Pen,2',
        'PO-1,,Ruler,3',
        'PO-2,Beta,Desk,1',
        'PO-3,,Lamp,1',
      ].join('\n'),
      mapping,
      access,
    );
    // PO-3 already failed (no supplier), so it is not checked.
    expect(seen).toEqual([
      ['Acme', 2],
      ['Beta', 1],
    ]);
    expect(report.rows.map((row) => [row.line, row.problems])).toEqual([
      [
        2,
        [
          expect.objectContaining({
            code: 'groupFailed',
            params: { group: 'PO-1', line: 3 },
          }),
        ],
      ],
      [3, [{ code: 'rejected', field: 'item', message: 'Ruler is not sold' }]],
      [4, []],
      [5, [expect.objectContaining({ code: 'required', field: 'supplier' })]],
    ]);
    expect(report).toMatchObject({ total: 4, creates: 1, errors: 3 });
  });

  it('takes a document field from the first row of its group that states it', async () => {
    const { definition, groups } = grouped();
    const report = await commitImport(
      definition,
      [
        'order,supplier,note,item,qty',
        'PO-1,,,Pen,2',
        'PO-1,Acme,Rush,Ruler,3',
        'PO-1,Acme,,Lamp,1',
      ].join('\n'),
      mapping,
      access,
    );
    expect(report).toMatchObject({ creates: 1, errors: 0 });
    expect(groups).toEqual([
      {
        header: { supplier: 'Acme', note: 'Rush' },
        lines: [
          { name: 'Pen', quantity: 2 },
          { name: 'Ruler', quantity: 3 },
          { name: 'Lamp', quantity: 1 },
        ],
      },
    ]);
  });

  it('fails a row stating another value than the row that stated it first', async () => {
    const { definition, groups } = grouped();
    const report = await commitImport(
      definition,
      [
        'order,supplier,note,item,qty',
        'PO-1,Acme,,Pen,2',
        'PO-1,,Rush,Ruler,3',
        'PO-1,,Later,Lamp,1',
      ].join('\n'),
      mapping,
      access,
    );
    expect(report.rows.map((row) => [row.line, row.problems])).toEqual([
      [2, [expect.objectContaining({ code: 'groupFailed' })]],
      [3, [expect.objectContaining({ code: 'groupFailed' })]],
      [
        4,
        [
          {
            code: 'differs',
            field: 'note',
            message: 'note: differs from line 3 of "PO-1"',
            params: { group: 'PO-1', line: 3 },
          },
        ],
      ],
    ]);
    expect(groups).toEqual([]);
  });

  it('fills what no row states from the defaults, after the group is assembled', async () => {
    const { definition, groups } = grouped({
      defaults: { supplier: 'House', note: 'Imported', status: 'draft' },
    });
    const report = await commitImport(
      definition,
      [
        'order,supplier,note,item,qty',
        'PO-1,Acme,,Pen,2',
        'PO-1,,,Ruler,3',
        'PO-2,,,Desk,1',
      ].join('\n'),
      mapping,
      access,
    );
    expect(report).toMatchObject({ creates: 2, errors: 0 });
    expect(groups.map((group) => group.header)).toEqual([
      { supplier: 'Acme', note: 'Imported', status: 'draft' },
      { supplier: 'House', note: 'Imported', status: 'draft' },
    ]);
  });

  it('asks for a document field only when no row of its group states it', async () => {
    const { definition, groups } = grouped();
    const report = await validateImport(
      definition,
      ['order,supplier,item,qty', 'PO-1,,Pen,2', 'PO-1,,Ruler,3'].join('\n'),
      mapping,
      access,
    );
    expect(report.rows.map((row) => [row.line, messages(row)])).toEqual([
      [2, ['supplier: required']],
      [3, ['"PO-1" not imported: line 2 failed']],
    ]);
    expect(groups).toEqual([]);
  });

  it('does not ask for a document field whose cell it could not read', async () => {
    const { definition } = memoryImport({
      fields: [
        { key: 'orderKey', type: 'text', required: true },
        { key: 'orderedOn', type: 'date', required: true },
        { key: 'item', type: 'text', required: true },
      ],
      match: undefined,
      existing: undefined,
      group: { by: 'orderKey', lines: { item: 'name' } },
      createGroup: async () => ({ id: 'o1' }),
    });
    const report = await validateImport(
      definition,
      [
        'order,on,item',
        'PO-1,,Pen',
        'PO-1,someday,Ruler',
        'PO-2,,Cap',
      ].join('\n'),
      { orderKey: 'order', orderedOn: 'on', item: 'item' },
      access,
    );
    expect(report.rows.map((row) => [row.line, messages(row)])).toEqual([
      [2, ['"PO-1" not imported: line 3 failed']],
      [3, ['orderedOn: expected YYYY-MM-DD (someday)']],
      [4, ['orderedOn: required']],
    ]);
  });

  it('fails a row without its group key, even when the key is optional', async () => {
    const { definition, groups } = grouped({ keyRequired: false });
    const report = await commitImport(
      definition,
      ['order,supplier,item,qty', 'PO-1,Acme,Pen,2', ',Beta,Desk,1'].join('\n'),
      mapping,
      access,
    );
    expect(report.rows.map((row) => [row.status, row.problems])).toEqual([
      ['created', []],
      [
        'error',
        [
          {
            code: 'required',
            field: 'orderKey',
            message: 'orderKey: required',
          },
        ],
      ],
    ]);
    expect(report).toMatchObject({ creates: 1, errors: 1 });
    expect(groups).toHaveLength(1);
  });
});

it('rejects conflicting identifiers and ignores punctuation-only matches', async () => {
  const { definition, written } = memoryImport({
    match: ['code', 'name'],
    existing: async () => [
      { id: '1', code: 'A', name: 'Pen' },
      { id: '2', code: '---', name: 'Clip' },
    ],
  });
  const report = await commitImport(
    definition,
    'code,name\nA,Clip\n---,Box\n...,Bag',
    { code: 'code', name: 'name' },
    access,
  );
  expect(report.rows[0]?.problems[0]?.code).toBe('conflict');
  expect(written.updated).toEqual([]);
  expect(written.created).toHaveLength(2);
});
it('reads only own CSV headers', async () => {
  const { definition } = memoryImport();
  const report = await validateImport(
    definition,
    'code\nA',
    { code: 'code', name: 'toString' },
    access,
  );
  expect(report.rows[0]?.problems[0]?.code).toBe('required');
});
