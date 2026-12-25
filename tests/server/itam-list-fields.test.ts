// @vitest-environment node
import {
  contextRead,
  resolveRecords,
} from '../../server/providers/itam-agents/context.js';
import { historyServiceToken } from '../../server/providers/index.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { secretsServiceToken } from '@nocobase/app-server/secrets';
import { productKeys } from '../../server/providers/itam/product-keys.js';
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

async function signInReader(
  testApp: TestApp,
  collections: Record<string, string[]>,
  ownOnly: string[] = [],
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
              recordAccess: [
                ownOnly.includes(name) ? 'recordsICreated' : 'allRecords',
              ],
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

  return { admin, reader, key };
}

test('entitlement views and counts retain server filters while readers can query only unmasked, readable fields', async ({
  app,
  testApp,
  connection,
}) => {
  const { admin, reader } = await signInReader(testApp, {
    entitlements: ['name', 'currency', 'productKey'],
  });

  const keys = productKeys(() =>
    testApp.application.container.resolve(secretsServiceToken),
  );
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
        productKey: keys.seal('entitlements', 'a', 'Example Z'),
        unitPrice: 20,
        annualCost: 240,
      },
      {
        ...common,
        id: 'b',
        softwareProductId: 'sp-microsoft-365',
        name: 'Beta',
        complianceStatus: 'idle',
        productKey: keys.seal('entitlements', 'b', 'Example A'),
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
  const { reader: limited } = await signInReader(testApp, {
    entitlements: ['name'],
    entitlementSeats: [
      'id',
      'holderType',
      'holderId',
      'entitlementId',
      'releasedAt',
    ],
  });
  await connection.query
    .insertInto('entitlementSeats')
    .values({
      id: 'seat',
      entitlementId: 'a',
      holderType: 'person',
      assignedAt: new Date(),
      productKey: keys.seal('entitlementSeats', 'seat', 'Example seat'),
    })
    .execute();
  const seatResponse = await limited.fetch('/itam/entitlements/a/seats');
  expect(seatResponse.status).toBe(200);
  const seats = (await seatResponse.json()).data.seats;
  expect(seats).toHaveLength(1);
  expect(seats[0]).not.toHaveProperty('productKey');
  expect(seats[0]).not.toHaveProperty('hasProductKey');
  const limitedRows = await list(limited);
  expect(limitedRows.data).toHaveLength(2);
  for (const row of limitedRows.data) {
    expect(row).not.toHaveProperty('hasProductKey');
    expect(row).not.toHaveProperty('productKey');
  }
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
  const restricted = await search(readerFor(app.container, limited.user.id), {
    collection: 'entitlements',
  });
  expect(restricted).toMatchObject({ total: 2 });
  expect(JSON.stringify(restricted)).not.toContain('hasProductKey');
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

test('history and approval queries respect partial and seeded permission sets', async ({
  app,
  testApp,
  connection,
}) => {
  const { admin, reader } = await signInReader(testApp, {
    devices: ['id', 'status'],
    entitlements: ['id', 'seatCount'],
    repairs: ['id', 'method'],
    purchaseOrders: ['id', 'status'],
    approvals: ['id', 'subjectId', 'subjectType', 'amount', 'requestedAt'],
    disposals: ['id', 'bookValueTotal'],
  });
  const asRole = async (key: string) => {
    const email = randomUUID() + '@example.test';
    const password = randomUUID();
    expect(
      (
        await post(admin, '/users', {
          name: key,
          email,
          password,
          roleScopes: { app: [key] },
        })
      ).status,
    ).toBe(201);
    return signIn(testApp, { email, password });
  };
  const device = await post(admin, '/itam/devices', {
    modelId: 'model-macbook-pro-14-m3',
    locationId: 'loc-hq',
    serialNo: randomUUID(),
  });
  expect(device.status).toBe(201);
  const deviceId = (await device.json()).data.id as string;
  const repair = await post(admin, '/itam/repairs', {
    deviceId,
    method: 'internal',
    faultDescription: 'Private screen issue',
    faultCategory: 'screen',
    expectedReturnAt: '2030-01-01',
  });
  expect(repair.status).toBe(201);
  const repairId = (await repair.json()).data.id as string;
  const support = await asRole('itam-it-support');
  const manager = await asRole('itam-asset-manager');
  await connection.query
    .insertInto('people')
    .values({
      id: 'leaver',
      name: 'Leaver',
      departmentId: 'dept-any',
      employmentStatus: 'left',
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .execute();
  await app.container.resolve(historyServiceToken).record({
    subjectType: 'people',
    subjectId: 'leaver',
    type: 'belongingsSnapshot',
    summary: 'One device',
    payload: {
      items: [
        {
          kind: 'device',
          id: deviceId,
          targetId: deviceId,
          label: 'Device',
          handling: 'return',
          assetType: 'device',
          ownerId: admin.user.id,
        },
      ],
    },
  });
  const handoverAndRepairs = async (session: TestSession) => {
    const handover = await session.fetch('/itam/master/people/leaver/recovery');
    expect(handover.status).toBe(200);
    const timeline = await session.fetch('/itam/master/people/leaver/history');
    expect(timeline.status).toBe(200);
    const record = await session.fetch(
      '/assistant/records/devices/' + deviceId,
    );
    expect(record.status).toBe(200);
    const { related, history } = (await record.json()).data;
    return {
      recovery: (await handover.json()).data,
      timeline: (await timeline.json()).data,
      repairs: related.repairs,
      history,
    };
  };
  const baseline = await handoverAndRepairs(admin);
  expect(baseline.recovery.settled).toMatchObject([{ id: deviceId }]);
  expect(JSON.stringify(baseline.timeline)).toContain('One device');
  expect(baseline.repairs).toMatchObject([
    { id: repairId, faultDescription: 'Private screen issue' },
  ]);
  expect(JSON.stringify(baseline.history)).toContain('Private screen issue');
  expect(await handoverAndRepairs(manager)).toEqual(baseline);
  expect(await handoverAndRepairs(support)).toEqual(baseline);
  const deleted = await admin.fetch('/itam/repairs/' + repairId, {
    method: 'DELETE',
    headers: { origin: 'http://localhost', 'Idempotency-Key': randomUUID() },
  });
  expect(deleted.status).toBe(200);
  const history = app.container.resolve(historyServiceToken);
  const subject = { subjectId: deviceId, subjectType: 'devices' };
  await history.log({
    ...subject,
    action: 'update',
    field: 'requiresSignature',
    oldValue: true,
    newValue: false,
  });
  await history.record({
    ...subject,
    type: 'assign',
    summary: 'Assigned to private holder',
    payload: {
      targetId: 'private-id',
      targetLabel: 'private holder',
      targetType: 'person',
    },
  });
  await history.record({
    ...subject,
    type: 'reserve',
    summary: 'Reserved for private holder',
    payload: { reservedForId: 'private-id', targetLabel: 'private holder' },
  });
  const { reader: scoped } = await signInReader(
    testApp,
    {
      devices: ['id', 'status'],
      repairs: ['id', 'method', 'faultDescription'],
      purchaseOrders: ['id', 'estimatedTotal'],
      disposals: ['id', 'bookValueTotal'],
      approvals: ['id', 'subjectId', 'subjectType', 'amount', 'requestedAt'],
    },
    ['repairs', 'purchaseOrders'],
  );
  await connection.query
    .insertInto('entitlements')
    .values({
      id: 'renewed',
      name: 'Subscription',
      kind: 'subscription',
      currency: 'USD',
      softwareProductId: 'sp-figma',
      complianceStatus: 'idle',
      ownerId: admin.user.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .execute();
  await history.record({
    subjectType: 'entitlements',
    subjectId: 'renewed',
    type: 'renewalAdvanced',
    summary: 'Renewal date 2031-11-01 → 2032-11-01',
    payload: { from: '2031-11-01', to: '2032-11-01' },
  });
  const orders = [
    { id: 'first', amount: 29600 },
    { id: 'second', amount: 500 },
  ];
  for (const { id, amount } of orders) {
    await connection.query
      .insertInto('purchaseOrders')
      .values({
        id,
        orderNo: id,
        estimatedTotal: amount,
        ownerId: admin.user.id,
        reason: 'other',
        status: 'draft',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
    await connection.query
      .insertInto('approvals')
      .values({
        id,
        subjectId: id,
        subjectType: 'purchaseOrder',
        amount,
        title: id,
        requestedAt: new Date(id === 'first' ? '2026-01-01' : '2026-02-01'),
        requestedById: admin.user.id,
        status: 'pending',
        approverIds: [reader.user.id],
      })
      .execute();
  }
  await history.record({
    subjectType: 'purchaseOrders',
    subjectId: 'first',
    type: 'statusChange',
    summary: 'Cancelled: private reason',
    payload: { from: 'draft', to: 'cancelled', reason: 'private reason' },
  });
  for (const session of [reader, scoped, support, manager]) {
    const overview = await session.fetch('/itam/agents');
    expect(overview.status).toBe(
      session === support || session === manager ? 200 : 403,
    );
    expect((await session.fetch('/itam/ai/status')).status).toBe(200);
    const full = session !== reader && session !== scoped;
    const get = async (path: string) => {
      const response = await session.fetch('/itam/' + path);
      expect(response.status).toBe(200);
      return response.json();
    };
    const lines = await get('devices/' + deviceId + '/history');
    const text = JSON.stringify(lines);
    for (const value of [
      'private-id',
      'private holder',
      'requiresSignature',
      'Private screen issue',
    ])
      expect(text.includes(value)).toBe(full);
    expect(text.includes('"method":"internal"')).toBe(session !== scoped);
    if (session !== scoped) {
      const cancelled = await get('purchase-orders/first/history');
      expect(JSON.stringify(cancelled).includes('private reason')).toBe(full);
      const renewal = JSON.stringify(await get('entitlements/renewed/history'));
      expect(renewal).toContain('renewalAdvanced');
      expect(renewal.includes('2031-11-01')).toBe(full);
      expect(renewal.includes('2032-11-01')).toBe(full);
    }
    const list = async (query = '') => get('approvals?' + query);
    const baseline = await list();
    expect(baseline.total).toBe(2);
    expect('amount' in baseline.data[0]).toBe(full);
    const filtered = await list('filter[amount:gte]=29600');
    const sorted = await list('sort=amount&order=asc');
    if (full) {
      expect(filtered.total).toBe(1);
      expect(sorted.data[0].id).toBe('second');
    } else {
      expect(filtered).toEqual(baseline);
      expect(await list('filter[amount:gte]=29601')).toEqual(baseline);
      expect(sorted).toEqual(baseline);
    }
  }
});

test('conversation records use the current grants inside the message transaction', async ({
  app,
  testApp,
  connection,
}) => {
  const { reader, admin, key } = await signInReader(
    testApp,
    { devices: ['id', 'name'] },
    ['devices'],
  );
  const read = contextRead(app.container);
  const ids = ['context-own', 'context-outside'];
  for (const [id, createdById] of [
    [ids[0], reader.user.id],
    [ids[1], admin.user.id],
  ]) {
    await connection.query
      .insertInto('devices')
      .values({
        id,
        createdById,
        name: 'Visible label',
        deviceNo: 'Private-' + id,
        manufacturerId: 'mfr-apple',
        ownerId: createdById,
        status: 'inStock',
        ownership: 'owned',
        depreciationMethod: 'none',
        modelId: 'model-macbook-pro-14-m3',
        categoryId: 'cat-laptop',
        locationId: 'loc-hq',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
  }
  const resolve = () =>
    connection.transaction((tx) =>
      resolveRecords(tx, read, reader.user.id, 'devices', ids),
    );
  const stats = await post(reader, '/assistant/stats', { report: 'ledger' });
  expect(stats.status).toBe(200);
  expect(await stats.json()).toMatchObject({
    data: {
      sections: [
        {
          key: 'devices',
          rows: [{ id: 'context-own', name: 'Visible label' }],
        },
      ],
    },
  });
  const csv = await reader.fetch('/itam/reports/ledger?format=csv');
  expect(await csv.text()).toContain('Visible label');
  const counts = await post(reader, '/assistant/stats', {
    devicesBy: 'status',
  });
  expect(await counts.json()).toMatchObject({ data: { counts: {} } });
  const visible = await resolve();
  expect([...visible.keys()]).toEqual(['context-own']);
  expect(visible.get('context-own')).toMatchObject({
    title: 'Visible label',
    key: null,
  });
  const sets = app.container.resolve(authorizationToken).permissionSets;
  await sets.update(key, { key, grants: [] });
  expect((await resolve()).size).toBe(0);
  expect(
    (await post(reader, '/assistant/stats', { report: 'ledger' })).status,
  ).toBe(403);
});

test('both seeded IT roles retain the complete report sections and cost columns', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const read = async (session: TestSession, report: string) => {
    const response = await session.fetch('/itam/reports/' + report);
    expect(response.status).toBe(200);
    const { data } = (await response.json()) as {
      data: {
        sections: { key: string; columns: string[] }[];
        totals: Record<string, unknown>;
      };
    };
    return { sections: data.sections, totals: data.totals };
  };
  const reports = [
    'ledger',
    'repairs',
    'perPersonCost',
    'perPersonCost?departmentId=dept-rd&locationId=loc-hq',
    'overview',
    'auditResults',
    'changes',
  ];
  const expected = await Promise.all(
    reports.map((report) => read(admin, report)),
  );
  expect(expected[0]?.sections.map((s) => s.key)).toEqual([
    'devices',
    'stock',
    'entitlements',
  ]);
  expect(expected[1]?.totals).toHaveProperty('repairCost');
  for (const role of ['itam-asset-manager', 'itam-it-support']) {
    const email = role + '@example.test',
      password = randomUUID();
    const created = await post(admin, '/users', {
      name: role,
      email,
      password,
      roleScopes: { app: [role] },
    });
    expect(created.status).toBe(201);
    const session = await signIn(testApp, { email, password });
    expect(
      await Promise.all(reports.map((report) => read(session, report))),
    ).toEqual(expected);
  }
});
