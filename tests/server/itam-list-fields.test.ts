// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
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

async function signInReader(
  testApp: TestApp,
  collections: Record<string, string[]>,
) {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const key = 'list-reader-' + randomUUID();
  await testApp.application.container
    .resolve(authorizationToken)
    .permissionSets.create({
      key,
      grants: Object.entries(collections).map(([name, fields]) => ({
        resource: { type: 'database.collection', id: 'main.' + name },
        actions: [
          {
            action: 'read',
            policy: {
              type: 'database',
              fields,
              recordAccess: ['allRecords'],
            },
          },
        ],
      })),
    });
  const email = key + '@example.test';
  const password = randomUUID();
  const created = await post(admin, '/users', {
    name: 'List reader',
    email,
    password,
    roleScopes: { app: [key] },
  });
  expect(created.status).toBe(201);
  const reader = await signIn(testApp, { email, password });

  return { admin, reader };
}

test('entitlement views and counts retain server filters while readers can query only unmasked, readable fields', async ({
  app,
  testApp,
  connection,
}) => {
  const { admin, reader } = await signInReader(testApp, {
    entitlements: ['name', 'currency', 'productKey'],
  });

  // The keys and prices put the two records in the opposite order to their names.
  const common = {
    kind: 'subscription',
    currency: 'USD',
    ownerId: admin.user.id,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  await connection.query
    .insertInto('entitlements')
    .values([
      {
        ...common,
        id: 'a',
        softwareProductId: 'sp-figma',
        name: 'Alpha',
        complianceStatus: 'overAllocated',
        productKey: 'Example Z',
        unitPrice: 20,
        annualCost: 240,
      },
      {
        ...common,
        id: 'b',
        softwareProductId: 'sp-microsoft-365',
        name: 'Beta',
        complianceStatus: 'idle',
        productKey: 'Example A',
        unitPrice: 10,
        annualCost: 120,
      },
    ])
    .execute();

  const list = async (session: TestSession, query = '') => {
    const response = await session.fetch(`/itam/entitlements?${query}`);
    expect(response.status).toBe(200);
    return (await response.json()) as {
      total: number;
      data: { name: string }[];
    };
  };
  const baseline = await list(reader);
  expect(baseline).toMatchObject({
    total: 2,
    data: [
      { name: 'Alpha', productKey: '••••••••' },
      { name: 'Beta', productKey: '••••••••' },
    ],
  });
  expect(baseline.data[0]).not.toHaveProperty('unitPrice');
  expect(baseline.data[0]).not.toHaveProperty('annualCost');
  expect(baseline.data[0]).not.toHaveProperty('complianceStatus');
  expect(baseline.data[0]).not.toHaveProperty('kind');
  expect(baseline.data[0]).not.toHaveProperty('id');
  const overAllocated = await list(reader, 'filter[view]=overAllocated');
  expect(overAllocated).toMatchObject({ total: 1, data: [{ name: 'Alpha' }] });
  expect(
    await list(
      reader,
      'filter[view]=overAllocated&filter[complianceStatus:ne]=overAllocated',
    ),
  ).toEqual(overAllocated);
  expect(
    await list(reader, 'filter[view]=overAllocated&filter[name]=Beta'),
  ).toMatchObject({ total: 0, data: [] });
  expect(await list(reader, 'ids=__none__')).toMatchObject({
    total: 0,
    data: [],
  });
  const stats = await reader.fetch('/itam/entitlements/stats');
  expect(stats.status).toBe(200);
  expect(await stats.json()).toMatchObject({
    data: {
      total: 2,
      subscription: 2,
      perpetual: 0,
      overAllocated: 1,
      idle: 1,
    },
  });
  for (const query of [
    'filter[complianceStatus]=overAllocated',
    'filter[kind]=perpetual',
    'filter[id]=a',
    'serverFilter[complianceStatus]=idle',
    'sort=complianceStatus',
    'filter[productKey:gte]=Example+A&filter[productKey:lt]=Example+B',
    'filter[productKey:null]=true',
    'filter[unitPrice]=10',
    'filter[unitPrice]=10&filter[unitPrice]=30',
    'filter[annualCost:gt]=120',
    'sort=productKey',
    'sort=annualCost',
    'sort=currency,unitPrice,name',
    'sort=currency,productKey,name',
  ]) {
    expect(await list(reader, query)).toEqual(baseline);
  }
  expect(
    await list(reader, 'filter[name]=Beta&filter[unitPrice]=20'),
  ).toMatchObject({
    total: 1,
    data: [{ name: 'Beta' }],
  });
  expect(await list(reader, 'sort=name&order=desc&pageSize=1')).toMatchObject({
    total: 2,
    data: [{ name: 'Beta' }],
  });
  expect(await list(reader, 'q=Alpha')).toMatchObject({
    total: 1,
    data: [{ name: 'Alpha' }],
  });
  expect(await list(reader, 'q=Figma')).toMatchObject({ total: 0, data: [] });
  expect(await list(admin, 'q=Figma')).toMatchObject({
    total: 1,
    data: [{ name: 'Alpha' }],
  });

  // An assistant's related list has a fixed scope. Its free-form search
  // accepts the same client filters as the HTTP list.
  const { availability, readerFor, search } =
    await import('../../server/providers/itam-agents/reads.js');
  const agent = readerFor(app.container, reader.user.id);
  const softwareProductId = 'sp-figma';
  expect(await availability(agent, { softwareProductId })).toMatchObject({
    entitlements: [{ name: 'Alpha' }],
  });
  expect(
    await search(agent, {
      collection: 'entitlements',
      filter: { softwareProductId },
    }),
  ).toMatchObject({ total: 2 });

  const reveal = '/itam/entitlements/a/reveal-key';
  expect((await post(reader, reveal, {})).status).toBe(403);
  expect(await (await post(admin, reveal, {})).json()).toMatchObject({
    data: { productKey: 'Example Z' },
  });
  // Even a caller who can reveal a key cannot use the list to read it.
  expect(
    await list(admin, 'filter[productKey:ne]=Example+A&sort=productKey'),
  ).toEqual(await list(admin));
  expect(await list(admin, 'filter[unitPrice:lt]=20')).toMatchObject({
    total: 1,
    data: [{ name: 'Beta' }],
  });
  expect(await list(admin, 'sort=unitPrice')).toMatchObject({
    total: 2,
    data: [{ name: 'Beta' }, { name: 'Alpha' }],
  });
});

test('search groups and order views keep their scope when kind, status and ID are hidden', async ({
  testApp,
  connection,
}) => {
  const { admin, reader } = await signInReader(testApp, {
    stockItems: ['name'],
    purchaseOrders: ['orderNo'],
  });
  const timestamps = { createdAt: new Date(), updatedAt: new Date() };
  const item = {
    ...timestamps,
    categoryId: 'cat',
    locationId: 'loc',
    ownerId: reader.user.id,
  };
  await connection.query
    .insertInto('stockItems')
    .values([
      { ...item, id: 'cable', name: 'Test cable', kind: 'accessory' },
      { ...item, id: 'toner', name: 'Test toner', kind: 'consumable' },
    ])
    .execute();
  const groups = await reader.fetch('/globalSearch/records?q=Test');
  expect(groups.status).toBe(200);
  expect(await groups.json()).toMatchObject({
    data: [
      { key: 'accessories', total: 1, rows: [{ name: 'Test cable' }] },
      { key: 'consumables', total: 1, rows: [{ name: 'Test toner' }] },
    ],
  });
  const stats = await reader.fetch('/itam/stock/stats?kind=accessory');
  expect(await stats.json()).toMatchObject({ data: { total: 1 } });

  const order = { ...timestamps, reason: 'other' };
  await connection.query
    .insertInto('purchaseOrders')
    .values([
      {
        ...order,
        id: 'one',
        orderNo: 'PO1',
        ownerId: reader.user.id,
        status: 'draft',
      },
      {
        ...order,
        id: 'two',
        orderNo: 'PO2',
        ownerId: admin.user.id,
        status: 'pendingApproval',
      },
    ])
    .execute();
  const orders = async (query: string) => {
    const response = await reader.fetch('/itam/purchase-orders?' + query);
    expect(response.status).toBe(200);
    return response.json();
  };
  expect(await orders('filter[status]=draft')).toMatchObject({ total: 2 });
  expect(await orders('filter[view]=mine')).toMatchObject({
    total: 1,
    data: [{ orderNo: 'PO1' }],
  });
  expect(await orders('filter[view]=pendingApproval')).toMatchObject({
    total: 1,
    data: [{ orderNo: 'PO2' }],
  });
});
