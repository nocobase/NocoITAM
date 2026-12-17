// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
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

test('only readable, unmasked fields affect entitlement list membership, totals and ordering', async ({
  app,
  testApp,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  await app.container.resolve(authorizationToken).permissionSets.create({
    key: 'license-reader',
    grants: [
      {
        resource: { type: 'database.collection', id: 'main.entitlements' },
        actions: [
          {
            action: 'read',
            policy: {
              type: 'database',
              fields: ['id', 'name', 'kind', 'productKey'],
              recordAccess: ['allRecords'],
            },
          },
        ],
      },
    ],
  });
  const email = 'license-reader@example.test';
  const password = randomUUID();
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
  const created = await post(admin, '/users', {
    name: 'License reader',
    email,
    password,
    roleScopes: { app: ['license-reader'] },
  });
  expect(created.status).toBe(201);
  const reader = await signIn(testApp, { email, password });

  // The keys and prices put the two records in the opposite order to their names.
  const common = {
    kind: 'subscription',
    softwareProductId: 'software',
    complianceStatus: 'idle',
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
        name: 'Alpha',
        productKey: 'Example Z',
        unitPrice: 20,
        annualCost: 240,
      },
      {
        ...common,
        id: 'b',
        name: 'Beta',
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
  for (const query of [
    'filter[productKey:gte]=Example+A&filter[productKey:lt]=Example+B',
    'filter[productKey:null]=true',
    'filter[unitPrice]=10',
    'filter[unitPrice]=10&filter[unitPrice]=30',
    'filter[annualCost:gt]=120',
    'sort=productKey',
    'sort=annualCost',
    'sort=kind,unitPrice,name',
    'sort=kind,productKey,name',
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
