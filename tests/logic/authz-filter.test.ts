// @vitest-environment node
import { databaseManagerToken, type FilterAst } from '@nocobase/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { compileAuthzScope } from '../../server/providers/itam/authz-filter.js';
import { listCollection } from '../../server/providers/itam/collection-query.js';
import {
  fieldKind,
  findItamCollection,
  ITAM_COLLECTIONS,
} from '../../server/providers/itam/collections.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

let app: TestApp;

const at = '2026-03-01T09:00:00.000';
const DEVICES = [
  {
    id: 'a',
    deviceNo: 'SH-LT-001',
    name: 'Sales 100%_Mac',
    notes: null,
    purchaseDate: '2026-01-10',
    purchasePrice: 900,
    usefulLifeMonths: 36,
    serialNo: '5',
    updatedAt: '2026-01-10T08:00:00.000',
  },
  {
    id: 'b',
    deviceNo: 'SH-LT-002',
    name: 'sales tablet',
    notes: '',
    purchaseDate: '2026-02-10',
    purchasePrice: 1000,
    usefulLifeMonths: 48,
    serialNo: 'X5',
    updatedAt: '2026-02-10T08:00:00.000',
  },
  {
    id: 'c',
    deviceNo: 'BJ-DT-003',
    name: 'Desk 100 Mac',
    notes: 'spare',
    purchaseDate: null,
    purchasePrice: null,
    usefulLifeMonths: null,
    serialNo: null,
    updatedAt: '2026-03-10T08:00:00.000',
  },
];

beforeAll(async () => {
  app = await createTestApp({ seeds: true });
  const db = app.container.resolve(databaseManagerToken);
  const model = await db
    .query()
    .selectFrom('models')
    .select(['id', 'categoryId', 'manufacturerId'])
    .executeTakeFirstOrThrow<{
      id: string;
      categoryId: string;
      manufacturerId: string;
    }>();
  const location = await db
    .query()
    .selectFrom('locations')
    .select('id')
    .executeTakeFirstOrThrow<{ id: string }>();
  for (const device of DEVICES) {
    await db
      .query()
      .insertInto('devices')
      .values({
        ...device,
        modelId: model.id,
        categoryId: model.categoryId,
        manufacturerId: model.manufacturerId,
        status: 'inStock',

        ownership: 'owned',
        depreciationMethod: 'none',
        ownerId: 'mia',
        createdById: 'mia',
        locationId: location.id,
        createdAt: at,
      })
      .execute();
  }
  for (const disposal of DISPOSALS) {
    await db
      .query()
      .insertInto('disposals')
      .values({
        ...disposal,
        disposalNo: disposal.id,
        method: 'scrap',
        reason: 'endOfLife',
        status: 'draft',
        ownerId: 'mia',
        createdAt: at,
        updatedAt: at,
      })
      .execute();
  }
});

const DISPOSALS = [
  { id: 'a', statusChangedAt: '2026-01-10T08:00:00.000Z' },
  { id: 'b', statusChangedAt: '2026-02-10T08:00:00.000Z' },
];

afterAll(async () => {
  await app?.destroy();
});

const scopeOf = (collection: string, root: unknown): FilterAst =>
  ({
    kind: 'filter',
    version: 1,
    collection: `main.${collection}`,
    root,
  }) as FilterAst;

const condition = (
  field: string,
  operator: string,
  value?: unknown,
  more = {},
) => ({ kind: 'condition', path: [field], operator, value, ...more });

const idsIn = async (collection: string, root: unknown) =>
  (
    await app.container
      .resolve(databaseManagerToken)
      .query()
      .selectFrom(collection)
      .select('id')
      .where((eb) => compileAuthzScope(eb, scopeOf(collection, root)))
      .orderBy('id')
      .execute<{ id: string }>()
  ).map((row) => row.id);

const devices = (field: string, operator: string, value?: unknown, more = {}) =>
  idsIn('devices', condition(field, operator, value, more));

describe('a scope as a WHERE clause', () => {
  it('names the kind of every column of the ITAM collections', async () => {
    const connection = app.container.resolve(databaseManagerToken).connection();
    const kinds: Record<string, string> = {
      boolean: 'boolean',
      date: 'date',
      datetime: 'datetime',
      datetimeTz: 'datetimeTz',
      json: 'json',
      integer: 'integer',
      // None yet: one needs a kind, and a range, of its own.
      bigInt: 'bigInt',
      decimal: 'number',
      float: 'number',
      double: 'number',
    };
    const wrong: string[] = [];
    let seen = 0;
    for (const { name } of ITAM_COLLECTIONS) {
      const stored = await connection.collections.get(name);
      for (const field of stored?.fields ?? []) {
        if ('target' in field) continue;
        seen += 1;
        if (fieldKind(name, field.name) !== (kinds[field.type] ?? 'text')) {
          wrong.push(`${name}.${field.name}: ${field.type}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(seen).toBeGreaterThan(200);
  });

  it.each<[string, string, unknown, string[]]>([
    // The records a rule names one by one.
    ['id', '$in', ['a', 'c', 'elsewhere'], ['a', 'c']],
    ['id', '$in', [], []],
    ['purchasePrice', '$in', [900, 1000], ['a', 'b']],
    // Text, whatever its case, with the wildcards taken literally.
    ['name', '$includes', 'SALES', ['a', 'b']],
    ['name', '$includes', '100%_', ['a']],
    ['name', '$includes', '!', []],
    ['name', '$notIncludes', 'sales', ['c']],
    ['name', '$startsWith', 'sales', ['a', 'b']],
    ['name', '$endsWith', 'mac', ['a', 'c']],
    // A column that holds nothing does not "not contain" anything in SQL.
    ['notes', '$notIncludes', 'spare', ['b']],
    // Nothing: no value, or for text an empty one.
    ['notes', '$empty', undefined, ['a', 'b']],
    ['notes', '$notEmpty', undefined, ['c']],
    ['purchaseDate', '$empty', undefined, ['c']],
    ['purchaseDate', '$notEmpty', undefined, ['a', 'b']],
    ['purchasePrice', '$empty', undefined, ['c']],
    ['purchaseDate', '$eq', null, ['c']],
    ['purchaseDate', '$ne', null, ['a', 'b']],
    // Dates and moments.
    ['purchaseDate', '$dateOn', '2026-01-10', ['a']],
    ['purchaseDate', '$dateNotOn', '2026-01-10', ['b']],
    ['purchaseDate', '$dateBefore', '2026-02-10', ['a']],
    ['purchaseDate', '$dateNotAfter', '2026-02-10', ['a', 'b']],
    ['purchaseDate', '$dateAfter', '2026-01-10', ['b']],
    ['purchaseDate', '$dateNotBefore', '2026-01-10', ['a', 'b']],
    // The end is left out.
    ['purchaseDate', '$dateBetween', ['2026-01-10', '2026-02-10'], ['a']],
    ['updatedAt', '$dateBefore', '2026-02-10T08:00:00.000', ['a']],
    ['updatedAt', '$dateNotBefore', '2026-02-10T08:00:00', ['b', 'c']],
    [
      'updatedAt',
      '$dateBetween',
      ['2026-01-10T08:00:00.000', '2026-03-10T08:00:00.000'],
      ['a', 'b'],
    ],
    // As before.
    ['name', '$eq', 'sales tablet', ['b']],
    ['purchasePrice', '$gt', 900, ['b']],
    ['purchasePrice', '$lte', 900, ['a']],
    ['purchasePrice', '$lt', 900.5, ['a']],
    ['usefulLifeMonths', '$eq', 36, ['a']],
    ['usefulLifeMonths', '$gte', '36', ['a', 'b']],
    // Pasted with a non-breaking space.
    ['usefulLifeMonths', '$eq', '36\u00a0', ['a']],
    ['purchasePrice', '$eq', '900\u00a0', ['a']],
    ['usefulLifeMonths', '$lte', 2147483647, ['a', 'b']],
    ['usefulLifeMonths', '$gt', -2147483648, ['a', 'b']],
    // A member the column cannot hold is left out of the list.
    ['usefulLifeMonths', '$in', [36, 1.5, 2147483648], ['a']],
    // The number is compared as the text it reads as.
    ['serialNo', '$eq', 5, ['a']],
    ['serialNo', '$ne', 5, ['b']],
    ['serialNo', '$in', [5], ['a']],
  ])('compiles %s %s %j', async (field, operator, value, expected) => {
    expect(await devices(field, operator, value)).toEqual(expected);
  });

  it('compares text without its case when the rule says so', async () => {
    expect(
      await devices('name', '$eq', 'SALES TABLET', { mode: 'insensitive' }),
    ).toEqual(['b']);
    expect(await devices('name', '$eq', 'SALES TABLET')).toEqual([]);
    expect(
      await devices('serialNo', '$eq', 5, { mode: 'insensitive' }),
    ).toEqual(['a']);
  });

  it('reads yes and no', async () => {
    const all = await idsIn('categories', {
      kind: 'group',
      logic: 'and',
      items: [],
    });
    const yes = await idsIn(
      'categories',
      condition('requiresSerial', '$isTruly'),
    );
    const no = await idsIn(
      'categories',
      condition('requiresSerial', '$isFalsy'),
    );
    expect(yes.length).toBeGreaterThan(0);
    expect(no.length).toBeGreaterThan(0);
    expect([...yes, ...no].toSorted()).toEqual(all.toSorted());
    expect(
      await idsIn('categories', condition('requiresSerial', '$eq', true)),
    ).toEqual(yes);
  });

  // PostgreSQL fails these queries and SQLite answers something; a rule that
  // cannot be asked of the column lets nothing through on either.
  it.each<[string, string, unknown]>([
    ['purchasePrice', '$includes', '9'],
    ['purchaseDate', '$startsWith', '2026'],
    ['purchasePrice', '$eq', 'cheap'],
    ['purchaseDate', '$eq', 'soon'],
    ['purchaseDate', '$dateOn', '2026-02-30'],
    ['purchaseDate', '$gt', 5],
    ['purchaseDate', '$dateBetween', ['2026-01-10']],
    ['updatedAt', '$dateOn', '2026-01-10'],
    ['updatedAt', '$dateBefore', '2026-12-31'],
    ['name', '$dateBefore', '2026-12-31'],
    ['name', '$isFalsy', undefined],
    ['name', '$in', 'sales tablet'],
    ['attributes', '$eq', '{}'],
    // Values an integer column cannot be compared with.
    ['usefulLifeMonths', '$gt', 1.5],
    ['usefulLifeMonths', '$ne', '1.5'],
    ['usefulLifeMonths', '$lt', 2147483648],
    ['usefulLifeMonths', '$gt', '-2147483649'],
    ['usefulLifeMonths', '$ne', Number.NaN],
    ['purchasePrice', '$ne', Number.POSITIVE_INFINITY],
    ['name', '$ne', Number.NaN],
    ['name', '$in', [Number.POSITIVE_INFINITY]],
    // Dates and moments that do not exist.
    ['purchaseDate', '$ne', '0999-12-31'],
    ['purchaseDate', '$dateAfter', '0000-01-01'],
    ['updatedAt', '$dateAfter', '0999-12-31T00:00:00'],
    ['updatedAt', '$ne', '2026-01-10T08:00:00+25:00'],
  ])('lets nothing through for %s %s %j', async (field, operator, value) => {
    expect(await devices(field, operator, value)).toEqual([]);
  });

  it('refuses an operator it does not know, wherever it stands', async () => {
    await expect(devices('name', '$regex', '.*')).rejects.toThrow(
      'Unsupported scope operator',
    );
    await expect(
      idsIn('devices', {
        kind: 'group',
        logic: 'or',
        items: [condition('id', '$in', ['a']), condition('name', '$anyOf', [])],
      }),
    ).rejects.toThrow('Unsupported scope operator');
  });

  it.each<[string, unknown, string[]]>([
    // An instant, whatever offset it is written with.
    ['$dateAfter', '2026-01-10T08:00:00Z', ['b']],
    ['$dateNotAfter', '2026-01-10T22:00:00+14:00', ['a']],
    // Offsets and years no instant has, and a time without an offset.
    ['$ne', '2026-01-10T08:00:00+25:00', []],
    ['$dateAfter', '2026-01-10T08:00:00+14:30', []],
    ['$dateAfter', '2026-01-10T08:00:00-00:00', []],
    ['$dateAfter', '0999-12-31T00:00:00Z', []],
    ['$dateAfter', '2026-01-10T08:00:00', []],
    ['$dateBetween', ['2026-01-01T00:00:00+25:00', '2026-12-31T00:00:00Z'], []],
  ])('compares an instant with %s %j', async (operator, value, expected) => {
    expect(
      await idsIn('disposals', condition('statusChangedAt', operator, value)),
    ).toEqual(expected);
  });

  // Names every object answers to are not operators.
  it.each([
    'toString',
    'valueOf',
    'constructor',
    '__proto__',
    'hasOwnProperty',
  ])('refuses the operator %s', async (operator) => {
    for (const field of ['name', 'purchasePrice', 'purchaseDate']) {
      await expect(devices(field, operator, 'sales')).rejects.toThrow(
        `Unsupported scope operator: ${operator}`,
      );
    }
  });

  it('limits a list that joins another table to sort by its name', async () => {
    const definition = findItamCollection('models')!;
    const db = app.container.resolve(databaseManagerToken);
    const [first] = await idsIn(
      'models',
      condition('name', '$includes', 'mac'),
    );
    const list = await listCollection(
      db,
      definition,
      { sort: 'manufacturerName' },
      {
        type: 'database',
        collection: 'main.models',
        action: 'read',
        scope: scopeOf('models', condition('id', '$in', [first])),
        fields: [],
        fieldAccess: { input: '*', output: '*' },
        allFields: true,
      },
    );
    expect(list.total).toBe(1);
    expect(list.data.map((row) => row.id)).toEqual([first]);
  });
});
