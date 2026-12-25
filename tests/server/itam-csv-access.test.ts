// @vitest-environment node
import { randomBytes, randomUUID } from 'node:crypto';
import { expect, vi } from 'vitest';
import { deviceServiceToken } from '../../server/providers/itam/devices.js';
import { createAppTest, type TestApp } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
  type TestSession,
} from '@nocobase/app-plugin-authentication/testing';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { createStandaloneServer } from '../../server/standalone.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    secrets: { keys: [{ version: 1, key: randomBytes(32).toString('hex') }] },
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: randomUUID() },
  },
});

const post = (session: TestSession, path: string, body: unknown) =>
  session.fetch(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    body: JSON.stringify(body),
  });

const grant = (
  name: string,
  action = 'read',
  fields: string[] | '*' = '*',
  scope = 'allRecords',
) => ({
  resource: { type: 'database.collection', id: 'main.' + name },
  actions: [
    {
      action,
      policy: { type: 'database' as const, fields, recordAccess: [scope] },
    },
  ],
});
const exportGrant = (scope = 'allRecords') => ({
  resource: { type: 'resource', id: 'itam.devices' },
  actions: [
    {
      action: 'export',
      policy: { type: 'composite' as const, scopes: { devices: scope } },
    },
  ],
});
async function account(
  app: TestApp,
  admin: TestSession,
  grants:
    string | (ReturnType<typeof grant> | ReturnType<typeof exportGrant>)[],
) {
  const key = typeof grants === 'string' ? grants : 'csv-' + randomUUID();
  if (typeof grants !== 'string') {
    const grouped = new Map<
      string,
      ReturnType<typeof grant> | ReturnType<typeof exportGrant>
    >();
    for (const entry of grants) {
      const prior = grouped.get(entry.resource.id);
      if (prior)
        grouped.set(entry.resource.id, {
          ...entry,
          actions: [...prior.actions, ...entry.actions],
        } as typeof entry);
      else grouped.set(entry.resource.id, entry);
    }
    await app.application.container
      .resolve(authorizationToken)
      .permissionSets.create({ key, grants: [...grouped.values()] });
  }
  const email = randomUUID() + '@example.test';
  const password = randomUUID();
  const created = await post(admin, '/users', {
    name: key,
    email,
    password,
    roleScopes: { app: [key] },
  });
  expect(created.status).toBe(201);
  return signIn(app, { email, password });
}
async function data(response: Response) {
  const body = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(body));
  expect(response.status).toBe(200);
  return body.data;
}
const modelId = 'model-macbook-air-13-m3';
const locationId = 'loc-hq';
const references = [grant('models'), grant('locations')];
const deviceCsv = (no: string, notes: string) =>
  `deviceNo,modelId,locationId,serialNo,notes\n${no},${modelId},${locationId},SN-${no},${notes}`;
const orderCsv = `reason,itemType,modelId,quantity,unitPrice\nproject,device,${modelId},1,500`;
const run = async (
  session: TestSession,
  csv: string,
  step = 'commit',
  collection = 'devices',
) =>
  data(
    await post(session, '/importExport/imports/' + collection + '/' + step, {
      csv,
    }),
  );
const download = '/importExport/exports/devices?columns=deviceNo,notes';
test('CSV validation logs unexpected failures without returning SQL', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const failure = new Error('private SQL details');
  const service = testApp.application.container.resolve(deviceServiceToken);
  const write = vi
    .spyOn(service, 'createWithin')
    .mockRejectedValueOnce(failure);
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const report = await run(admin, deviceCsv('E101', 'test'), 'validate');
    expect(report.rows[0].problems).toMatchObject([{ code: 'writeFailed' }]);
    expect(JSON.stringify(report)).not.toContain(failure.message);
    expect(log).toHaveBeenCalledWith(expect.any(String), failure);
  } finally {
    write.mockRestore();
    log.mockRestore();
  }
});

test('CSV authorizes each write and only matches readable rows and fields', async ({
  testApp,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  for (const [path, method] of [
    [download, 'GET'],
    ['/importExport/imports/devices/commit', 'POST'],
    ['/itam/devices/batch', 'POST'],
  ] as const) {
    const response = await testApp.fetch(
      new Request(
        `http://localhost${testApp.application.publicBasePath}/api${path}`,
        { method, headers: { origin: 'http://localhost' } },
      ),
    );
    expect(response.status).toBe(401);
  }
  const initial = await run(admin, deviceCsv('A100', 'original'));
  expect(initial).toMatchObject({ creates: 1, errors: 0 });
  const id = initial.rows[0].id;
  const csv = deviceCsv('A100', 'changed');
  const create = await account(testApp, admin, [
    ...references,
    grant('devices', 'create'),
  ]);
  expect(await run(create, deviceCsv('A101', 'new'))).toMatchObject({
    creates: 1,
    errors: 0,
  });
  const masked = await account(testApp, admin, [
    ...references,
    grant('devices', 'read', ['id', 'name']),
    grant('devices', 'update'),
  ]);
  const createRead = await account(testApp, admin, [
    ...references,
    grant('devices', 'create'),
    grant('devices'),
  ]);
  const hidden = await account(testApp, admin, [
    ...references,
    grant('devices', 'update'),
    grant('devices', 'read', '*', 'recordsICreated'),
  ]);
  const limited = await account(testApp, admin, [
    ...references,
    grant('devices'),
    grant('devices', 'update', '*', 'recordsICreated'),
    grant('devices', 'create'),
  ]);
  expect(await run(limited, deviceCsv('A104', 'new'))).toMatchObject({
    creates: 1,
  });
  expect(await run(limited, deviceCsv('A104', 'mine'))).toMatchObject({
    updates: 1,
  });
  const restricted = await account(testApp, admin, [
    ...references,
    grant('devices'),
    grant('devices', 'update', ['serialNo', 'locationId']),
  ]);
  for (const step of ['validate', 'commit']) {
    for (const user of [create, hidden, masked]) {
      const report = await run(user, csv, step);
      expect(JSON.stringify(report)).not.toContain(id);
      expect(report).toMatchObject({ errors: 1, updates: 0 });
    }
    for (const user of [createRead, limited, restricted])
      expect(await run(user, csv, step)).toMatchObject({
        errors: 1,
        updates: 0,
      });
  }
  const read = () =>
    connection.query
      .selectFrom('devices')
      .select('notes')
      .where('id', '=', id)
      .executeTakeFirst();
  expect(await read()).toEqual({ notes: 'original' });
  const update = await account(testApp, admin, [
    ...references,
    grant('devices'),
    grant('devices', 'update'),
  ]);
  expect(await run(update, deviceCsv('A102', 'blocked'))).toMatchObject({
    errors: 1,
  });
  expect(await run(update, csv)).toMatchObject({ updates: 1, errors: 0 });
  expect(await read()).toEqual({ notes: 'changed' });
});
test('batch serials, grouped prices and reference matches respect field access', async ({
  testApp,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const limited = await account(testApp, admin, [
    ...references,
    grant('purchaseOrders', 'create'),
    grant('purchaseOrderLines', 'read', [
      'id',
      'modelId',
      'itemType',
      'quantity',
    ]),
    grant('devices', 'create', ['modelId', 'locationId']),
  ]);
  const noLines = await account(testApp, admin, [
    grant('purchaseOrders', 'create'),
    grant('models'),
  ]);
  expect(
    (
      await post(noLines, '/importExport/imports/purchaseOrders/commit', {
        csv: orderCsv,
      })
    ).status,
  ).toBe(403);
  const batch = { modelId, locationId, quantity: 1, serialNos: ['blocked'] };
  expect((await post(limited, '/itam/devices/batch', batch)).status).toBe(403);
  expect(
    (
      await post(limited, '/itam/devices', {
        modelId,
        locationId,
        serialNo: 'blocked',
      })
    ).status,
  ).toBe(403);
  for (const step of ['validate', 'commit'])
    expect(await run(limited, orderCsv, step, 'purchaseOrders')).toMatchObject({
      errors: 1,
      creates: 0,
    });
  expect(
    await connection.query.selectFrom('purchaseOrders').select('id').execute(),
  ).toEqual([]);
  for (const models of [
    [],
    [grant('models', 'read', ['id'])],
    [grant('models', 'read', '*', 'recordsICreated')],
  ]) {
    const user = await account(testApp, admin, [
      ...models,
      grant('models', 'create'),
      grant('locations'),
      grant('categories'),
      grant('purchaseOrders', 'create'),
      grant('devices', 'create'),
    ]);
    const name = 'MacBook Air 13 M3';
    const report = await run(
      user,
      deviceCsv('A103', 'new').replace(modelId, name),
      'validate',
    );
    expect(JSON.stringify(report)).not.toContain(modelId);
    expect(report).toMatchObject({
      errors: 1,
      rows: [{ problems: [{ code: 'noMatch' }] }],
    });
    const order = await data(
      await post(user, '/itam/purchase-orders/capture/match', {
        lines: [{ description: name, partCode: 'MRXV3CH/A' }],
      }),
    );
    expect(order.lines).toEqual([]);
    const master = await data(
      await post(user, '/itam/master/models/capture/match', {
        name,
        code: 'MRXV3CH/A',
      }),
    );
    expect(master).toMatchObject({ duplicates: [], similar: [] });
  }
});
test('export requires its own grant and preserves both scopes and readable fields', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  expect(await run(admin, deviceCsv('A200', 'private'))).toMatchObject({
    creates: 1,
  });
  const reader = await account(testApp, admin, [
    grant('devices'),
    grant('manufacturers'),
  ]);
  expect((await reader.fetch(download)).status).toBe(403);
  expect(
    await data(
      await reader.fetch(
        '/itam/settings/permissions?collection=devices&actions=export',
      ),
    ),
  ).toEqual({ export: false });
  expect(
    (await reader.fetch('/importExport/exports/manufacturers')).status,
  ).toBe(200);
  expect(
    await data(
      await reader.fetch(
        '/itam/settings/permissions?collection=manufacturers&actions=export',
      ),
    ),
  ).toEqual({ export: true });
  for (const [read, operation] of [
    ['recordsICreated', 'allRecords'],
    ['allRecords', 'recordsICreated'],
  ]) {
    const scoped = await account(testApp, admin, [
      grant('devices', 'read', '*', read),
      exportGrant(operation),
    ]);
    expect((await data(await scoped.fetch(download))).rows).toEqual([]);
  }
  const exporter = await account(testApp, admin, [
    grant('devices', 'read', ['deviceNo']),
    exportGrant(),
  ]);
  expect(await data(await exporter.fetch(download))).toMatchObject({
    columns: ['deviceNo'],
    rows: expect.arrayContaining([{ deviceNo: 'A200' }]),
  });
});
test('both shipped roles can import, update, batch create and export', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  for (const key of ['itam-asset-manager', 'itam-it-support']) {
    const user = await account(testApp, admin, key);
    const bySerial = (notes: string) =>
      `modelId,locationId,serialNo,notes\n${modelId},${locationId},SN-${key},${notes}`;
    const created = await run(user, bySerial('before'));
    expect(created).toMatchObject({
      creates: 1,
      errors: 0,
    });
    expect(await run(user, bySerial('after-' + key))).toMatchObject({
      updates: 1,
      errors: 0,
    });
    expect(await run(user, orderCsv, 'commit', 'purchaseOrders')).toMatchObject(
      { creates: 1, errors: 0 },
    );
    expect(
      (
        await post(user, '/itam/devices/batch', {
          modelId,
          locationId,
          quantity: 1,
          serialNos: ['batch-' + key],
        })
      ).status,
    ).toBe(201);
    expect((await data(await user.fetch(download))).rows).toContainEqual({
      deviceNo: expect.any(String),
      notes: 'after-' + key,
    });
  }
});

test('imports a product key without echoing it in any CSV response', async ({
  testApp,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const key = randomUUID();
  const csv = `name,softwareProductId,kind,licensingModel,seatCount,productKey\nImported,sp-figma,perpetual,perUser,2,${key}`;
  for (const step of ['preview', 'validate', 'commit']) {
    const report = await run(admin, csv, step, 'entitlements');
    expect(JSON.stringify(report)).not.toContain(key);
    if (step !== 'preview')
      expect(report).toMatchObject({ creates: 1, errors: 0 });
  }
  const row = await connection.query
    .selectFrom('entitlements')
    .select(['id', 'productKey'])
    .where('name', '=', 'Imported')
    .executeTakeFirstOrThrow<{ id: string; productKey: string }>();
  expect(row.productKey).not.toContain(key);
  expect(
    await data(
      await post(admin, '/itam/entitlements/' + row.id + '/reveal-key', {}),
    ),
  ).toEqual({ productKey: key });
});
