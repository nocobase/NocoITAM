// @vitest-environment node
import { toCsv as exportCsv } from '@nocobase/app-plugin-import-export/server/csv';
import {
  importExportToken,
  type RecordExportData,
} from '@nocobase/app-plugin-import-export/server/tokens';
import { databaseManagerToken } from '@nocobase/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { approvalEnginePortToken } from '../../server/providers/itam/approval-engine.js';
import {
  maintenanceServiceToken,
  numberingServiceToken,
} from '../../server/providers/index.js';
import type { CommentInput } from '../../server/providers/itam/comments.js';
import {
  createDemoService,
  demoServiceToken,
  type DemoLanguage,
} from '../../server/providers/itam/demo.js';
import { BusinessRuleError } from '../../server/providers/itam/errors.js';
import {
  auditServiceToken,
  deviceServiceToken,
  disposalServiceToken,
  entitlementServiceToken,
  masterDataServiceToken,
  procurementServiceToken,
  repairServiceToken,
  stockServiceToken,
} from '../../server/providers/itam/index.js';
import { deviceConnectionsServiceToken } from '../../server/providers/itam/device-connections.js';
import { deviceReviewServiceToken } from '../../server/providers/itam/device-review.js';
import { deviceSyncServiceToken } from '../../server/providers/itam/device-sync.js';
import { workbenchServiceToken } from '../../server/providers/itam/workbench.js';
import { addDays, today } from '../../server/providers/itam/dates.js';
import { deviceRoutes } from '../../server/routes/itam/devices.js';
import { disposalRoutes } from '../../server/routes/itam/disposals.js';
import { entitlementRoutes } from '../../server/routes/itam/entitlements.js';
import { masterDataRoutes } from '../../server/routes/itam/master-data.js';
import { purchaseOrderRoutes } from '../../server/routes/itam/purchase-orders.js';
import { stockRoutes } from '../../server/routes/itam/stock.js';
import { workbenchRoutes } from '../../server/routes/itam/workbench.js';
import {
  createTestApp,
  json,
  type TestApp,
  importExportRoutes,
} from '../support/test-app.js';
import { timeLimit } from '../support/test-database.js';
import { IMPORT_SPECS } from '../../server/providers/itam/imports.js';
import {
  DATA_WIPE_OPTIONS,
  WIPE_METHODS,
} from '../../server/providers/itam/disposals.js';
import { listCollection } from '../../server/providers/itam/collection-query.js';
import { findItamCollection } from '../../server/providers/itam/collections.js';

// Full-story imports exercise the real services and exceed the default 30-second budget.
// Keep the longer budget local to this integration file.
vi.setConfig({ testTimeout: timeLimit(120_000) });

const manager = { user: 'mia', role: 'manager' as const };
const employee = { user: 'li', role: 'employee' as const };

/** CSV import and export run on the import-export plugin's routes, the rest on ITAM's. */
const apiPath = (path: string): string =>
  /^(imports|exports)\//.test(path)
    ? `/api/importExport/${path}`
    : `/api/itam/${path}`;

/** An import's row report, as the import-export plugin answers it. */
interface Report {
  creates: number;
  errors: number;
  rows: {
    line: number;
    status: string;
    id?: string;
    problems: { code: string; field?: string; message: string }[];
  }[];
}

/** A row's problems in English. */
const messages = (row: Report['rows'][number] | undefined) =>
  row?.problems.map((problem) => problem.message);

describe('CSV import / export and demo data', () => {
  let app: TestApp;
  const post = (
    path: string,
    body: Record<string, unknown> = {},
    who: { user: string; role: 'employee' | 'support' | 'manager' } = manager,
  ) => app.request(apiPath(path), { ...json(body), ...who });
  const get = (
    path: string,
    who: { user: string; role: 'employee' | 'support' | 'manager' } = manager,
  ) => app.request(apiPath(path), who);
  const data = async <T = Record<string, unknown>>(
    response: Response,
  ): Promise<T> => ((await response.json()) as { data: T }).data;
  // The demo service the sample data and the Demo Mode dataset call
  // (2026-12-09: it has no routes of its own), answered as a response so the
  // checks read as the other requests' do; a refusal is a 422.
  const respond = async (work: () => Promise<unknown>): Promise<Response> => {
    try {
      return Response.json({ data: await work() });
    } catch (error) {
      if (!(error instanceof BusinessRuleError)) throw error;
      return Response.json(
        { code: error.rule, message: error.message },
        { status: 422 },
      );
    }
  };
  const demo = () => app.container.resolve(demoServiceToken);
  const generateDemo = (body: { language?: DemoLanguage } = {}) =>
    respond(() => demo().generate(manager.user, body.language));
  const demoStatus = () => respond(() => demo().status());
  const clearDemo = () => respond(() => demo().clear(manager.user));

  beforeEach(async () => {
    app = await createTestApp({ seeds: true });
    for (const routes of [
      masterDataRoutes,
      deviceRoutes,
      disposalRoutes,
      entitlementRoutes,
      purchaseOrderRoutes,
      stockRoutes,
      workbenchRoutes,
      importExportRoutes,
    ])
      await app.mount(routes);
  });

  afterEach(async () => {
    await app.destroy();
  });

  it('checks CSV prices and inventory totals in both preview and direct commit', async () => {
    await post('imports/locations/commit', {
      csv: 'name,type\nBounds HQ,company',
    });
    for (const [collection, csv, field] of [
      [
        'purchaseOrders',
        'orderKey,reason,itemType,quantity,unitPrice\nA,other,device,1,-4',
        'unitPrice',
      ],
      [
        'purchaseOrders',
        'orderKey,reason,itemType,quantity,unitPrice\nA,other,device,10001,4',
        'quantity',
      ],
      [
        'devices',
        'Serial,Model,Location,Price\nNEG,ThinkPad T14 Gen 5,Bounds HQ,-50',
        'purchasePrice',
      ],
      [
        'entitlements',
        'kind,name,software,seatCount,unitPrice\nsubscription,Plan,Figma,2,-9',
        'unitPrice',
      ],
      [
        'entitlements',
        'kind,name,software,seatCount\nsubscription,Plan,Figma,1000001',
        'seatCount',
      ],
      [
        'stockItems',
        'name,kind,category,location,totalQuantity\nM,accessory,Mouse,Bounds HQ,1000001',
        'totalQuantity',
      ],
      [
        'stockItems',
        'name,kind,category,location,minimumQuantity\nM,accessory,Mouse,Bounds HQ,1000001',
        'minimumQuantity',
      ],
    ]) {
      for (const phase of ['validate', 'commit']) {
        const report = await data<Report>(
          await post('imports/' + collection + '/' + phase, { csv }),
        );
        expect(report.rows[0]?.problems).toMatchObject([{ field }]);
        expect(report.creates).toBe(0);
      }
    }
  });
  it('accepts one million stock units through both the API and CSV', async () => {
    const response = await post('stock', {
      kind: 'accessory',
      name: 'Stock limit',
      modelId: 'model-mx-master-3s',
      locationId: 'loc-hq',
      totalQuantity: 1000000,
      minimumQuantity: 1000000,
    });
    expect(response.status).toBe(201);
    await post('imports/locations/commit', {
      csv: 'name,type\nBounds HQ,company',
    });
    const csv =
      'name,kind,category,model,location,totalQuantity,minimumQuantity\nM,accessory,Mouse,MX Master 3S,Bounds HQ,1000000,1000000';
    for (const phase of ['validate', 'commit']) {
      const report = await data<Report>(
        await post('imports/stockItems/' + phase, { csv }),
      );
      expect(report.rows[0]?.problems).toEqual([]);
      expect(report.creates).toBe(1);
    }
  });
  it('accepts one million seats through both the API and CSV', async () => {
    const product = await app.db.database
      .query()
      .selectFrom('softwareProducts')
      .select('id')
      .where('name', '=', 'Figma')
      .executeTakeFirstOrThrow();
    const response = await post('entitlements', {
      name: 'Design plan',
      kind: 'perpetual',
      softwareProductId: product.id,
      licensingModel: 'perUser',
      seatCount: 1000000,
    });
    expect(response.status).toBe(201);
    const csv =
      'kind,name,software,licensingModel,seatCount\nperpetual,Design seats,Figma,perUser,1000000';
    for (const phase of ['validate', 'commit']) {
      const report = await data<Report>(
        await post('imports/entitlements/' + phase, { csv }),
      );
      expect(report.rows[0]?.problems).toEqual([]);
      expect(report.creates).toBe(1);
    }
  });
  it('exports past page one and stabilizes ties with hidden timestamps', async () => {
    const database = app.db.database;
    const now = '2026-01-01 00:00:00';
    for (let start = 0; start < 5001; start += 100) {
      const records = Array.from(
        { length: Math.min(100, 5001 - start) },
        (_, i) => {
          const id = String(5001 - start - i).padStart(5, '0');
          return {
            id,
            name: 'Batch' + id,
            website: 'same',
            createdAt: now,
            updatedAt: now,
          };
        },
      );
      await database
        .query()
        .insertInto('manufacturers')
        .values(records)
        .execute();
    }
    const filtered = await data<{ rows: unknown[] }>(
      await get('exports/manufacturers?q=Batch00'),
    );
    expect(filtered.rows).toHaveLength(999);
    const capped = await data<{ rows: unknown[]; truncated: boolean }>(
      await get('exports/manufacturers'),
    );
    expect(capped.truncated).toBe(true);
    expect(capped.rows).toHaveLength(5000);
    const definition = findItamCollection('manufacturers');
    if (!definition) throw new Error('Missing collection');
    const ids = [];
    for (const page of [1, 2, 3]) {
      const result = await listCollection(
        database,
        definition,
        { page, pageSize: 3, sort: 'website', filter: { website: 'same' } },
        {
          type: 'database',
          collection: 'manufacturers',
          action: 'read',
          scope: true,
          fields: [],
          fieldAccess: { input: '*', output: ['id', 'website'] },
        },
      );
      ids.push(...result.data.map((row) => row.id));
    }
    expect(ids).toEqual(
      Array.from({ length: 9 }, (_, i) => String(i + 1).padStart(5, '0')),
    );
  });

  it('exports past 200 purchase orders in the line layout', async () => {
    const now = '2026-01-01 00:00:00';
    const orders = Array.from({ length: 201 }, (_, i) => ({
      id: 'order-' + i,
      orderNo: 'PO-' + i,
      reason: 'newHire',
      ownerId: 'mia',
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    }));
    for (let offset = 0; offset < orders.length; offset += 50)
      await app.db.database
        .query()
        .insertInto('purchaseOrders')
        .values(orders.slice(offset, offset + 50))
        .execute();
    const table = await data<{ rows: unknown[] }>(
      await get('exports/purchaseOrders?layout=lines'),
    );
    expect(table.rows).toHaveLength(201);
  });

  it('keeps existing tree sort and category options when only the required fields are imported', async () => {
    for (const [collection, csv] of [
      ['locations', 'name,type\nSample Room,room'],
      ['departments', 'name\nSample Department'],
      ['categories', 'name,appliesTo\nSample Category,device'],
    ] as const) {
      const commit = async () =>
        data<Report>(await post('imports/' + collection + '/commit', { csv }));
      const created = await commit();
      expect(created.creates).toBe(1);
      const id = created.rows[0]!.id!;
      const values =
        collection === 'categories'
          ? { sort: 70, requiresSerial: true, assignableToPerson: false }
          : { sort: 70 };
      const db = app.db.database.query();
      await db
        .updateTable(collection)
        .set(values)
        .where('id', '=', id)
        .execute();
      expect((await commit()).rows[0]?.status).toBe('updated');
      const row = await db
        .selectFrom(collection)
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirstOrThrow<Record<string, unknown>>();
      expect(row.sort).toBe(70);
      if (collection === 'categories') {
        expect(Boolean(row.requiresSerial)).toBe(true);
        expect(Boolean(row.assignableToPerson)).toBe(false);
      }
    }
  });

  it('reports the parent rule when committing a location update', async () => {
    const commit = async (csv: string) =>
      data<Report>(await post('imports/locations/commit', { csv }));
    expect((await commit('name,type\nNorth,room')).creates).toBe(1);
    const report = await commit('name,type,parent\nNorth,room,North');
    expect(report.rows[0]?.problems).toEqual([
      {
        code: 'rejected',
        field: 'parentId',
        message: 'A record cannot be its own parent',
      },
    ]);
  });

  it('requires vendor types at validation and before writing', async () => {
    for (const step of ['validate', 'commit']) {
      const report = await data<Report>(
        await post('imports/vendors/' + step, { csv: 'name\nExample' }),
      );
      expect(report.rows[0]?.problems).toContainEqual(
        expect.objectContaining({ code: 'required', field: 'types' }),
      );
    }
  });

  it('takes its lists off the import-export plugin when it stops', async () => {
    const other = await createTestApp();
    const registry = other.container.resolve(importExportToken);
    expect(registry.names()).toEqual(
      expect.arrayContaining(['devices', 'people', 'purchaseOrders']),
    );
    await other.destroy();
    expect(registry.names()).toEqual([]);
  });

  it('reimports an exported person without changing the phone or notes', async () => {
    const person = {
      name: 'Sam',
      employeeNo: 'E-CSV',
      phone: '+86 13800000000',
      notes: '- Original',
    };
    const department = await data<{ id: string }>(
      await post('master/departments', { name: 'Import Dept' }),
    );
    const created = await post('master/people', {
      ...person,
      departmentId: department.id,
    });
    expect(created.status).toBe(201);
    const { id } = await data<{ id: string }>(created);
    const exported = await data<RecordExportData>(
      await get('exports/people?columns=name,employeeNo,phone,notes&q=E-CSV'),
    );
    expect(exported.rows).toEqual([expect.objectContaining(person)]);
    const csv = exportCsv(exported.columns, exported.rows);
    expect(csv).toContain("'+86 13800000000");
    expect(csv).toContain("'- Original");
    const report = await data<Report>(
      await post('imports/people/commit', { csv }),
    );
    expect(report).toMatchObject({
      creates: 0,
      errors: 0,
      rows: [{ status: 'updated', id }],
    });
    expect(await data(await get(`master/people/${id}`))).toMatchObject(person);
  });

  it('imports people, their status following the dates in the file', async () => {
    // The spec sent a status of its own, which creating a person refuses —
    // every row of a people import failed until 2026-10-06.
    expect(
      (await post('imports/departments/commit', { csv: 'Name\nImport Dept\n' }))
        .status,
    ).toBe(200);
    const csv = [
      'Name,Employee No,Department,Hire Date,Leave Date',
      'Early Bird,E-1,Import Dept,2020-01-01,',
      'New Face,E-2,Import Dept,2099-01-01,',
      'Gone Soon,E-3,Import Dept,2020-01-01,2020-06-30',
    ].join('\n');
    const committed = await data<{
      creates: number;
      errors: number;
      rows: { status: string; id?: string; errors?: string[] }[];
    }>(await post('imports/people/commit', { csv }));
    expect(committed.rows.flatMap((row) => row.errors ?? [])).toEqual([]);
    expect(committed.creates).toBe(3);
    const statuses = await Promise.all(
      committed.rows.map(
        async (row) =>
          (
            await data<{ employmentStatus: string }>(
              await get(`master/people/${row.id}`),
            )
          ).employmentStatus,
      ),
    );
    expect(statuses).toEqual(['active', 'pending', 'left']);
  });

  it('imports master data then devices by name references, reports errors, exports the filter', async () => {
    const step = (
      collection: string,
      name: string,
      csv: string,
      mapping?: Record<string, string>,
    ) =>
      post(
        `imports/${collection}/${name}`,
        mapping ? { csv, mapping } : { csv },
      );
    const manufacturers = 'Name,Website\nDemo Apple,https://apple.example\n';
    expect((await step('manufacturers', 'commit', manufacturers)).status).toBe(
      200,
    );
    await step(
      'categories',
      'commit',
      'name,appliesTo,requiresSerial\nLaptop,device,yes\n',
    );
    const models = 'Model,Category,Brand\nMacBook Pro 14,Laptop,Demo Apple\n';
    const preview = await data<{
      mapping: Record<string, string>;
      total: number;
    }>(await step('models', 'preview', models));
    expect(preview.mapping).toEqual({
      name: 'Model',
      categoryId: 'Category',
      manufacturerId: 'Brand',
    });
    expect((await step('models', 'commit', models)).status).toBe(200);
    await step('locations', 'commit', 'name,type\nHQ,company\n');

    const leased =
      'Serial,Model,Location,ownership\nSN-L,MacBook Pro 14,HQ,leased';
    for (const phase of ['validate', 'commit']) {
      const report = await data<Report>(await step('devices', phase, leased));
      expect(report.rows[0]?.problems).toEqual([
        {
          code: 'rejected',
          field: 'lenderVendorId',
          message:
            'Leased and borrowed devices need a lender and a return date',
        },
      ]);
    }

    const devicesCsv = [
      'Device No,Serial,Model,Location,Purchase Date,Price',
      'AS-100,SN-A,MacBook Pro 14,HQ,2025-03-01,12000',
      ',SN-B,MacBook Pro 14,HQ,2025/3/2,9000',
      ',SN-C,Unknown model,HQ,2025-03-03,1',
      ',SN-A,MacBook Pro 14,HQ,bad-date,1',
    ].join('\n');
    const validated = await data<{
      creates: number;
      errors: number;
      rows: Report['rows'];
    }>(await step('devices', 'validate', devicesCsv));
    expect(validated.creates).toBe(2);
    expect(validated.errors).toBe(2);
    expect(validated.rows[2]?.problems[0]).toMatchObject({
      code: 'noMatch',
      field: 'modelId',
    });
    expect(messages(validated.rows[3])).toEqual(
      expect.arrayContaining([
        expect.stringContaining('duplicated'),
        expect.stringContaining('YYYY-MM-DD'),
      ]),
    );
    const committed = await data<{
      creates: number;
      errors: number;
      rows: { status: string; id?: string }[];
    }>(await step('devices', 'commit', devicesCsv));
    expect(committed.creates).toBe(2);
    expect(committed.rows[0]?.status).toBe('created');
    // A second run of the same file updates the matched rows instead of duplicating them.
    const again = await data<{ updates: number; creates: number }>(
      await step('devices', 'validate', devicesCsv),
    );
    expect(again.updates).toBe(2);
    expect(again.creates).toBe(0);
    expect(
      (await step('devices', 'commit', devicesCsv, undefined)).status,
    ).toBe(200);
    expect((await get('devices?q=SN-')).status).toBe(200);
    expect(
      ((await (await get('devices')).json()) as { total: number }).total,
    ).toBe(2);

    const exported = await data<{
      columns: string[];
      rows: Record<string, unknown>[];
    }>(
      await get(
        'exports/devices?filter[status]=inStock&columns=deviceNo,serialNo,purchasePrice',
      ),
    );
    expect(exported.columns).toEqual(['deviceNo', 'serialNo', 'purchasePrice']);
    expect(exported.rows).toContainEqual(
      expect.objectContaining({ deviceNo: 'AS-100' }),
    );
    expect(exported.rows.map((row) => Number(row.purchasePrice))).toContain(
      12000,
    );
    // References export as names, the way the pages and an import read them.
    const withModel = await (
      await get('exports/devices?columns=deviceNo,modelId,locationId')
    ).text();
    expect(withModel).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    expect(withModel).toContain('MacBook Pro 14');
    // Every field, when none are asked for, is every field a person reads.
    const everything = await data<{ columns: string[] }>(
      await get('exports/devices'),
    );
    expect(everything.columns).toEqual(
      expect.arrayContaining(['deviceNo', 'serialNo', 'modelId']),
    );
    expect(everything.columns).not.toContain('id');
    // Employees export nothing they cannot read.
    expect((await get('exports/devices', employee)).status).toBe(403);
    expect(
      (await post('imports/devices/commit', { csv: devicesCsv }, employee))
        .status,
    ).toBe(403);
  });

  // A model has no replacement cycle of its own — its category has
  // (2026-12-17): a file's cycle column maps to nothing, and the rest of the
  // row still imports.
  it('imports models with only the fields a model has', async () => {
    const step = (collection: string, name: string, csv: string) =>
      post(`imports/${collection}/${name}`, { csv });
    await step('manufacturers', 'commit', 'name\nDemo Lenovo\n');
    await step(
      'categories',
      'commit',
      'name,appliesTo,replacementMonths\nDesktop,device,60\n',
    );
    const models = [
      'name,categoryId,manufacturerId,warrantyMonths,replacementMonths',
      'ThinkCentre M90,Desktop,Demo Lenovo,36,48',
    ].join('\n');
    const preview = await data<{ mapping: Record<string, string> }>(
      await step('models', 'preview', models),
    );
    expect(preview.mapping).toEqual({
      name: 'name',
      categoryId: 'categoryId',
      manufacturerId: 'manufacturerId',
      warrantyMonths: 'warrantyMonths',
    });
    const committed = await step('models', 'commit', models);
    expect(committed.status).toBe(200);
    expect(await data(committed)).toMatchObject({ creates: 1, errors: 0 });
    const database = app.container.resolve(databaseManagerToken).query();
    expect(
      await database
        .selectFrom('models')
        .select(['warrantyMonths'])
        .where('name', '=', 'ThinkCentre M90')
        .executeTakeFirst(),
    ).toMatchObject({ warrantyMonths: 36 });
    // The category keeps its cycle.
    expect(
      await database
        .selectFrom('categories')
        .select(['replacementMonths'])
        .where('name', '=', 'Desktop')
        .executeTakeFirst(),
    ).toMatchObject({ replacementMonths: 60 });
    // And no list maps a column its records do not have; an order's lines
    // carry the item columns.
    const unknown = Object.entries(IMPORT_SPECS)
      .filter(([collection]) => collection !== 'purchaseOrders')
      .flatMap(([collection, spec]) => {
        const fields = findItamCollection(collection)?.fields ?? [];
        return spec.fields
          .filter((field) => !fields.includes(field.key))
          .map((field) => `${collection}.${field.key}`);
      });
    expect(unknown).toEqual([]);
  });

  it('imports purchase orders as documents, one order per order number', async () => {
    const step = (collection: string, name: string, csv: string) =>
      post(`imports/${collection}/${name}`, { csv });
    await step('manufacturers', 'commit', 'Name\nDemo Lenovo\n');
    await step(
      'categories',
      'commit',
      [
        'name,appliesTo,requiresSerial',
        'Laptop,device,yes',
        'Dock,accessory,no',
      ].join('\n'),
    );
    await step(
      'models',
      'commit',
      [
        'Model,Category,Brand',
        'T14,Laptop,Demo Lenovo',
        'USB-C Dock,Dock,Demo Lenovo',
      ].join('\n'),
    );
    await step('vendors', 'commit', 'name,types\nDemo Supplier,equipment\n');

    const csv = [
      'Order No,reason,vendor,expectedAt,itemType,model,qty,price',
      'PO-A,newHire,Demo Supplier,2026-10-01,device,T14,2,9000',
      'PO-A,newHire,,,accessory,USB-C Dock,2,600',
      'PO-B,project,Demo Supplier,,device,T14,1,12000',
    ].join('\n');
    const preview = await data<{
      groupBy?: string;
      mapping: Record<string, string>;
    }>(await step('purchaseOrders', 'preview', csv));
    // The wizard is told the rows group, and the columns map by their aliases.
    expect(preview.groupBy).toBe('orderKey');
    expect(preview.mapping).toMatchObject({
      orderKey: 'Order No',
      itemType: 'itemType',
      quantity: 'qty',
      unitPrice: 'price',
    });

    // Validating writes nothing, and spends no order number.
    expect(
      await data<{ creates: number; errors: number }>(
        await step('purchaseOrders', 'validate', csv),
      ),
    ).toMatchObject({ creates: 2, errors: 0 });
    const committed = await data<{
      creates: number;
      errors: number;
      rows: { line: number; status: string; id?: string }[];
    }>(await step('purchaseOrders', 'commit', csv));
    expect(committed.errors).toBe(0);
    // Two orders, however many rows.
    expect(committed.creates).toBe(2);
    // Every row is a line, and the two rows of PO-A land on one order.
    expect(committed.rows.map((row) => row.status)).toEqual([
      'created',
      'created',
      'created',
    ]);
    expect(committed.rows[0]?.id).toBe(committed.rows[1]?.id);
    expect(committed.rows[2]?.id).not.toBe(committed.rows[0]?.id);

    const orders = await data<
      { id: string; status: string; orderNo: string }[]
    >(await get('purchase-orders?sort=createdAt&order=asc'));
    expect(orders).toHaveLength(2);
    // The application numbers the orders itself; the file's key only grouped them.
    expect(orders[0]?.orderNo).not.toBe('PO-A');
    expect(orders[0]?.status).toBe('draft');
    const first = await data<{ estimatedTotal: unknown }>(
      await get(`purchase-orders/${committed.rows[0]?.id}`),
    );
    expect(Number(first.estimatedTotal)).toBe(2 * 9000 + 2 * 600);
    const lines = await data<{ quantity: number }[]>(
      await get(`purchase-orders/${committed.rows[0]?.id}/lines`),
    );
    expect(lines).toHaveLength(2);

    // By line: one row per line, in the columns the import reads, so the
    // file imports back as new orders.
    const byLine = await data<{
      fileName: string;
      columns: string[];
      rows: Record<string, unknown>[];
    }>(await get('exports/purchaseOrders?layout=lines'));
    expect(byLine.fileName).toBe('purchaseOrders-lines');
    expect(byLine.columns.slice(0, 3)).toEqual([
      'orderKey',
      'status',
      'reason',
    ]);
    expect(byLine.columns).toEqual(
      expect.arrayContaining(['itemType', 'modelId', 'quantity', 'unitPrice']),
    );
    const ofFirst = byLine.rows.filter(
      (row) => row.orderKey === orders[0]?.orderNo,
    );
    expect(ofFirst).toEqual([
      expect.objectContaining({
        reason: 'newHire',
        vendorId: 'Demo Supplier',
        itemType: 'device',
        modelId: 'T14',
        quantity: 2,
      }),
      expect.objectContaining({ itemType: 'accessory', modelId: 'USB-C Dock' }),
    ]);
    const toCsv = (table: typeof byLine) =>
      [
        table.columns.join(','),
        ...table.rows.map((row) =>
          table.columns.map((column) => String(row[column] ?? '')).join(','),
        ),
      ].join('\n');
    expect(
      await data<{ creates: number; errors: number }>(
        await step('purchaseOrders', 'validate', toCsv(byLine)),
      ),
    ).toMatchObject({ creates: 2, errors: 0 });

    // A row that contradicts its order fails, and takes the whole order with
    // it: an order missing one of its lines is wrong in a way nobody sees.
    const conflicting = [
      'Order No,reason,itemType,model,qty',
      'PO-C,newHire,device,T14,1',
      'PO-C,project,device,T14,1',
      'PO-D,other,device,T14,not-a-number',
    ].join('\n');
    const validated = await data<{
      errors: number;
      rows: Report['rows'];
    }>(await step('purchaseOrders', 'validate', conflicting));
    expect(validated.errors).toBe(3);
    expect(validated.rows.map((row) => row.problems[0]?.code)).toEqual([
      'groupFailed',
      'differs',
      'notANumber',
    ]);
    expect(validated.rows[1]?.problems[0]?.field).toBe('reason');
    expect(
      ((await (await get('purchase-orders')).json()) as { total: number })
        .total,
    ).toBe(2);

    // A line the order service refuses (an accessory line on a laptop model)
    // is found when the file is validated, on its own line, and takes its
    // order with it; the next order still lands.
    const mismatched = [
      'Order No,reason,itemType,model,qty',
      'PO-E,newHire,device,T14,1',
      'PO-E,newHire,accessory,T14,1',
      'PO-F,project,accessory,USB-C Dock,3',
    ].join('\n');
    const checked = await data<Report>(
      await step('purchaseOrders', 'validate', mismatched),
    );
    expect(checked).toMatchObject({ creates: 1, errors: 2 });
    expect(checked.rows.map((row) => row.problems)).toEqual([
      [expect.objectContaining({ code: 'groupFailed' })],
      [
        {
          code: 'rejected',
          field: 'itemType',
          message: "The line type does not match the model's category",
        },
      ],
      [],
    ]);
    const partial = await data<Report>(
      await step('purchaseOrders', 'commit', mismatched),
    );
    expect(partial.rows.map((row) => row.status)).toEqual([
      'error',
      'error',
      'created',
    ]);
    expect(partial.rows[1]?.problems).toEqual(checked.rows[1]?.problems);
    const after = await data<{ id: string; orderNo: string }[]>(
      await get('purchase-orders?sort=createdAt&order=asc'),
    );
    expect(after).toHaveLength(3);
    expect(after.map((order) => order.id)).toContain(partial.rows[2]?.id);
    // Neither the checks nor the refused order spent a number.
    const numbers = after.map((order) =>
      Number(order.orderNo.replace(/\D/g, '')),
    );
    expect(numbers).toEqual([numbers[0], numbers[0]! + 1, numbers[0]! + 2]);

    // A vendor named by its id, as an export of ids writes it, is that
    // vendor, even retyped in capitals.
    const { vendorId } = await data<{ vendorId: string }>(
      await get(`purchase-orders/${committed.rows[0]?.id}`),
    );
    const byId = [
      'Order No,reason,vendor,itemType,model,qty',
      `PO-G,newHire,${vendorId.toUpperCase()},device,T14,1`,
    ].join('\n');
    expect(
      await data<Report>(await step('purchaseOrders', 'validate', byId)),
    ).toMatchObject({ creates: 1, errors: 0 });

    // Once two vendors' names compare alike, the name names neither: the
    // row says so and its order is not written, when validating or not.
    // (Imported, the name would match the existing vendor and update it.)
    await app.container
      .resolve(databaseManagerToken)
      .query()
      .insertInto('vendors')
      .values({
        id: 'look-alike-vendor',
        name: 'Demo-Supplier',
        types: ['equipment'],
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
    const ambiguous = [
      'Order No,reason,vendor,itemType,model,qty',
      'PO-H,newHire,,device,T14,1',
      'PO-H,newHire,demo supplier,accessory,USB-C Dock,1',
    ].join('\n');
    for (const name of ['validate', 'commit']) {
      const report = await data<Report>(
        await step('purchaseOrders', name, ambiguous),
      );
      expect(report.rows.map((row) => row.problems)).toEqual([
        [expect.objectContaining({ code: 'groupFailed' })],
        [
          expect.objectContaining({
            code: 'ambiguous',
            field: 'vendorId',
            params: { value: 'demo supplier', collection: 'vendors' },
          }),
        ],
      ]);
    }
    expect(await data<unknown[]>(await get('purchase-orders'))).toHaveLength(3);
  });

  it('shows the demo’s platforms as connected and syncs them from the demo', async () => {
    expect((await generateDemo({ language: 'zh-CN' })).status).toBe(200);
    const connections = app.container.resolve(deviceConnectionsServiceToken);
    expect(
      (await connections.describe()).map((row) => [row.source, row.origin]),
    ).toEqual([
      ['intune', 'demo'],
      ['jamf', 'demo'],
    ]);
    const sync = app.container.resolve(deviceSyncServiceToken);
    expect(
      (await sync.status()).map((source) => [source.key, source.configured]),
    ).toEqual([
      ['intune', true],
      ['jamf', true],
    ]);
    const query = () => app.container.resolve(databaseManagerToken).query();
    const before = (await query()
      .selectFrom('managedDevices')
      .select(['externalId', 'lastSyncAt', 'goneAt'])
      .execute()) as {
      externalId: string;
      lastSyncAt: string;
      goneAt: string | null;
    }[];
    const runs = await sync.runAll('manual');
    expect(runs.map((run) => [run.source, run.status])).toEqual([
      ['intune', 'succeeded'],
      ['jamf', 'succeeded'],
    ]);
    const after = new Map(
      (
        (await query()
          .selectFrom('managedDevices')
          .select(['externalId', 'lastSyncAt', 'goneAt'])
          .execute()) as typeof before
      ).map((row) => [row.externalId, row]),
    );
    // The record Intune dropped stays gone; the rest sync no earlier.
    expect(before.filter((row) => row.goneAt)).toHaveLength(1);
    for (const row of before) {
      expect(Boolean(after.get(row.externalId)?.goneAt)).toBe(
        Boolean(row.goneAt),
      );
      if (!row.goneAt)
        expect(
          Date.parse(after.get(row.externalId)!.lastSyncAt),
        ).toBeGreaterThanOrEqual(Date.parse(row.lastSyncAt));
    }
    // Made-up ids open no console page.
    expect((await sync.consoleUrls())('intune', 'demo-build-vm')).toBeNull();
  });

  it('generates the demo in the language asked for', async () => {
    const summary = await data<{ language: string | null }>(
      await generateDemo({ language: 'zh-CN' }),
    );
    expect(summary.language).toBe('zh-CN');
    const people = await data<
      { name: string; employmentStatus: string; leaveDate: string | null }[]
    >(await get('master/people?pageSize=50'));
    // 陈杰 left two days before the demo was imported, so the 离职交接
    // to-do has a whole handover to show and their laptop's syncs since
    // read as 离职后仍在线 (2026-10-22; it was the day itself).
    expect(people.find((person) => person.name === '陈杰')).toMatchObject({
      employmentStatus: 'left',
      leaveDate: addDays(today(), -2),
    });
    // An order carries what goes together (2026-10-30), not one model
    // each: the historical orders gather a vendor's deliveries by quarter.
    const lineRows = await app.container
      .resolve(databaseManagerToken)
      .query()
      .selectFrom('purchaseOrderLines')
      .select('purchaseOrderId')
      .execute<{ purchaseOrderId: string }>();
    const linesPerOrder = new Map<string, number>();
    for (const row of lineRows)
      linesPerOrder.set(
        row.purchaseOrderId,
        (linesPerOrder.get(row.purchaseOrderId) ?? 0) + 1,
      );
    expect(
      [...linesPerOrder.values()].filter((lines) => lines > 1).length,
    ).toBeGreaterThanOrEqual(15);
    // An order entered with the register has the timeline the order flow
    // writes: raised, placed, each line received, completed (2026-10-30;
    // it had none).
    const query = app.container.resolve(databaseManagerToken).query();
    const historical = await query
      .selectFrom('purchaseOrders')
      .select('id')
      .where('reason', '=', 'other')
      .where('status', '=', 'completed')
      .orderBy('orderNo', 'asc')
      .executeTakeFirst<{ id: string }>();
    const types = (
      await query
        .selectFrom('historyEvents')
        .select('type')
        .where('subjectType', '=', 'purchaseOrders')
        .where('subjectId', '=', historical!.id)
        .orderBy('createdAt', 'asc')
        .execute<{ type: string }>()
    ).map((row) => row.type);
    expect(types[0]).toBe('created');
    expect(types).toContain('received');
    expect(types.at(-1)).toBe('statusChange');
    // It arrived with its last delivery, not the day after.
    const [order] = await query
      .selectFrom('purchaseOrders')
      .select(['expectedAt', 'receivedAt'])
      .where('id', '=', historical!.id)
      .execute<{ expectedAt: string; receivedAt: string }>();
    const [last] = await query
      .selectFrom('devices')
      .select('purchaseDate')
      .where('purchaseOrderId', '=', historical!.id)
      .orderBy('purchaseDate', 'desc')
      .execute<{ purchaseDate: string }>();
    expect(order?.receivedAt).toBe(last?.purchaseDate);
  });

  it('runs one import at a time, and none over an imported demo', async () => {
    const first = generateDemo({ language: 'en-US' });
    // A second import is refused while the first runs.
    const second = await generateDemo({ language: 'en-US' });
    expect(second.status).toBe(422);
    expect(await second.json()).toMatchObject({ code: 'DEMO_IMPORTING' });
    expect((await first).status).toBe(200);
    expect(
      await data<{ generated: boolean }>(await demoStatus()),
    ).toMatchObject({ generated: true });
    // And once it is there, until it is cleared.
    const again = await generateDemo({ language: 'en-US' });
    expect(again.status).toBe(422);
    expect(await again.json()).toMatchObject({ code: 'DEMO_EXISTS' });
  });

  it('fills an empty default kit rather than adding a second one', async () => {
    // 设置本部门默认配置 on a department with nothing above it to copy.
    const empty = await data<{ id: string }>(
      await post('master/onboardingKits', {
        name: 'Technology default kit',
        departmentId: 'dept-tech',
        items: [],
      }),
    );
    expect((await generateDemo()).status).toBe(200);
    const kits = async () =>
      (
        (await (await get('master/onboardingKits?pageSize=200')).json()) as {
          data: {
            id: string;
            departmentId: string;
            position: string | null;
            items: unknown[];
          }[];
        }
      ).data.filter((kit) => kit.departmentId === 'dept-tech' && !kit.position);
    const imported = await kits();
    expect(imported.map((kit) => kit.id)).toEqual([empty.id]);
    expect(imported[0]?.items.length).toBeGreaterThan(0);
    // It is the user's kit, not the demo's: clearing leaves it.
    expect((await clearDemo()).status).toBe(200);
    expect((await kits()).map((kit) => kit.id)).toEqual([empty.id]);
  });

  // What the demo writes reads back as the application writes it
  // (2026-12-17): wipe answers from their lists, and a history event's
  // details as a JSON object rather than a string of one.
  it('writes its disposals and its order history as the application does', async () => {
    expect((await generateDemo()).status).toBe(200);
    const database = app.container.resolve(databaseManagerToken).query();
    const disposals = await database
      .selectFrom('disposals')
      .select(['dataWipe', 'wipeMethod'])
      .execute<{ dataWipe: string | null; wipeMethod: string | null }>();
    expect(disposals.length).toBeGreaterThan(0);
    for (const disposal of disposals) {
      if (disposal.dataWipe !== null)
        expect(DATA_WIPE_OPTIONS).toContain(disposal.dataWipe);
      if (disposal.wipeMethod !== null)
        expect(WIPE_METHODS).toContain(disposal.wipeMethod);
    }
    const events = await database
      .selectFrom('historyEvents')
      .select(['payload'])
      .where('subjectType', '=', 'purchaseOrders')
      .where('sourceType', '=', 'demo')
      .execute<{ payload: unknown }>();
    expect(events.length).toBeGreaterThan(0);
    // A JSON column reads back as the object written; a string written
    // into it reads back as that string.
    for (const { payload } of events) {
      expect(payload).toBeTypeOf('object');
      expect(payload).not.toBeNull();
    }
  });

  // A draft made by hand for a demo device (改为报废, 2026-10-23) goes with
  // the demo rather than staying behind with no devices and a stale count.
  it('clears a draft disposal left with none of its devices', async () => {
    expect((await generateDemo()).status).toBe(200);
    const [device] = await data<{ id: string }[]>(
      await get('devices?pageSize=1&filter[status]=inUse'),
    );
    const created = await post('disposals', {
      method: 'scrap',
      reason: 'uneconomicalRepair',
      description: 'Not worth repairing',
      deviceIds: [device!.id],
      recipientName: 'Recycler',
      dataWipe: 'notWiped',
    });
    expect(created.status).toBe(201);
    const draft = await data<{ id: string }>(created);
    expect((await clearDemo()).status).toBe(200);
    expect((await get(`disposals/${draft.id}`)).status).toBe(404);
  });

  it('clears the orders raised for its joiners, and leaves a real joiner’s', async () => {
    expect((await generateDemo()).status).toBe(200);
    // Found by name: it can lie past the first page, where a database's own
    // order of names puts it (2026-10-25: MySQL's sorts unlike SQLite's).
    const people = await data<
      {
        id: string;
        name: string;
        departmentId: string;
        hireDate: string | null;
      }[]
    >(await get(`master/people?q=${encodeURIComponent('Noah Harris')}`));
    const noah = people.find((person) => person.name === 'Noah Harris')!;
    const [vendor] = await data<{ id: string }[]>(
      await get('master/vendors?pageSize=1'),
    );
    // 起草采购单 for the demo joiner, and an order of the user's for
    // somebody real starting the same day in the same department.
    const order = async (name: string) =>
      data<{ id: string }>(
        await post('purchase-orders', {
          reason: 'newHire',
          description: `New hire kit: ${name}, joining ${noah.hireDate!}`,
          departmentId: noah.departmentId,
          neededBy: noah.hireDate,
          vendorId: vendor!.id,
        }),
      );
    const demoJoiner = await order('Noah Harris');
    const realJoiner = await order('Real Person');
    expect((await clearDemo()).status).toBe(200);
    expect((await get(`purchase-orders/${demoJoiner.id}`)).status).toBe(404);
    expect((await get(`purchase-orders/${realJoiner.id}`)).status).toBe(200);
  });

  it('generates the demo chain with its problem records and clears it without a trace', async () => {
    const generated = await generateDemo();
    expect(generated.status).toBe(200);
    const summary = await data<{
      generated: boolean;
      counts: Record<string, number>;
    }>(generated);
    expect(summary.generated).toBe(true);
    expect(summary.counts.devices).toBeGreaterThanOrEqual(12);
    // Every model has its part code, the demo's own too (2026-10-20); a
    // picture only where there is a photo of it (2026-10-21).
    const models = (await (await get('master/models?pageSize=200')).json()) as {
      data: {
        id: string;
        name: string;
        code: string | null;
        imageFileId: string | null;
      }[];
    };
    expect(
      models.data.filter((model) => !model.code).map((model) => model.name),
    ).toEqual(['vSphere VM']);
    expect(
      models.data.filter((model) => model.imageFileId).length,
    ).toBeGreaterThanOrEqual(15);
    // Every model has something on the books, devices or stock (2026-10-21).
    const devicesNow = (await (await get('devices?pageSize=500')).json()) as {
      data: { modelId: string }[];
    };
    const stockNow = (await (await get('stock?pageSize=500')).json()) as {
      data: { modelId: string | null }[];
    };
    const used = new Set([
      ...devicesNow.data.map((row) => row.modelId),
      ...stockNow.data.map((row) => row.modelId),
    ]);
    expect(
      models.data
        .filter((model) => !used.has(model.id))
        .map((model) => model.name),
    ).toEqual([]);
    // A real address book (2026-10-21): nine vendors, and the Macs came
    // through the Apple reseller.
    const vendors = await data<{ id: string; name: string }[]>(
      await get('master/vendors?pageSize=50'),
    );
    expect(vendors.length).toBeGreaterThanOrEqual(9);
    const appleReseller = vendors.find((vendor) =>
      vendor.name.includes('Apple'),
    );
    expect(appleReseller).toBeDefined();
    const macOrders = await data<{ vendorId: string }[]>(
      await get(`purchase-orders?filter[vendorId]=${appleReseller?.id ?? ''}`),
    );
    expect(macOrders.length).toBeGreaterThan(0);
    expect(
      macOrders.every((order) => order.vendorId === appleReseller?.id),
    ).toBe(true);
    // A photo carries the credit its license asks for.
    const credits = (await (
      await get('master/models?pageSize=200')
    ).json()) as { data: { name: string; imageCredit: string | null }[] };
    expect(
      credits.data.find((model) => model.name === 'Galaxy S24')?.imageCredit,
    ).toContain('CC BY-SA 4.0');
    // Every department has a default 入职配置, 技术部 included, which the
    // seeds leave without one.
    const kits = (await (
      await get('master/onboardingKits?pageSize=200')
    ).json()) as {
      data: { departmentId: string; position: string | null }[];
    };
    const withDefault = new Set(
      kits.data.filter((kit) => !kit.position).map((kit) => kit.departmentId),
    );
    const departments = (await (
      await get('master/departments?pageSize=200')
    ).json()) as { data: { id: string }[] };
    expect(departments.data.length).toBeGreaterThan(0);
    for (const department of departments.data)
      expect(withDefault).toContain(department.id);
    // Without a language it follows the deployment's (en-US in tests), and
    // the status says when and how much; this harness creates no sign-ins.
    const status = await data<{
      records: number;
      createdAt: string | null;
      language: string | null;
      accounts: unknown[];
      accountsByLanguage: Record<string, { username: string }[]>;
    }>(await demoStatus());
    expect(status.language).toBe('en-US');
    expect(status.records).toBe(
      Object.values(summary.counts).reduce((sum, n) => sum + n, 0),
    );
    expect(status.createdAt).not.toBeNull();
    expect(status.accounts).toEqual([]);
    expect(
      status.accountsByLanguage['zh-CN']?.map((account) => account.username),
    ).toEqual(['sunqiang', 'wujing', 'zhouyu', 'chenjie']);
    // The English demo's IT people are English names, not the Chinese ones
    // romanised, and so are their sign-ins.
    expect(
      status.accountsByLanguage['en-US']?.map((account) => account.username),
    ).toEqual(['daniel', 'emily', 'ryanm', 'markt']);
    // The users plugin refuses a password under eight characters, which
    // the authentication double here does not check.
    for (const accounts of Object.values(status.accountsByLanguage))
      for (const account of accounts ?? [])
        expect(account.password?.length ?? 0).toBeGreaterThanOrEqual(8);
    const laptops = await data<{ attributes: Record<string, unknown> }[]>(
      await get('devices?q=SH-LT-00&pageSize=5'),
    );
    expect(laptops.length).toBeGreaterThan(0);
    expect(laptops[0]?.attributes.os).toBe('macOS 15.6');
    // A new device starts with its model's extended fields (2026-10-06):
    // the screen size was filled on the model, the upgraded Latitude
    // states its own processor.
    expect(laptops[0]?.attributes.screenSize).toBe('14');
    const upgraded = await data<{ attributes: Record<string, unknown> }[]>(
      await get('devices?q=SH-LT-007&pageSize=1'),
    );
    expect(upgraded[0]?.attributes.memory).toBe('32 GB');
    expect(upgraded[0]?.attributes.cpu).toBe('Intel Core i7-1355U');
    expect((await generateDemo()).status).toBe(422);

    // The demo's Intune (device sync, 2026-10-14) went through the real
    // matching: the laptops and desktops in use are linked by serial, and
    // three of its devices are not on the books — one an employee's own.
    const managed = (await app.container
      .resolve(databaseManagerToken)
      .query()
      .selectFrom('managedDevices')
      .select([
        'externalId',
        'matchState',
        'ownership',
        'lastSyncAt',
        'goneAt',
        'ignoreReason',
      ])
      .execute()) as {
      externalId: string;
      matchState: string;
      ownership: string;
      lastSyncAt: string;
      goneAt: string | null;
      ignoreReason: string | null;
    }[];
    // Whatever the hour it is imported, no sync is dated in the future.
    expect(
      managed.filter((row) => Date.parse(row.lastSyncAt) > Date.now()),
    ).toEqual([]);
    expect(
      managed.filter((row) => row.matchState === 'linked').length,
    ).toBeGreaterThanOrEqual(4);
    expect(
      managed
        .filter((row) => row.matchState !== 'linked')
        .map((row) => row.externalId)
        .sort(),
    ).toEqual([
      'demo-board-swap',
      'demo-build-vm',
      'demo-contractor-laptop',
      'demo-meeting-room',
      'demo-newcomer-laptop',
      'demo-personal-phone',
      'demo-unregistered-laptop',
    ]);
    const record = (externalId: string) =>
      managed.find((row) => row.externalId === externalId);
    expect(record('demo-personal-phone')?.ownership).toBe('personal');
    // A company account that is no person on the register (2026-10-21).
    expect(record('demo-newcomer-laptop')).toMatchObject({
      matchState: 'unlinked',
    });
    // 2026-10-15: every situation of MDM 核对 — a record a person kept off
    // the register with a reason, and one Intune stopped reporting on the
    // second pull. (A serial two devices share went on 2026-10-16: the
    // register no longer takes the same serial twice.)
    expect(record('demo-meeting-room')).toMatchObject({
      matchState: 'ignored',
      ignoreReason: expect.stringMatching(/\S/),
    });
    expect(managed.filter((row) => row.goneAt)).toHaveLength(1);

    const reminders = await app.container
      .resolve(maintenanceServiceToken)
      .reminderCounts();
    const count = (kind: string) =>
      reminders.find((entry) => entry.kind === kind)?.count ?? 0;
    expect(count('warrantyExpiring')).toBeGreaterThanOrEqual(4);
    expect(count('idleDevice')).toBeGreaterThanOrEqual(1);
    expect(count('entitlementOverAllocated')).toBe(1);
    // Subscriptions paying for idle seats, not perpetual ones (2026-10-28).
    expect(count('entitlementIdle')).toBeGreaterThanOrEqual(1);
    // Every status has a device (2026-10-22): a spare phone is retired.
    const statuses = await app.container
      .resolve(databaseManagerToken)
      .query()
      .selectFrom('devices')
      .select('status')
      .execute<{ status: string }>();
    expect(new Set(statuses.map((row) => row.status))).toEqual(
      new Set([
        'inStock',
        'inUse',
        'onLoan',
        'inRepair',
        'retired',
        'pendingDisposal',
        'disposed',
        'lost',
      ]),
    );
    // And every way a repair ends (2026-10-23).
    const results = await app.container
      .resolve(databaseManagerToken)
      .query()
      .selectFrom('repairs')
      .select('result')
      .execute<{ result: string }>();
    expect(new Set(results.map((row) => row.result))).toEqual(
      new Set([
        'inProgress',
        'repaired',
        'unrepairable',
        'replaced',
        'cancelled',
        'scrapped',
      ]),
    );
    // Every rule has something to show (2026-10-22): one below its minimum
    // of each kind kept as a quantity, and a device filed under another
    // department than its holder's.
    expect(count('lowAccessories')).toBe(1);
    expect(count('lowConsumables')).toBe(1);
    expect(count('lowComponents')).toBe(1);
    expect(count('departmentMismatch')).toBeGreaterThanOrEqual(1);
    // The demo's overdue loan is a to-do card and a notification, not a
    // reminder, since 2026-09-28; its leaver became a to-do the same way,
    // scoped to whoever is responsible for what they still hold.
    expect(count('loanOverdue')).toBe(0);
    expect(count('leftPersonHoldings')).toBe(0);
    expect(count('auditOverdue')).toBeGreaterThanOrEqual(4);
    // The Zoom subscription the demo stopped renewing still holds a seat.
    expect(count('entitlementEnded')).toBe(1);
    // The engineer's IntelliJ seat, past its last day to order (2026-10-22).
    expect(count('onboardingOrderOverdue')).toBe(1);
    // Step 2 (2026-10-15): the demo shows every kind of difference — one
    // silent, one under another user, one on the shelf yet online — and the
    // other two tabs: the laptops and the VM not on the register (the
    // personal phone is ignored), and the laptops in use on no platform.
    // The devices on the books before ITAM came in on completed orders of
    // their own (2026-10-16): nearly every device names one, and each such
    // order lists its devices through its receipts.
    const db = app.container.resolve(databaseManagerToken).query();
    const withOrder = await db
      .selectFrom('devices')
      .select(['id', 'purchaseOrderId'])
      .execute<{ id: string; purchaseOrderId: string | null }>();
    const ordered = withOrder.filter((row) => row.purchaseOrderId);
    expect(ordered.length / withOrder.length).toBeGreaterThan(0.8);
    const receipts = await db
      .selectFrom('purchaseReceipts')
      .select('generatedId')
      .where('generatedType', '=', 'device')
      .execute<{ generatedId: string }>();
    expect(new Set(receipts.map((row) => row.generatedId))).toEqual(
      new Set(ordered.map((row) => row.id)),
    );
    const review = app.container.resolve(deviceReviewServiceToken);
    const checks = await review.checks();
    expect(new Set(checks.map((check) => check.kind))).toEqual(
      new Set(['stale', 'userMismatch', 'statusMismatch']),
    );
    // The disposed laptop still online is the critical one.
    expect(checks.some((check) => check.critical)).toBe(true);
    // The computers on the shelf or at the repairer are on Intune too, with
    // a sync weeks back (2026-10-16): linked, yet no 状态不符 — only the
    // shelved ones syncing daily (one under a person, to 分配给), the one
    // found after it was lost (恢复为库存中) and the disposed one are
    // (2026-10-22).
    const resting = await app.container
      .resolve(databaseManagerToken)
      .query()
      .selectFrom('managedDevices')
      .innerJoin('devices', 'devices.id', 'managedDevices.deviceId')
      .select(['devices.id as id'])
      .where('managedDevices.matchState', '=', 'linked')
      .where('devices.status', 'in', ['inStock', 'inRepair'])
      .execute<{ id: string }>();
    expect(resting.length).toBeGreaterThan(2);
    const mismatched = checks.filter(
      (check) => check.kind === 'statusMismatch',
    );
    expect(mismatched).toHaveLength(4);
    expect(
      mismatched.some((check) => check.status === 'inStock' && check.personId),
    ).toBe(true);
    // Found in a person's hands: restored, then handed to them.
    expect(
      mismatched.some((check) => check.status === 'lost' && check.personId),
    ).toBe(true);
    // The new laptop, the newcomer's, the contractor's, the VM and the
    // desktop with a new board.
    const unregistered = await review.unregistered();
    expect(unregistered).toHaveLength(5);
    // The desktop with a new board names its register device (2026-10-22).
    expect(
      unregistered.find((row) => row.serialNo === 'MJ0K90Q4B7')
        ?.sameNameDevices,
    ).toEqual([
      expect.objectContaining({ name: 'SH-DT-202', serialNo: 'MJ0K90Q4A1' }),
    ]);
    expect((await review.unmanaged()).length).toBeGreaterThanOrEqual(1);
    // A test phone marked 不需要纳管, with its reason (2026-10-15).
    expect(await review.exempted()).toHaveLength(1);
    // Step 3: the demo's Jamf reports the Macs and phones in use, each
    // linked to the register device of its serial.
    const jamf = (await app.container
      .resolve(databaseManagerToken)
      .query()
      .selectFrom('managedDevices')
      .select(['externalId', 'matchState'])
      .where('source', '=', 'jamf')
      .execute()) as { externalId: string; matchState: string }[];
    expect(jamf.some((row) => row.externalId.startsWith('computer:'))).toBe(
      true,
    );
    expect(jamf.some((row) => row.externalId.startsWith('mobile:'))).toBe(true);
    expect(jamf.every((row) => row.matchState === 'linked')).toBe(true);

    // The people list's holding counts agree with each person's stats.
    const people = await data<
      { id: string; name: string; employeeNo: string }[]
    >(await get('master/people?pageSize=50'));
    const holdingCounts = await data<Record<string, Record<string, number>>>(
      await get('master/people/counts'),
    );
    const liNa = people.find(
      (person) =>
        person.name === 'Olivia Bennett' && person.employeeNo === 'EMP-101',
    );
    expect(liNa).toBeDefined();
    const stats = await data<{ counts: Record<string, number> }>(
      await get(`master/people/${liNa!.id}/stats`),
    );
    // Her kit's laptop and monitor; its dock, keyboard and mouse; IntelliJ,
    // Microsoft 365 and Zoom, and the Figma seat she has besides
    // (2026-10-16: equipped to the R&D kit).
    expect(stats.counts.devices).toBe(2);
    expect(stats.counts.accessories).toBe(3);
    expect(stats.counts.entitlements).toBe(4);
    expect(stats.counts.holdings).toBe(9);
    expect(holdingCounts.devices?.[liNa!.id]).toBe(2);
    expect(holdingCounts.accessories?.[liNa!.id]).toBe(3);
    expect(holdingCounts.entitlements?.[liNa!.id]).toBe(4);

    // A company rather than a team of twelve (2026-10-16), and everybody
    // there holds what their 入职配置 asks: 入职准备 lists only the two
    // joining next week.
    expect(people.length).toBeGreaterThanOrEqual(35);
    const pendingOnboarding = (
      await data<
        {
          key: string;
          count: number;
          records: {
            title: string;
            shortfall?: number;
            orderOverdue?: boolean;
          }[];
        }[]
      >(await get('workbench/my-work'))
    ).find((item) => item.key === 'pendingOnboarding');
    expect(pendingOnboarding?.count).toBe(2);
    expect(pendingOnboarding?.records.map((record) => record.title)).toEqual([
      'Noah Harris',
      'Grace Lee',
    ]);
    // The card says what is short, and that its last order day has passed.
    expect(pendingOnboarding?.records[0]).toMatchObject({
      shortfall: 1,
      orderOverdue: true,
    });
    // The joiners show each way a joiner is equipped (2026-10-22): from
    // stock, from an order on its way (the designer's Adobe seat) and short
    // (the engineer's IntelliJ seat, no seat spare and none on order, and
    // the designer's test iPhone).
    const planOf = async (name: string) => {
      const person = people.find((row) => row.name === name)!;
      return data<{
        lines: {
          target: { name: string };
          shortfall: number;
          onOrder: number;
        }[];
      }>(await get(`master/people/${person.id}/onboarding`));
    };
    const short = (plan: Awaited<ReturnType<typeof planOf>>) =>
      plan.lines
        .filter((line) => line.shortfall > 0)
        .map((line) => line.target.name);
    expect(short(await planOf('Noah Harris'))).toEqual([
      'IntelliJ IDEA Ultimate',
    ]);
    const grace = await planOf('Grace Lee');
    // The interaction designer's test phone (2026-10-22): none in stock.
    expect(short(grace)).toEqual(['iPhone 15']);
    expect(grace.lines.some((line) => line.onOrder > 0)).toBe(true);

    // One placed order carries every kind of line, so receiving it shows
    // every way goods arrive: the placed order with the most kinds of line.
    const placed = await data<{ id: string; orderNo: string }[]>(
      await get('purchase-orders?filter[status]=ordered&pageSize=50'),
    );
    const kindsOf = async (orderId: string) =>
      (
        await data<{ itemType: string }[]>(
          await get(`purchase-orders/${orderId}/lines`),
        )
      ).map((line) => line.itemType);
    let mixedLines: { itemType: string }[] = [];
    for (const order of placed) {
      const kinds = await kindsOf(order.id);
      if (kinds.length > mixedLines.length)
        mixedLines = kinds.map((itemType) => ({ itemType }));
    }
    expect(mixedLines.map((line) => line.itemType).sort()).toEqual([
      'accessory',
      'component',
      'consumable',
      'device',
      'perpetual',
      'subscription',
    ]);

    // More than devices (2026-10-16): nine accessories, five consumables and
    // five components, three perpetual licences and seven subscriptions.
    // Every place without places under it holds something (2026-10-21):
    // devices, people or stock, a meeting room and a Tokyo office among them.
    const locationRows = await db
      .selectFrom('locations')
      .select(['id', 'name', 'parentId'])
      .execute<{ id: string; name: string; parentId: string | null }>();
    expect(locationRows.length).toBeGreaterThanOrEqual(8);
    const parents = new Set(locationRows.map((row) => row.parentId));
    const holding = new Set<string>();
    for (const table of ['devices', 'people'] as const)
      for (const row of await db
        .selectFrom(table)
        .select(['locationId'])
        .execute<{ locationId: string | null }>())
        if (row.locationId) holding.add(row.locationId);
    for (const row of await db
      .selectFrom('stockItems')
      .select(['locationId'])
      .execute<{ locationId: string | null }>())
      if (row.locationId) holding.add(row.locationId);
    expect(
      locationRows
        .filter((row) => !parents.has(row.id) && !holding.has(row.id))
        .map((row) => row.name),
    ).toEqual([]);
    // Every demo vendor has dealt with the company (2026-10-21): an order,
    // a repair or a disposal, none an empty entry in the address book.
    const vendorRows = await db
      .selectFrom('vendors')
      .select(['id', 'name'])
      .execute<{ id: string; name: string }>();
    const dealtWith = new Set<string>();
    for (const [table, column] of [
      ['purchaseOrders', 'vendorId'],
      ['repairs', 'vendorId'],
      ['disposals', 'recipientVendorId'],
    ] as const)
      for (const row of await db
        .selectFrom(table)
        .select([column])
        .execute<Record<string, string | null>>())
        if (row[column]) dealtWith.add(String(row[column]));
    expect(
      vendorRows
        .filter((vendor) => !dealtWith.has(vendor.id))
        .map((vendor) => vendor.name),
    ).toEqual([]);
    const kindsOfStock = await db
      .selectFrom('stockItems')
      .select(['id', 'kind', 'name', 'totalQuantity', 'usedQuantity'])
      .execute<{
        id: string;
        kind: string;
        name: string;
        totalQuantity: number;
        usedQuantity: number;
      }>();
    const countBy = (values: string[]) =>
      values.reduce<Record<string, number>>(
        (counts, value) => ({ ...counts, [value]: (counts[value] ?? 0) + 1 }),
        {},
      );
    // With the catalogue's three accessories and a component (2026-10-21).
    expect(countBy(kindsOfStock.map((row) => row.kind))).toEqual({
      accessory: 9,
      consumable: 5,
      component: 5,
    });
    const licences = await db
      .selectFrom('entitlements')
      .select(['id', 'kind', 'name'])
      .execute<{ id: string; kind: string; name: string }>();
    expect(countBy(licences.map((row) => row.kind))).toEqual({
      perpetual: 3,
      subscription: 7,
    });
    // Every stock item has a story of several movements, and read in date
    // order they never take more out than was there and add up to what the
    // item holds: the dates moved, the order did not.
    const movements = await db
      .selectFrom('stockMovements')
      .select(['stockItemId', 'type', 'quantity', 'createdAt'])
      .orderBy('createdAt', 'asc')
      .execute<{
        stockItemId: string;
        type: string;
        quantity: number;
        createdAt: string;
      }>();
    const SIGN: Record<string, number> = {
      in: 1,
      adjust: 1,
      return: 1,
      uninstall: 1,
      issue: -1,
      consume: -1,
      install: -1,
    };
    const unlikely: string[] = [];
    for (const item of kindsOfStock) {
      const own = movements.filter((row) => row.stockItemId === item.id);
      if (own.length < 3)
        unlikely.push(`${item.name}: ${own.length} movements`);
      let onHand = 0;
      for (const row of own) {
        onHand += (SIGN[row.type] ?? 0) * Number(row.quantity);
        if (onHand < 0)
          unlikely.push(`${item.name}: negative at ${row.createdAt}`);
      }
      if (onHand !== Number(item.totalQuantity) - Number(item.usedQuantity))
        unlikely.push(`${item.name}: ends at ${onHand}`);
      // Stocked a year or more ago, used since.
      if (new Set(own.map((row) => row.createdAt.slice(0, 10))).size < 3)
        unlikely.push(`${item.name}: all on one or two days`);
    }
    expect(unlikely).toEqual([]);
    // Nobody holds two accessories of a kind (2026-10-22): 张伟 held two
    // docks, two keyboards and two mice.
    const held = await db
      .selectFrom('stockHoldings')
      .innerJoin('stockItems', 'stockItems.id', 'stockHoldings.stockItemId')
      .select(['stockHoldings.holderId', 'stockItems.categoryId'])
      .where('stockHoldings.holderType', '=', 'person')
      .where('stockHoldings.quantity', '>', 0)
      .where('stockItems.kind', '=', 'accessory')
      .execute<{ holderId: string; categoryId: string }>();
    const pairs = held.map((row) => `${row.holderId}:${row.categoryId}`);
    expect(pairs.length).toBe(new Set(pairs).size);
    // The history runs over years, not one afternoon: a laptop of the 2023
    // batch was entered three years back, and nothing is dated ahead.
    const history = await db
      .selectFrom('historyEvents')
      .select(['subjectId', 'type', 'createdAt'])
      .execute<{ subjectId: string; type: string; createdAt: string }>();
    expect(
      history.filter((row) => Date.parse(row.createdAt) > Date.now()),
    ).toEqual([]);
    expect(
      new Set(history.map((row) => row.createdAt.slice(0, 10))).size,
    ).toBeGreaterThan(60);
    const oldLaptop = await data<{ id: string }[]>(
      await get('devices?q=SH-LT-003&pageSize=1'),
    );
    const laptopHistory = history
      .filter((row) => row.subjectId === oldLaptop[0]?.id)
      .map((row) => row.createdAt)
      .sort();
    expect(Date.parse(laptopHistory[0]!)).toBeLessThan(
      Date.now() - 1000 * 86_400_000,
    );
    expect(
      new Set(laptopHistory.map((at) => at.slice(0, 7))).size,
    ).toBeGreaterThanOrEqual(5);
    // It changed hands: returned by one person, assigned to another.
    expect(
      history.filter(
        (row) => row.subjectId === oldLaptop[0]?.id && row.type === 'assign',
      ),
    ).toHaveLength(2);
    // Seats were taken back and given to somebody else on a later day.
    const seats = await db
      .selectFrom('entitlementSeats')
      .select(['entitlementId', 'assignedAt', 'releasedAt'])
      .execute<{
        entitlementId: string;
        assignedAt: string;
        releasedAt: string | null;
      }>();
    // Both timestamps on a returned seat must move with the demo clock.
    expect(
      seats.some(
        (seat) =>
          seat.releasedAt &&
          Date.parse(seat.assignedAt) < Date.parse(seat.releasedAt) &&
          Date.parse(seat.releasedAt) < Date.now() - 86_400_000,
      ),
    ).toBe(true);
    const reassigned = licences.filter((licence) => {
      const own = seats.filter((seat) => seat.entitlementId === licence.id);
      return own.some(
        (released) =>
          released.releasedAt &&
          own.some(
            (next) =>
              !next.releasedAt && next.assignedAt > released.releasedAt!,
          ),
      );
    });
    expect(reassigned.length).toBeGreaterThanOrEqual(2);

    // An agent's suggestion on one of its requests goes with it too.
    const database = app.container.resolve(databaseManagerToken);
    const order = await database
      .query()
      .selectFrom('purchaseOrders')
      .select('id')
      .executeTakeFirstOrThrow<{ id: string }>();
    await database
      .query()
      .insertInto('itamAgentRuns')
      .values({
        id: 'demo-run',
        agent: 'approvalReview',
        trigger: 'event',
        subjectType: 'purchaseOrders',
        subjectId: order.id,
        status: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
    // A device someone registered from one of its platform records goes
    // with it too (2026-10-21): left behind, the next import's record
    // linked to it and 只在 MDM never showed it again.
    const place = await database
      .query()
      .selectFrom('locations')
      .select('id')
      .executeTakeFirstOrThrow<{ id: string }>();
    expect(
      (
        await post('devices', {
          modelId: 'model-thinkpad-t14-gen5',
          locationId: place.id,
          serialNo: 'PF5DEMO01',
        })
      ).status,
    ).toBe(201);
    // What it wrote on records it did not make, toner issued to a seeded
    // floor (2026-10-21), goes with it rather than staying on that record
    // under an account the next import replaces.
    const onSeeded = () =>
      database
        .query()
        .selectFrom('historyEvents')
        .select('id')
        .where('subjectType', '=', 'locations')
        .where('sourceType', '=', 'demo')
        .execute();
    expect((await onSeeded()).length).toBeGreaterThan(0);
    // So do the changes its kits told on the seeded departments
    // (2026-10-28).
    const kitEvents = () =>
      database
        .query()
        .selectFrom('historyEvents')
        .select('id')
        .where('type', '=', 'onboardingKitChanged')
        .execute();
    expect((await kitEvents()).length).toBeGreaterThan(0);
    const cleared = await data<{ generated: boolean }>(await clearDemo());
    expect(await onSeeded()).toEqual([]);
    expect(await kitEvents()).toEqual([]);
    expect(
      await database
        .query()
        .selectFrom('devices')
        .select('id')
        .where('serialNo', '=', 'PF5DEMO01')
        .execute(),
    ).toHaveLength(0);
    // Its stock, movements, seats and the master data it added went with it.
    for (const table of [
      'stockItems',
      'stockMovements',
      'stockHoldings',
      'entitlementSeats',
      'itamAgentRuns',
      // The lifecycle log of its disposals (2026-10-18).
      'lifecycleTransitions',
      'lifecycleEffectRuns',
    ])
      expect(
        (
          await app.container
            .resolve(databaseManagerToken)
            .query()
            .selectFrom(table)
            .select(['id'])
            .execute()
        ).map(() => table),
      ).toEqual([]);
    for (const [table, name] of [
      ['categories', 'Webcam'],
      ['manufacturers', 'Duracell'],
    ] as const)
      expect(
        await app.container
          .resolve(databaseManagerToken)
          .query()
          .selectFrom(table)
          .select(['id'])
          .where('name', '=', name)
          .execute(),
      ).toEqual([]);
    expect(cleared.generated).toBe(false);
    for (const table of ['managedDevices', 'deviceSyncRuns'])
      expect(
        await app.container
          .resolve(databaseManagerToken)
          .query()
          .selectFrom(table)
          .select(['id'])
          .execute(),
      ).toEqual([]);
    for (const collection of ['devices', 'entitlements'])
      expect(
        ((await (await get(collection)).json()) as { total: number }).total,
      ).toBe(0);
    // The seeded first employee stays; only the demo people went.
    expect(
      ((await (await get('master/people')).json()) as { total: number }).total,
    ).toBe(1);
    // The default kit the demo added for 技术部 went with it; the seeded
    // ones stay.
    const kitsAfter = (await (
      await get('master/onboardingKits?pageSize=200')
    ).json()) as { data: { departmentId: string; position: string | null }[] };
    expect(
      kitsAfter.data.some(
        (kit) => kit.departmentId === 'dept-tech' && !kit.position,
      ),
    ).toBe(false);
    expect(
      kitsAfter.data.some(
        (kit) => kit.departmentId === 'dept-rd' && !kit.position,
      ),
    ).toBe(true);
    // Seeded models survive: the demo only borrowed them.
    expect(
      ((await (await get('master/models')).json()) as { total: number }).total,
    ).toBe(20);
    // Its numbers went with it: importing again numbers from the start, so
    // the demo reads the same every time.
    const numbering = app.container.resolve(numberingServiceToken);
    expect(await numbering.next('purchaseOrder')).toBe('PO-000001');
    expect(await numbering.next('device')).toBe('DE-000001');
  });

  // The account importing the demo — the system administrator, who holds no
  // ITAM grant — is an asset manager while the demo is there, and is not
  // once it is cleared; the demo takes back only what it gave.
  it(
    'makes the importer an asset manager while the demo is there',
    async () => {
      const grants: string[] = [];
      const revoked: string[] = [];
      let created = 0;
      let held = false;
      const written: { actor: string; mentions: readonly string[] }[] = [];
      const resolve = app.container.resolve.bind(app.container);
      const demo = createDemoService({
        database: resolve(databaseManagerToken),
        masterData: resolve(masterDataServiceToken),
        devices: resolve(deviceServiceToken),
        stock: resolve(stockServiceToken),
        entitlements: resolve(entitlementServiceToken),
        procurement: resolve(procurementServiceToken),
        repairs: resolve(repairServiceToken),
        audits: resolve(auditServiceToken),
        disposals: resolve(disposalServiceToken),
        approvalEngine: resolve(approvalEnginePortToken),
        numbering: resolve(numberingServiceToken),
        deviceSync: resolve(deviceSyncServiceToken),
        // The comment service needs the users table, which this harness has
        // not; a recorder stands in for it.
        comments: {
          add: async (actor: string, input: CommentInput) => {
            written.push({ actor, mentions: input.mentions ?? [] });
            return { id: `comment-${String(written.length)}` } as never;
          },
          edit: async () => ({}) as never,
          remove: async () => undefined,
          subjectOf: async () => ({ subjectType: '', subjectId: '' }),
        },
        accounts: {
          create: async () => `staff-${String((created += 1))}`,
          remove: async () => undefined,
          describe: async () => ({ name: 'Staff', email: 'staff@example.com' }),
          grant: async (userId, permissionSet) => {
            grants.push(`${userId}:${permissionSet}`);
            return held ? null : 'assignment-1';
          },
          revoke: async (id) => {
            revoked.push(id);
          },
        },
      });
      await demo.generate('admin', 'en-US');
      expect(grants).toEqual(['admin:itam-asset-manager']);
      // And answers for a share of the to-dos, so 我负责的 is not empty.
      const owned = async (table: string) =>
        (
          await resolve(databaseManagerToken)
            .query()
            .selectFrom(table)
            .select('id')
            .where('ownerId', '=', 'admin')
            .execute()
        ).length;
      expect(await owned('purchaseOrders')).toBe(4);
      // One in progress and four ended (2026-10-23), so 我的 on the repairs
      // list has some of each.
      expect(await owned('repairs')).toBe(5);
      expect(await owned('disposals')).toBe(2);
      // 信息不一致's devices answer to several people, not all to 吴静
      // (2026-10-17).
      const checks = await resolve(deviceReviewServiceToken).checks();
      expect(checks.length).toBeGreaterThanOrEqual(4);
      expect(
        new Set(checks.map((check) => check.ownerId)).size,
      ).toBeGreaterThanOrEqual(3);
      // Two of them the importer's own.
      expect(checks.filter((check) => check.ownerId === 'admin')).toHaveLength(
        2,
      );
      // Under 待办 → 我的, every column has something (2026-10-22): a leaver
      // holding the importer's laptop, a joiner they equip, a loan overdue.
      const everything = async (collection: string, action: string) =>
        ({
          type: 'database',
          collection,
          action,
          scope: true,
          fields: [],
          fieldAccess: { input: '*', output: '*' },
        }) as never;
      const mine = await resolve(workbenchServiceToken).myWork(
        'admin',
        everything,
        { scope: 'mine' },
      );
      expect(mine.map((item) => item.key)).toEqual(
        expect.arrayContaining([
          'leaverRecovery',
          'pendingOnboarding',
          'loansDueToday',
        ]),
      );
      expect(
        mine.filter((item) => !item.count).map((item) => item.key),
      ).toEqual([]);
      // And its records carry comment threads, three of which mention it.
      expect(written.length).toBeGreaterThanOrEqual(8);
      expect(written.filter((entry) => entry.actor === 'admin')).toHaveLength(
        1,
      );
      expect(
        written.filter((entry) => entry.mentions.includes('admin')),
      ).toHaveLength(3);
      await demo.clear('admin');
      expect(revoked).toEqual(['assignment-1']);

      // An importer who held the set already keeps it.
      held = true;
      await demo.generate('admin', 'en-US');
      await demo.clear('admin');
      expect(revoked).toEqual(['assignment-1']);
      // Two whole imports and two clearings.
    },
    timeLimit(120_000),
  );
});
