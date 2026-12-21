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
import { LIST_TABLES } from '../../server/providers/itam/list-tables.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: randomUUID() },
  },
});

const send = (
  session: TestSession,
  method: string,
  path: string,
  body?: unknown,
) =>
  session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** Someone who reads the named fields and holds the named settings actions. */
async function signInWith(
  testApp: TestApp,
  admin: TestSession,
  collections: Record<string, string[]>,
  actions: readonly string[] = [],
) {
  const key = `table-reader-${randomUUID()}`;
  await testApp.application.container
    .resolve(authorizationToken)
    .permissionSets.create({
      key,
      grants: [
        ...Object.entries(collections).map(([name, fields]) => ({
          resource: { type: 'database.collection', id: `main.${name}` },
          actions: [
            {
              action: 'read',
              policy: {
                type: 'database' as const,
                fields,
                recordAccess: ['allRecords'],
              },
            },
          ],
        })),
        ...(actions.length
          ? [
              {
                resource: { type: 'resource', id: 'tableViews' },
                actions: actions.map((action) => ({ action })),
              },
            ]
          : []),
      ],
    });
  const email = `${key}@example.test`;
  const password = randomUUID();
  const created = await send(admin, 'POST', '/users', {
    name: 'Table reader',
    email,
    password,
    roleScopes: { app: [key] },
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { email, password });
}

const config = (
  columns: readonly string[],
  overrides: Record<string, unknown> = {},
) => ({
  version: 1,
  columns: columns.map((id) => ({ id, visible: true })),
  freezeFirst: false,
  freezeCount: 0,
  sort: [],
  filters: [],
  density: 'standard',
  pageSize: 20,
  ...overrides,
});

const settingsOf = async (session: TestSession, table: string) => {
  const response = await session.fetch(`/tableViewSettings?table=${table}`);
  return {
    status: response.status,
    data: ((await response.json()) as { data?: Record<string, unknown> }).data,
  };
};

test('every main list answers its settings, and only to those who may read it', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  for (const { source, settings } of Object.values(LIST_TABLES))
    expect({
      table: source.key,
      status: (await settingsOf(admin, source.key)).status,
    }).toEqual({ table: source.key, status: settings ? 200 : 404 });
  const reader = await signInWith(testApp, admin, { devices: ['name'] });
  expect(await settingsOf(reader, 'itam.devices')).toMatchObject({
    status: 200,
    data: { personal: null, canCustomize: false, canPublish: false },
  });
  expect((await settingsOf(reader, 'itam.entitlements')).status).toBe(403);
  const signedOut = await testApp.fetch(
    new Request(
      `http://localhost${testApp.application.publicBasePath}/api/tableViewSettings?table=itam.devices`,
    ),
  );
  expect(signedOut.status).toBe(401);
});

test('arranging a list needs its permission and stays with the person; publishing needs its own', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const reads = { devices: ['name', 'status'] };
  const reader = await signInWith(testApp, admin, reads);
  const arranger = await signInWith(testApp, admin, reads, ['customize']);
  const body = {
    table: 'itam.devices',
    config: config(['name'], {
      filters: [{ field: 'status', op: 'eq', value: 'inStock' }],
      pageSize: 50,
    }),
  };
  expect((await send(reader, 'PUT', '/tableViewSettings', body)).status).toBe(
    403,
  );
  expect((await send(arranger, 'PUT', '/tableViewSettings', body)).status).toBe(
    200,
  );
  expect((await send(arranger, 'PUT', '/tableViewDefaults', body)).status).toBe(
    403,
  );
  expect(await settingsOf(arranger, 'itam.devices')).toMatchObject({
    data: { personal: { config: { pageSize: 50 } }, tableDefault: null },
  });
  expect(await settingsOf(reader, 'itam.devices')).toMatchObject({
    data: { personal: null, tableDefault: null },
  });

  expect((await send(admin, 'PUT', '/tableViewDefaults', body)).status).toBe(
    200,
  );
  expect(await settingsOf(reader, 'itam.devices')).toMatchObject({
    data: { personal: null, tableDefault: { config: { pageSize: 50 } } },
  });
});

test('a list applies the conditions and sorts of the settings, never on a hidden field', async ({
  testApp,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const reader = await signInWith(testApp, admin, {
    entitlements: ['name', 'seatCount'],
  });
  const common = {
    softwareProductId: 'sp-figma',
    kind: 'subscription',
    ownerId: admin.user.id,
    createdAt: new Date('2026-01-01T08:00:00'),
  };
  await connection.query
    .insertInto('entitlements')
    .values([
      {
        ...common,
        id: 'a',
        name: 'Alpha',
        seatCount: 10,
        complianceStatus: 'idle',
        expiryDate: '2027-01-31',
        updatedAt: new Date('2026-03-01T08:00:00'),
      },
      {
        ...common,
        id: 'b',
        name: 'Beta',
        seatCount: 20,
        complianceStatus: 'compliant',
        expiryDate: '2027-02-28',
        updatedAt: new Date('2026-03-02T08:00:00'),
      },
      {
        ...common,
        id: 'c',
        name: 'Gamma',
        seatCount: 20,
        complianceStatus: 'idle',
        expiryDate: null,
        updatedAt: new Date('2026-03-03T08:00:00'),
      },
    ])
    .execute();
  const names = async (
    session: TestSession,
    query: { conditions?: unknown; orderBy?: string; rest?: string },
  ) => {
    const params = new URLSearchParams(query.rest);
    if (query.conditions)
      params.set('conditions', JSON.stringify(query.conditions));
    if (query.orderBy) params.set('orderBy', query.orderBy);
    const response = await session.fetch(
      `/itam/entitlements?${params.toString()}`,
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      total: number;
      data: { name: string }[];
    };
    expect(body.total).toBe(body.data.length);
    return body.data.map((row) => row.name);
  };
  const where = (field: string, op: string, value: string | number = '') => ({
    conditions: [{ field, op, value }],
  });

  expect(await names(admin, { orderBy: 'seatCount desc,name desc' })).toEqual([
    'Gamma',
    'Beta',
    'Alpha',
  ]);
  expect(await names(admin, { orderBy: 'seatCount desc,name' })).toEqual([
    'Beta',
    'Gamma',
    'Alpha',
  ]);
  expect(await names(admin, where('seatCount', 'gte', 20))).toEqual([
    'Beta',
    'Gamma',
  ]);
  expect(await names(admin, where('complianceStatus', 'ne', 'idle'))).toEqual([
    'Beta',
  ]);
  expect(await names(admin, where('expiryDate', 'empty'))).toEqual(['Gamma']);
  expect(await names(admin, where('expiryDate', 'lte', '2027-01-31'))).toEqual([
    'Alpha',
  ]);
  expect(
    await names(admin, where('updatedAt', 'gte', '2026-03-02T00:00:00.000')),
  ).toEqual(['Beta', 'Gamma']);
  // Beside the page's own filter, both hold.
  expect(
    await names(admin, {
      ...where('seatCount', 'gte', 20),
      rest: 'filter[complianceStatus]=idle',
    }),
  ).toEqual(['Gamma']);

  // What the reader cannot see neither narrows nor orders the list.
  const all = ['Alpha', 'Beta', 'Gamma'];
  expect(await names(reader, where('complianceStatus', 'eq', 'idle'))).toEqual(
    all,
  );
  expect(await names(reader, { orderBy: 'expiryDate desc,name' })).toEqual(all);
  expect(await names(reader, where('seatCount', 'lte', 10))).toEqual(['Alpha']);

  // A field the list does not offer is refused, even to root.
  for (const query of [
    'orderBy=unitPrice',
    `conditions=${encodeURIComponent(JSON.stringify(where('productKey', 'eq', 'x').conditions))}`,
    'conditions=nonsense',
  ])
    expect({
      query,
      status: (await admin.fetch(`/itam/entitlements?${query}`)).status,
    }).toEqual({ query, status: 400 });
});

test('the IT roles arrange lists after a start, and only the asset manager sets the default', async ({
  testApp,
}) => {
  const sets = await testApp.application.container
    .resolve(authorizationToken)
    .permissionSets.list();
  const held = (key: string) =>
    sets
      .find((set) => set.key === key)
      ?.grants.filter(({ resource }) => resource.id === 'tableViews')
      .flatMap(({ actions }) => actions.map(({ action }) => action));
  expect(held('itam-it-support')).toEqual(['customize']);
  expect(held('itam-asset-manager')).toEqual(['customize', 'publish']);
  expect(held('member') ?? []).toEqual([]);
});
