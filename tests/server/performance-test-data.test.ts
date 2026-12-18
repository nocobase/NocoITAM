import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { databaseManagerToken } from '@nocobase/db';
import TestDataProvider from '../../server/test-data/provider.js';
import type { seedPerformanceData } from '../../server/test-data/perf/seed.js';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { checkRule } from '@nocobase/app-plugin-authz-default-access/server/route-kit';
import { expect, it, vi } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createStandaloneServer } from '../../server/standalone.js';

const origin = 'http://127.0.0.1:13998';
const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  server: { env: { APP_TEST_DATA: 'perf' } },
  config: {
    ...(!process.env.NOCOBASE_TEST_DB_DIALECT ||
    process.env.NOCOBASE_TEST_DB_DIALECT === 'sqlite'
      ? { database: { connections: { main: { filename: ':memory:' } } } }
      : {}),
    app: { publicOrigin: origin },
    auth: {
      secret: 'test-auth-secret-at-least-32-characters',
      trustedOrigins: [origin, 'http://localhost'],
    },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Output = Awaited<ReturnType<typeof seedPerformanceData>>;

const volumes = {
  people: 5000,
  vendors: 50,
  devices: 20000,
  allocations: 14000,
  stockItems: 3000,
  stockHoldings: 2000,
  stockMovements: 6000,
  entitlements: 2000,
  entitlementSeats: 8000,
  purchaseOrders: 2000,
  purchaseOrderLines: 2000,
  approvals: 2000,
  repairs: 1500,
  disposals: 1000,
  disposalDevices: 1000,
  auditTasks: 750,
  auditItems: 3750,
  historyEvents: 100000,
};

test('matches the fixed baseline and its relationships, including a repeat start', async ({
  app,
}) => {
  const query = app.container.resolve(databaseManagerToken).query();
  const file = app.paths.storage('performance/manifest.json');
  const parameterFile = app.paths.storage('performance/params.json');
  const digest = async () =>
    createHash('sha256')
      .update(await readFile(file))
      .update(await readFile(parameterFile))
      .digest('hex');
  const original = await digest();
  const { seed, entities, counts } = JSON.parse(
    await readFile(file, 'utf8'),
  ) as Output['manifest'];
  expect(seed).toBe(8301);
  expect(counts).toMatchObject(volumes);
  for (const [table, n] of Object.entries(volumes)) {
    const result = await query
      .selectFrom(table)
      .select((eb) => [eb.fn.countAll().as('total')])
      .executeTakeFirst();
    expect({ table, count: Number(result?.total) }).toEqual({
      table,
      count: n,
    });
    expect(entities[table]).toHaveLength(n);
    const sample = entities[table][0];
    const row = await query
      .selectFrom(table)
      .selectAll()
      .where('id', '=', String(sample.id))
      .executeTakeFirst();
    expect(row).toMatchObject(sample);
  }
  expect(entities.devices[0]).toMatchObject({
    status: 'inUse',
    assigneeId: entities.people[0].id,
  });
  expect(entities.allocations[0]).toMatchObject({
    subjectId: entities.devices[0].id,
    targetId: entities.people[0].id,
  });
  expect(entities.entitlementSeats[0]).toMatchObject({
    entitlementId: entities.entitlements[0].id,
    holderId: entities.people[0].id,
  });
  expect(entities.approvals[0]).toMatchObject({
    subjectId: entities.purchaseOrders[0].id,
    status: 'pending',
  });
  expect(entities.repairs[0]).toMatchObject({
    deviceId: entities.devices[14000].id,
    result: 'inProgress',
  });
  expect(entities.devices[14000].status).toBe('inRepair');
  expect(entities.disposalDevices[0]).toMatchObject({
    disposalId: entities.disposals[0].id,
    deviceId: entities.devices[16000].id,
  });
  expect(entities.auditItems[0]).toMatchObject({
    auditTaskId: entities.auditTasks[0].id,
    deviceId: entities.devices[0].id,
  });
  expect(entities.historyEvents.at(-1)?.subjectId).toBe(
    entities.devices.at(-1)?.id,
  );
  expect(entities.stockItems.slice(0, 3).map((row) => row.kind)).toEqual([
    'accessory',
    'consumable',
    'component',
  ]);
  expect(entities.stockHoldings[0]).toMatchObject({
    stockItemId: entities.stockItems[0].id,
    holderId: entities.people[0].id,
  });
  expect(entities.stockHoldings[1]).toMatchObject({
    stockItemId: entities.stockItems[2].id,
    holderId: entities.devices[2].id,
  });
  await new TestDataProvider(app).ready();
  expect(await digest()).toBe(original);
});

test('resolves real route parameters for the signed-in administrator', async ({
  app,
  testApp,
}) => {
  const {
    params: p,
    routeBindings: r,
    missing,
  } = JSON.parse(
    await readFile(app.paths.storage('performance/params.json'), 'utf8'),
  ) as Output['params'];
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  for (const path of [
    '/itam/devices/' + p.id,
    '/itam/devices/' + p.id + '/history',
    '/itam/master/people/' + p.personId + '/holdings',
    '/itam/stock/' + r['itam:accessories-detail'].id + '/holdings',
    '/itam/stock/' + r['itam:consumables-detail'].id + '/movements',
    '/itam/stock/' + r['itam:components-detail'].id + '/holdings',
    '/itam/entitlements/' + r['itam:entitlements-detail'].id + '/seats',
    '/itam/purchase-orders/' + r['itam:procurement-detail'].id + '/approvals',
    '/itam/repairs/' + r['itam:repairs-detail'].id,
    '/itam/disposals/' + r['itam:disposals-detail'].id + '/devices',
    '/itam/audits/' + r['itam:audits-detail'].id + '/items',
    '/users/' + p.userId,
    '/agents/skills/' + p.skillId,
    '/systemApiKeys/' + p.identityId,
    '/apiKeys/' + p.keyId,
    '/authorization/permissionSets/' + p.key,
    ...(p.scheduleId ? ['/scheduler/schedules/' + p.scheduleId] : []),
  ]) {
    const response = await admin.fetch(path);
    expect({ path, status: response.status }).toEqual({ path, status: 200 });
  }
  const rules = await admin.fetch('/authorization/defaultAccess');
  const list = (await rules.json()) as { data: unknown[] };
  checkRule(app.container.resolve(authorizationToken), list.data[0]);
  expect(list).toMatchObject({
    data: [
      {
        key: p.key,
        resource: { type: 'database.collection', id: 'main.devices' },
        actions: [{ action: 'read', selection: { ids: [p.id] } }],
      },
    ],
  });
  const document = (await (await admin.fetch('/swagger')).json()) as {
    paths: Record<string, unknown>;
  };
  for (const path of Object.keys(document.paths))
    for (const [, name] of path.matchAll(/\{(\w+)\}/g)) {
      expect(Object.hasOwn(p, name) || !!missing[name]).toBe(true);
    }
  expect(missing.token).toMatch(/private/);
  expect(missing.conversationId).toMatch(/model/);
});

it('rejects unsafe performance settings before opening a database or writing files', async () => {
  const storage = vi.fn();
  const database = vi.fn();
  const start = (settings: Record<string, unknown>, demo = false) => {
    const config: Record<string, unknown> = {
      'app.testData': 'perf',
      'app.publicOrigin': origin,
      'drive.disks.local.driver': 'fs',
      ...settings,
    };
    return new TestDataProvider({
      config: { get: (name: string) => config[name] },
      container: {
        has: () => demo,
        resolve: demo ? () => ({ enabled: true }) : database,
      },
      paths: { storage },
    } as never).ready();
  };
  for (const value of [
    'http://127.0.0.1',
    'http://localhost:14001',
    'https://127.0.0.1:3333',
    'http://127.1:3000',
    'http://127.0.0.1:0',
    'http://user@127.0.0.1:3000',
  ])
    await expect(start({ 'app.publicOrigin': value })).rejects.toThrow(
      /127\.0\.0\.1/,
    );
  await expect(start({ 'app.sampleData': true })).rejects.toThrow(/sampleData/);
  await expect(start({}, true)).rejects.toThrow(/Demo Mode/);
  await expect(start({ 'drive.disks.local.driver': 's3' })).rejects.toThrow(
    /driver=fs/,
  );
  expect(database).not.toHaveBeenCalled();
  expect(storage).not.toHaveBeenCalled();
});

test('refuses unrelated records even when the dataset marker is present', async ({
  app,
  connection,
}) => {
  const query = connection.query;
  const id = 'unrelated-event';
  const file = app.paths.storage('performance/manifest.json');
  const before = await readFile(file, 'utf8');
  await query
    .insertInto('historyEvents')
    .values({
      id,
      subjectType: 'devices',
      subjectId: 'perf-device-000001',
      type: 'updated',
      summary: 'Unrelated',
      createdAt: new Date(),
    })
    .execute();
  try {
    await expect(new TestDataProvider(app).ready()).rejects.toThrow(
      /historyEvents/,
    );
    expect((await readFile(file, 'utf8')) === before).toBe(true);
    expect(
      await query
        .selectFrom('historyEvents')
        .select('id')
        .where('id', '=', id)
        .executeTakeFirst(),
    ).toEqual({ id });
  } finally {
    await query.deleteFrom('historyEvents').where('id', '=', id).execute();
  }
});
