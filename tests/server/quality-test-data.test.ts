import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import { createAppTest, type TestApp } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { databaseManagerToken } from '@nocobase/db';
import type { Knex } from 'knex';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { createStandaloneServer } from '../../server/standalone.js';
import {
  BASIC_READER_ROLE,
  ENTITY_ROUTES,
  QUALITY_AUTHENTICATION,
  type QualityEntity,
} from '../../server/test-data/quality/identities.js';
import {
  assertQualityIsolation,
  QUALITY_MARKER,
  seedQualityData,
  type QualityManifest,
} from '../../server/test-data/quality/seed.js';
import {
  approvalDeliveries,
  waitForApprovalDeliveries,
} from '../../server/test-data/quality/supplement.js';

// The quality test dataset (server/test-data/, APP_TEST_DATA=quality): built
// at startup, and its read and write lists agree with what the API does.
const origin = 'http://127.0.0.1:13999';
const password = 'quality-test-password';
const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  server: { env: { APP_TEST_DATA: 'quality' } },
  config: {
    secrets: { keys: [{ version: 1, key: randomBytes(32).toString('hex') }] },
    // This fixture starts one server and reuses its connection. Keep the
    // SQLite migration and seed writes in memory on shared test machines.
    ...(!process.env.NOCOBASE_TEST_DB_DIALECT ||
    process.env.NOCOBASE_TEST_DB_DIALECT === 'sqlite'
      ? { database: { connections: { main: { filename: ':memory:' } } } }
      : {}),
    app: {
      publicOrigin: origin,
      testDataPassword: password,
    },
    auth: {
      secret: 'test-auth-secret-at-least-32-characters',
      trustedOrigins: [origin, 'http://localhost'],
    },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

async function qualityFixture(testApp: TestApp) {
  const file = testApp.application.paths.storage('quality/manifest.json');
  const manifest = JSON.parse(await readFile(file, 'utf8')) as QualityManifest;
  const identity = (key: string) => {
    const found = manifest.identities.find((i) => i.key === key);
    if (!found) throw new Error(`No ${key} identity.`);
    return found;
  };
  const login = (key: string) =>
    signIn(testApp, { email: identity(key).signIn.email, password });
  return { manifest, identity, login };
}

/** The body each guarded operation needs, so a refusal is the rule and not the input. */
const bodyFor = (
  operation: string,
  manifest: QualityManifest,
  caller: string,
) => {
  if (operation.endsWith('/lines'))
    return {
      lines: [
        {
          itemType: 'consumable',
          modelId: 'model-usb-c-cable-1m',
          quantity: 1,
          unitPrice: 10,
        },
      ],
    };
  if (operation.endsWith('/submit'))
    return {
      // Avoid hitting the self-approval rule before the owner check.
      approverId: manifest.identities.find(
        (i) => i.key === (caller === 'manager' ? 'otherManager' : 'manager'),
      )?.id,
    };
  if (operation.endsWith('/decide')) return { decision: 'approved' };
  if (operation.endsWith('/complete')) return { result: 'repaired' };
  return {};
};

// The manifest also excludes people who hold the grant but fail a
// business rule. Pin the exact rule for those cases, never a generic 4xx.
async function expectRefusal(
  response: Response,
  key: string,
  kind: QualityEntity,
  operation: string,
) {
  const label = `${key} ${operation} on ${kind}`;
  const manager = key === 'manager' || key === 'otherManager';
  if (operation.startsWith('DELETE')) {
    if (
      (key === 'administrator' && ENTITY_ROUTES[kind].table === 'devices') ||
      (manager && kind === 'submittedPurchaseOrders') ||
      ((manager || key === 'administrator') && kind === 'completedOrder')
    ) {
      expect({ label, status: response.status }).toEqual({
        label,
        status: 409,
      });
      expect(await response.json()).toMatchObject({
        code: 'DELETE_BLOCKED',
      });
      return;
    }
  } else if (key !== 'member' && key !== 'basicReader') {
    let rule: string | undefined;
    if (kind === 'completedOrder') {
      if (!operation.endsWith('/decide') || manager || key === 'administrator')
        rule = 'INVALID_STATUS';
    } else if (operation.endsWith('/decide')) {
      if (manager || key === 'administrator') rule = 'NOT_APPROVER';
    } else if (operation === 'PATCH' && kind === 'submittedPurchaseOrders') {
      rule = 'INVALID_STATUS';
    } else if (
      kind === 'purchaseOrders' ||
      kind === 'handedOverOrder' ||
      (kind === 'disposals' && operation.endsWith('/submit')) ||
      operation.endsWith('/withdraw') ||
      operation.endsWith('/complete')
    ) {
      rule = 'NOT_OWNER';
    }
    if (rule) {
      expect({ label, status: response.status }).toEqual({
        label,
        status: 422,
      });
      expect(await response.json()).toMatchObject({
        code: 'BUSINESS_RULE',
        rule,
      });
      return;
    }
  }
  expect({ label, status: response.status }).toEqual({ label, status: 403 });
}

test('builds the quality dataset and role grants at startup', async ({
  testApp,
}) => {
  const { manifest, identity } = await qualityFixture(testApp);
  expect(manifest.identities.map((i) => i.key)).toEqual([
    'administrator',
    'manager',
    'otherManager',
    'support',
    'otherSupport',
    'member',
    'basicReader',
    'leaver',
  ]);
  // The grants are the running permission sets: support is the manager
  // minus approving and deleting, and a Member holds no business action.
  expect(identity('manager').grants).toEqual(
    expect.arrayContaining([
      'itam.devices/assign',
      'itam.purchaseOrders/approve',
      'itam.repairs/delete',
      'itam.settings/update',
    ]),
  );
  expect(identity('support').grants).toEqual(
    expect.arrayContaining([
      'itam.devices/assign',
      'itam.purchaseOrders/submit',
      'itam.settings/update',
    ]),
  );
  expect(identity('support').grants).not.toContain(
    'itam.purchaseOrders/approve',
  );
  expect(identity('support').grants).not.toContain('itam.repairs/delete');
  // A Member holds only what every signed-in person holds.
  expect(identity('member').grants).toEqual(
    [...QUALITY_AUTHENTICATION.signedInActions].sort(),
  );
  expect(
    identity('basicReader').grants.filter((g) => g.startsWith('itam.')),
  ).toEqual(
    expect.arrayContaining([
      'itam.devices/read',
      'itam.devices/export',
      'itam.entitlements/read',
      'itam.entitlements/export',
    ]),
  );
  expect(identity('basicReader').grants).not.toContain(
    'itam.entitlements/viewKey',
  );
  expect(identity('leaver').grants).toEqual(identity('support').grants);
  for (const [table, count] of Object.entries({
    people: 4,
    devices: 5,
    stockItems: 5,
    entitlements: 3,
    purchaseOrders: 7,
    deliveries: 4,
    notifications: 4,
    messages: 4,
    repairs: 2,
    disposals: 2,
    auditTasks: 2,
    defaultAccess: 1,
    personalApiKeys: 1,
    systemApiKeys: 1,
    userInvitations: 1,
  }))
    expect({ table, rows: manifest.entities[table]?.length }).toEqual({
      table,
      rows: count,
    });
  expect(manifest.disposableIdentities).toHaveLength(8);
  expect(JSON.stringify(manifest)).not.toContain(password);
});

test('exposes costs only to full readers and links receipt, kit, handover and approval records', async ({
  testApp,
}) => {
  const { manifest, identity, login } = await qualityFixture(testApp);
  const {
    entities,
    bindings: { values, paths },
  } = manifest;
  const support = await login('support');
  const reader = await login('basicReader');
  const get = async (path: string, session = support) => {
    const response = await session.fetch(path);
    expect({ path, status: response.status }).toEqual({ path, status: 200 });
    return (await response.json()).data;
  };
  const device = await get('/itam/devices/' + values.deviceId);
  expect(device).toMatchObject({
    status: 'inStock',
    modelId: 'model-macbook-air-13-m3',
  });
  expect(entities.devices.find((row) => row.id === device.id)).toMatchObject({
    deviceNo: device.deviceNo,
    categoryId: device.categoryId,
  });
  expect(Number(device.purchasePrice)).toBe(1800);
  expect(Number(device.depreciatedAmount)).toBeGreaterThan(0);
  expect(Number(device.bookValue) + Number(device.depreciatedAmount)).toBe(
    1800,
  );
  const costs = ['purchasePrice', 'bookValue', 'depreciatedAmount'];
  for (const session of [support, reader]) {
    const visible = session === support;
    const list = await get('/itam/devices?ids=' + values.deviceId, session);
    const detail = await get('/itam/devices/' + values.deviceId, session);
    const exported = await get(
      '/importExport/exports/devices?columns=name,' + costs.join(','),
      session,
    );
    expect(exported.columns).toEqual(visible ? ['name', ...costs] : ['name']);
    for (const item of [
      list[0],
      detail,
      exported.rows.find((r: { name: string }) => r.name === device.name),
    ]) {
      expect(item.name).toBe(device.name);
      for (const field of costs)
        expect(item[field]).toBe(visible ? device[field] : undefined);
    }
  }
  const entitlement = '/itam/entitlements/' + values.entitlementId;
  const subscription = await get(entitlement, reader);
  expect(subscription).toMatchObject({ kind: 'subscription', seatCount: 2 });
  expect(subscription.startDate < subscription.expiryDate).toBe(true);
  for (const field of [
    'productKey',
    'hasProductKey',
    'unitPrice',
    'annualCost',
  ])
    expect(subscription).not.toHaveProperty(field);
  const exported = await get(
    '/importExport/exports/entitlements?columns=name,productKey,hasProductKey',
    reader,
  );
  expect(exported.columns).toEqual(['name']);
  expect(exported.rows).toContainEqual({ name: subscription.name });
  const reveal = async (session: typeof support) =>
    session.fetch(entitlement + '/reveal-key', {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
      },
      body: '{}',
    });
  expect((await reveal(reader)).status).toBe(403);
  const key = (await (await reveal(support)).json()).data.productKey;
  expect(key).toBeTruthy();
  const stored = await testApp.application.container
    .resolve(databaseManagerToken)
    .query()
    .selectFrom('entitlements')
    .select('productKey')
    .where('id', '=', values.entitlementId)
    .executeTakeFirstOrThrow<{ productKey: string }>();
  expect(stored.productKey).not.toContain(key);
  expect(JSON.stringify(manifest)).not.toContain(key);

  for (const item of entities.stockItems.filter(
    (row) => row.modelId === 'model-mx-keys',
  )) {
    const path = '/itam/stock/' + item.id;
    const stock = await get(path);
    expect(stock).toMatchObject({
      kind: 'accessory',
      availableQuantity: item.totalQuantity,
    });
    const purchases = await get(path + '/purchases');
    expect(
      purchases.map((row: { purchaseOrderId: string }) => row.purchaseOrderId),
    ).toEqual(item.purchaseOrderIds);
    if (item.kind === 'receivedAccessory') {
      expect(purchases).toMatchObject([
        {
          purchaseOrderId: values.purchaseOrderId,
          status: 'completed',
          quantity: 3,
        },
      ]);
      expect(
        entities.purchaseOrders.find(
          (row) => row.id === values.purchaseOrderId,
        ),
      ).toMatchObject({
        receiptId: purchases[0].id,
        stockItemId: item.id,
        lineId: values.lineId,
      });
    }
  }
  const plan = await get(`/itam/master/people/${values.personId}/onboarding`);
  expect(plan.kit.id).toBe('kit-product-designer');
  expect(plan.required).toBeGreaterThan(plan.prepared);
  const operator = entities.people.find((row) => row.kind === 'leaver')!;
  expect(operator.userId).toBe(identity('leaver').id);
  expect(paths['/api/itam/master/people/{id}/recovery'].id).toBe(operator.id);
  const recovery = await get(`/itam/master/people/${operator.id}/recovery`);
  expect(recovery.owned).toMatchObject([
    { collection: 'purchaseOrders', id: operator.purchaseOrderId },
  ]);
  for (const order of entities.purchaseOrders.filter((row) => row.orderNo)) {
    expect(await get('/itam/purchase-orders/' + order.id)).toMatchObject({
      orderNo: order.orderNo,
      status: order.status,
      ownerId: order.ownerId,
      createdById: order.createdById,
    });
  }
  expect(
    entities.deliveries.find((row) => row.id === values.deliveryId),
  ).toMatchObject({
    notificationId: values.logId,
    messageId: values.messageId,
    purchaseOrderId: values.purchaseOrderId,
    recipientId: values.userId,
  });
  for (const delivery of entities.deliveries) {
    const order = entities.purchaseOrders.find(
      (row) => row.id === delivery.purchaseOrderId,
    )!;
    expect(delivery.status).toBe('accepted');
    expect([order.approverId, order.ownerId]).toContain(delivery.recipientId);
    expect(entities.messages).toContainEqual(
      expect.objectContaining({
        id: delivery.messageId,
        notificationId: delivery.notificationId,
        recipientId: delivery.recipientId,
      }),
    );
  }
});

// The records behind /components/:id, /settings/default-access/:key/edit,
// /me/api-keys/:keyId, /settings/api-keys/:identityId and /invite/:token.
test('opens the component and the access records without keeping a secret', async ({
  app,
  testApp,
}) => {
  const { manifest, login } = await qualityFixture(testApp);
  const { entities, bindings } = manifest;
  const administrator = await login('administrator');
  const support = await login('support');
  const get = async (session: typeof support, path: string) => {
    const response = await session.fetch(path);
    expect({ path, status: response.status }).toEqual({ path, status: 200 });
    return (await response.json()).data;
  };
  const component = entities.stockItems.find((r) => r.kind === 'component')!;
  expect(await get(support, '/itam/stock/' + component.id)).toMatchObject({
    kind: 'component',
    availableQuantity: component.totalQuantity,
  });
  const { key, keyId, identityId, invitationId } = bindings.values;
  expect(await get(administrator, '/authorization/defaultAccess')).toEqual([
    expect.objectContaining({
      key,
      actions: [
        expect.objectContaining({
          selection: { type: 'records', ids: [component.id] },
        }),
      ],
    }),
  ]);
  const personal = await get(support, '/apiKeys/' + keyId);
  const system = await get(administrator, '/systemApiKeys/' + identityId);
  for (const view of [personal, system])
    expect(view).toMatchObject({ enabled: true });

  // The keys' values and the invitation's token are nowhere: the manifest
  // and the marker row hold ids, the tables hashes.
  const saved = await app.container
    .resolve(databaseManagerToken)
    .query()
    .selectFrom('itamSettings')
    .select('value')
    .where('key', '=', QUALITY_MARKER)
    .executeTakeFirstOrThrow();
  const { access } = (
    typeof saved.value === 'string' ? JSON.parse(saved.value) : saved.value
  ) as { access: object };
  expect(access).toEqual({
    personalKeyId: keyId,
    systemIdentityId: identityId,
    systemKeyId: entities.systemApiKeys[0].keyId,
    invitationId,
  });
  expect(JSON.stringify(manifest)).not.toMatch(/"(secret|token|inviteUrl)"/);

  const post = (session: typeof support, path: string, body: object) =>
    session.fetch(path, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
      },
      body: JSON.stringify(body),
    });
  const resend = `/users/invitations/${invitationId}/resend`;
  expect((await post(support, resend, {})).status).toBe(403);
  const sent = await post(administrator, resend, {});
  expect(sent.status).toBe(200);
  const { inviteUrl } = (await sent.json()).data as { inviteUrl: string };
  const token = inviteUrl.split('/invite/')[1];
  const opened = await post(support, '/users/invitations/lookup', { token });
  expect(opened.status).toBe(200);
  expect((await opened.json()).data.email).toBe('quality_invitee@example.test');
});

// Reuse the seeded app so the regression check adds no database setup.
// Count business queries only. The scheduler also uses this connection.
test('bounds dashboard queries and only expires agent runs once', async ({
  app,
  testApp,
}) => {
  const db = app.container.resolve(databaseManagerToken);
  const client = await db.connection().client<Knex>();
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const measure = async (path: string) => {
    const queries: string[] = [];
    const record = ({ sql }: { sql: string }) => {
      queries.push(sql.replace(/[`"]/gu, '').toLowerCase());
    };
    client.on('query', record);
    try {
      const response = await admin.fetch('/itam/' + path);
      expect({ path, status: response.status }).toEqual({ path, status: 200 });
      await response.json();
    } finally {
      client.off('query', record);
    }
    return queries;
  };
  for (const path of ['agents', 'ai/status']) {
    const sql = await measure(path);
    for (const table of ['ag_model_services', 'ag_settings'])
      expect(sql.filter((q) => q.includes(table))).toHaveLength(1);
    expect(sql.filter((q) => q.includes('itam_settings'))).toHaveLength(2);
    expect(
      sql.filter(
        (q) => q.startsWith('update') && q.includes('itam_agent_runs'),
      ),
    ).toHaveLength(path === 'agents' ? 1 : 0);
  }
  const approvers = await measure('purchase-orders/lifecycle/approvers');
  expect(approvers.filter((q) => q.includes('from people'))).toHaveLength(1);
  const dashboard = await measure(
    'workbench/my-work?scope=mine&countsOnly=true',
  );
  expect(
    dashboard.filter(
      (q) => q.includes('from stock_items') || q.includes('from entitlements'),
    ),
  ).toHaveLength(0);
  expect(
    dashboard.some((q) => q.includes('from repairs') && q.includes('count(')),
  ).toBe(true);
  const reminders = await measure('workbench/reminders');
  // A pending joiner activates the kit allocator. Keep its three device
  // batches (held, in stock, returns) and one seat pool separate from the
  // existing limits on maintenance's own reminder queries.
  const deviceReads = reminders.filter((q) => q.includes('from devices'));
  const seatReads = reminders.filter((q) => q.includes('from entitlements'));
  expect(deviceReads.filter((q) => q.includes('model_id'))).toHaveLength(3);
  expect(
    seatReads.filter((q) => q.includes('software_product_id')),
  ).toHaveLength(1);
  expect(
    deviceReads.filter((q) => !q.includes('model_id')).length,
  ).toBeLessThanOrEqual(2);
  expect(
    seatReads.filter((q) => !q.includes('software_product_id')).length,
  ).toBeLessThanOrEqual(3);
  const overview = await measure('reports/overview');
  expect(overview.filter((q) => q.includes('from entitlements'))).toHaveLength(
    1,
  );
  const devices = overview.filter((q) => q.includes('from devices'));
  expect(devices.length).toBeGreaterThan(0);
  expect(devices.length).toBeLessThanOrEqual(7);
  expect(devices.every((q) => q.includes('count('))).toBe(true);
});

test('enforces the quality manifest for each identity and operation', async ({
  app,
  testApp,
}) => {
  const { manifest: original, identity, login } = await qualityFixture(testApp);
  const again = await seedQualityData(app, password);
  expect(again.reused).toBe(true);
  expect(again.manifest).toEqual(original);

  // A marker cannot authorize other people, receipts or notification logs.
  const saved = await app.container
    .resolve(databaseManagerToken)
    .query()
    .selectFrom('itamSettings')
    .select('value')
    .where('key', '=', QUALITY_MARKER)
    .executeTakeFirstOrThrow();
  const state =
    typeof saved.value === 'string' ? JSON.parse(saved.value) : saved.value;
  for (const [table, omit] of [
    ['people', (copy: typeof state) => delete copy.records.support.joiner],
    [
      'purchaseReceipts',
      (copy: typeof state) => delete copy.supplement.receiptId,
    ],
    [
      'notificationDispatches',
      (copy: typeof state) => copy.supplement.deliveries.pop(),
    ],
  ] as const) {
    const copy = structuredClone(state);
    omit(copy);
    await expect(assertQualityIsolation(app, copy)).rejects.toThrow(
      'other business data (' + table + ')',
    );
  }

  // Reproduce removing both temporary fixtures, then exercise the regenerated
  // permissions and subscription in the same API matrix as all other rows.
  const sets = app.container.resolve(authorizationToken).permissionSets;
  const assignments = await sets.listAssignments(BASIC_READER_ROLE);
  expect(assignments.map((a) => a.subject.id)).toEqual([
    identity('basicReader').id,
  ]);
  await sets.revoke(assignments[0].id);
  await sets.delete(BASIC_READER_ROLE);
  const manager = await login('manager');
  const removed = await manager.fetch(
    '/itam/entitlements/' + original.bindings.values.entitlementId,
    {
      method: 'DELETE',
      headers: { origin, 'Idempotency-Key': `${Date.now()}.${randomUUID()}` },
    },
  );
  expect(removed.status).toBe(200);
  // The records of the other pages a permission test deletes come back too.
  const administrator = await login('administrator');
  const { values } = original.bindings;
  const component = original.entities.stockItems.find(
    (row) => row.kind === 'component',
  )!;
  const deletable = [
    '/itam/stock/' + component.id,
    '/authorization/defaultAccess/' + values.key,
    '/apiKeys/members/' + values.keyId,
    '/systemApiKeys/' + values.identityId,
    '/users/invitations/' + values.invitationId,
  ];
  const remove = async (session: typeof manager, path: string) =>
    (
      await session.fetch(path, {
        method: 'DELETE',
        headers: { origin, 'Idempotency-Key': `${Date.now()}.${randomUUID()}` },
      })
    ).status;
  for (const path of deletable.slice(1))
    expect({ path, status: await remove(manager, path) }).toEqual({
      path,
      status: 403,
    });
  for (const path of deletable)
    expect({ path, ok: (await remove(administrator, path)) < 300 }).toEqual({
      path,
      ok: true,
    });
  const { manifest } = await seedQualityData(app, password);
  expect(manifest.identities).toEqual(original.identities);
  expect(manifest.bindings.values.entitlementId).not.toBe(
    original.bindings.values.entitlementId,
  );
  expect(manifest.entities.devices).toEqual(original.entities.devices);
  for (const name of ['keyId', 'identityId', 'invitationId'])
    expect(manifest.bindings.values[name]).not.toBe(values[name]);
  expect(manifest.bindings.values.key).toBe(values.key);
  expect(manifest.entities.defaultAccess[0].stockItemId).not.toBe(component.id);
  const sessions = new Map<string, Awaited<ReturnType<typeof signIn>>>();
  for (const { key } of manifest.identities)
    sessions.set(key, await login(key));
  const send = (key: string, method: string, path: string, body?: unknown) =>
    sessions.get(key)!.fetch(path.replace(/^\/api/, ''), {
      method,
      headers: {
        'content-type': 'application/json',
        Origin: origin,
        'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  /** An operation's path with its record and the bound values filled in. */
  const fill = (template: string, id: string) =>
    template.replace(/\{(\w+)\}/g, (_, name: string) =>
      name === 'id' ? id : String(manifest.bindings.values[name]),
    );
  const kindOf = (id: string) => {
    for (const rows of Object.values(manifest.entities)) {
      const row = rows.find((r) => r.id === id);
      if (row) return row.kind as QualityEntity;
    }
    throw new Error(`No entity row for ${id}.`);
  };

  // Reading and updating every record, as every identity.
  const mismatches: string[] = [];
  for (const entry of manifest.protected.filter((p) => !p.on)) {
    const kind = kindOf(entry.id);
    for (const { key } of manifest.identities) {
      const read = await send(key, 'GET', entry.readBack!);
      if (entry.entity === 'messages') {
        expect(read.status).toBe(200);
        expect((await read.text()).includes(entry.markers[0])).toBe(
          entry.read.includes(key),
        );
        const mark = await send(
          key,
          'POST',
          `/api/notificationInApp/messages/${entry.id}/markRead`,
          {},
        );
        expect(mark.ok ? true : mark.status).toBe(
          entry.write.includes(key) ? true : 404,
        );
        continue;
      }
      if (
        entry.read.includes(key) ? !read.ok : ![403, 404].includes(read.status)
      )
        mismatches.push(`${key} reading ${kind} ${entry.id}: ${read.status}`);
      else if (read.ok && !(await read.text()).includes(entry.markers[0]))
        mismatches.push(`${key} reading ${kind} ${entry.id}: no marker`);
      // The plugins' records are not edited through their own path.
      if (!(kind in ENTITY_ROUTES)) continue;
      const write = await send(key, 'PATCH', entry.readBack!, {
        [ENTITY_ROUTES[kind].markerField]: entry.markers[0],
      });
      // An entry of its own for the edit narrows the base list.
      const editors =
        manifest.protected.find(
          (p) => p.id === entry.id && p.on?.some((o) => o.startsWith('PATCH ')),
        )?.write ?? entry.write;
      if (!editors.includes(key))
        await expectRefusal(write, key, kind, 'PATCH');
      else if (!write.ok)
        mismatches.push(
          `${key} updating ${kind} ${entry.id}: ${write.status} ${await write.text()}`,
        );
    }
  }
  // Every guarded operation refuses whoever its list leaves out; the last
  // person on the list (an owner or a manager, rather than root) then carries
  // it out, after the refusals, since it changes the record.
  for (const entry of manifest.protected.filter((p) => p.on)) {
    const kind = kindOf(entry.id);
    for (const operation of entry.on!) {
      const [method, template] = operation.split(' ');
      // PATCH was already checked for every identity with a valid marker.
      if (method === 'PATCH') continue;
      const path = fill(template, entry.id);
      for (const { key } of manifest.identities.filter(
        (i) => !entry.write.includes(i.key),
      )) {
        const response = await send(
          key,
          method,
          path,
          method === 'GET' ? undefined : bodyFor(operation, manifest, key),
        );
        await expectRefusal(response, key, kind, operation);
      }
    }
  }
  for (const entry of manifest.protected.filter(
    (p) => p.on && p.write.length && !p.on.some((o) => o.startsWith('DELETE')),
  )) {
    const kind = kindOf(entry.id);
    // The edit was carried out above; submitting and withdrawing would move
    // the order on.
    const operation = entry.on!.find(
      (o) =>
        !o.startsWith('PATCH ') &&
        !o.endsWith('/submit') &&
        !o.endsWith('/withdraw'),
    );
    if (!operation) continue;
    const [method, template] = operation.split(' ');
    const response = await send(
      entry.write.at(-1)!,
      method,
      fill(template, entry.id),
      bodyFor(operation, manifest, entry.write.at(-1)!),
    );
    if (!response.ok)
      mismatches.push(
        `${entry.write.at(-1)} refused ${operation} on ${kind} ${entry.id}: ${response.status} ${await response.text()}`,
      );
  }
  // Submitting was refused to everyone but the draft disposals' owners, who
  // can; taken back, each is a draft again.
  for (const { id, ownerKey } of manifest.entities.disposals)
    for (const operation of ['submit', 'withdraw'])
      expect(
        (
          await send(
            String(ownerKey),
            'POST',
            `/api/itam/disposals/${id}/${operation}`,
            bodyFor(`/${operation}`, manifest, String(ownerKey)),
          )
        ).status,
      ).toBe(200);
  // Leaving revokes the operator's sign-in but keeps their open order
  // available to another operator for handover.
  const operator = manifest.entities.people.find(
    (person) => person.kind === 'leaver',
  )!;
  const personPath = '/api/itam/master/people/' + operator.id;
  expect(
    (await send('administrator', 'POST', personPath + '/mark-left', {})).status,
  ).toBe(200);
  expect((await send('leaver', 'GET', personPath)).status).toBe(401);
  const recovery = async () =>
    (
      await (
        await send('administrator', 'GET', personPath + '/recovery')
      ).json()
    ).data;
  expect(await recovery()).toMatchObject({
    employmentStatus: 'left',
    account: { disabled: true },
    owned: [{ id: operator.purchaseOrderId }],
  });
  expect(
    (
      await send(
        'manager',
        'PATCH',
        '/api/itam/purchase-orders/' + operator.purchaseOrderId,
        { ownerId: identity('support').id },
      )
    ).status,
  ).toBe(200);
  expect((await recovery()).owned).toEqual([]);

  // Last, the last person a delete list names (a manager) deletes the record.
  for (const entry of manifest.protected.filter(
    (p) => p.on?.some((o) => o.startsWith('DELETE')) && p.write.length,
  )) {
    const kind = kindOf(entry.id);
    const response = await send(
      entry.write.at(-1)!,
      'DELETE',
      fill(
        entry.on!.find((o) => o.startsWith('DELETE'))!.split(' ')[1],
        entry.id,
      ),
    );
    if (!response.ok)
      mismatches.push(
        `${entry.write.at(-1)} refused deleting ${kind} ${entry.id}: ${response.status} ${await response.text()}`,
      );
  }
  expect(mismatches).toEqual([]);

  // The manifest as Studio's permission scan reads it
  // (quality-dimension-permissions/scan/method.md in the quality Skills).
  const document = (await (
    await send('administrator', 'GET', '/api/swagger')
  ).json()) as {
    paths: Record<string, Record<string, { 'x-cli'?: { action?: string } }>>;
  };
  const operations = Object.entries(document.paths).flatMap(([path, ops]) =>
    Object.entries(ops).map(([method, op]) => ({
      key: `${method.toUpperCase()} ${path}`,
      action: typeof op === 'object' ? op?.['x-cli']?.action : undefined,
    })),
  );
  const documents = (key: string) => {
    const exact = /^[A-Z]+ /.test(key);
    return operations.some((op) => {
      const target = exact ? op.key : op.key.slice(op.key.indexOf(' ') + 1);
      return key.endsWith('*')
        ? target.startsWith(key.slice(0, -1))
        : target === key;
    });
  };
  // Every identity signs in with the fields the described sign-in names.
  const fields = [
    ...JSON.stringify(manifest.authentication.password.body).matchAll(
      /\{(\w+)\}/g,
    ),
  ]
    .map((m) => m[1])
    .filter((field) => field !== 'password');
  for (const person of [
    ...manifest.identities,
    ...manifest.disposableIdentities,
  ])
    for (const field of fields) expect(person.signIn).toHaveProperty(field);
  // Each record's first entry is its base entry, with no `on`; an operation
  // key appears once per record and is written as the document writes it.
  for (const id of new Set(manifest.protected.map((p) => p.id))) {
    const entries = manifest.protected.filter((p) => p.id === id);
    expect(entries[0]!.on).toBeUndefined();
    for (const marker of entries[0]!.markers)
      expect(entries[0]!.readBack).not.toContain(marker);
    const keys = entries.flatMap((p) => p.on ?? []);
    expect(new Set(keys).size).toBe(keys.length);
  }
  const named = [
    ...manifest.protected.flatMap((p) => p.on ?? []),
    ...manifest.declarations.flatMap((d) => d.on),
    ...Object.keys(manifest.bindings.paths),
  ];
  expect(named.filter((key) => !documents(key))).toEqual([]);
  // A grant is an exact action, `.related` where a record scope narrows it;
  // the Agents plugin names both reaches of its own (`edit.related`, `edit.all`).
  for (const { grants } of manifest.identities)
    expect(
      grants.filter((g) => !/^[\w:.-]+\/\w+(\.(related|all))?$/.test(g)),
    ).toEqual([]);
  // The administrator holds every action the document declares, but the one
  // only a run holds and Demo Mode's, whose resources exist only on a Demo
  // Mode deployment (3.0.0-beta.3), so each has a positive control.
  const documented = [
    ...new Set(operations.map((op) => op.action).filter(Boolean)),
  ] as string[];
  expect(
    documented.filter(
      (a) =>
        !a.startsWith('demoMode.') &&
        !identity('administrator').grants.includes(a),
    ),
  ).toEqual(['agents.runs/self']);
  // The framework's actions the grants name are what the API does.
  for (const [key, path, allowed] of [
    ['administrator', '/api/config/appearance', true],
    ['manager', '/api/config/appearance', false],
    ['administrator', '/api/foundation/plugins', true],
    ['manager', '/api/foundation/plugins', false],
    ['member', '/api/agents/available', true],
  ] as const)
    expect({
      key,
      path,
      status: (await send(key, 'GET', path)).status,
    }).toEqual({
      key,
      path,
      status: allowed ? 200 : 403,
    });
  // Every record write of the domains is declared, but the configuration and
  // helper routes that check no one record action.
  const declared = manifest.declarations.flatMap((d) => d.on);
  const domain =
    /^(POST|PATCH|PUT|DELETE) \/api\/itam\/(devices|stock|entitlements|purchase-orders|repairs|audits|disposals)(\/|$)/;
  const helper =
    /\/(lifecycle\/approvers|capture\/[a-z-]+|preview-scope)$|\/receipt-runs\/\{[^}]+\}\/\{[^}]+\}$/;
  expect(
    operations
      .map((op) => op.key)
      .filter(
        (o) => domain.test(o) && !helper.test(o) && !declared.includes(o),
      ),
  ).toEqual([]);
});

test('settings are readable after sign-in but only IT can update them', async ({
  testApp,
  request,
}) => {
  const { login } = await qualityFixture(testApp);
  const member = await login('member');
  const support = await login('support');
  const path = '/itam/settings';
  const permissions = `${path}/permissions?collection=devices&actions=read,assign`;
  for (const url of [path, permissions])
    expect((await request(url)).status).toBe(401);

  const read = async () => {
    const response = await member.fetch(path);
    expect(response.status).toBe(200);
    return (
      (await response.json()) as { data: { general: { currency: string } } }
    ).data.general;
  };
  for (const [session, allowed] of [
    [member, false],
    [support, true],
  ] as const) {
    const response = await session.fetch(permissions);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { read: allowed, assign: allowed },
    });
  }

  const original = await read();
  const changed = {
    ...original,
    currency: original.currency === 'EUR' ? 'USD' : 'EUR',
  };
  const put = (cookie?: string, value = changed) =>
    request(`${path}/general`, {
      method: 'PUT',
      headers: {
        ...(cookie ? { cookie } : {}),
        Origin: origin,
        'Content-Type': 'application/json',
        'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
      },
      body: JSON.stringify(value),
    });
  try {
    expect((await put()).status).toBe(401);
    expect((await put(member.cookie)).status).toBe(403);
    expect(await read()).toEqual(original);
    expect((await put(support.cookie)).status).toBe(200);
    expect(await read()).toEqual(changed);
  } finally {
    expect((await put(support.cookie, original)).status).toBe(200);
  }
});

test('enforces attachment grants before every file repository action', async ({
  app,
  testApp,
  request,
}) => {
  const { login } = await qualityFixture(testApp);
  const member = await login('member');
  const support = await login('support');
  const manager = await login('manager');
  const post = (cookie: string, action: string, body: object) =>
    request(`/itamAttachments/${action}`, {
      method: 'POST',
      headers: {
        cookie,
        Origin: origin,
        'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
        ...(body instanceof FormData
          ? {}
          : { 'Content-Type': 'application/json' }),
      },
      body: body instanceof FormData ? body : JSON.stringify(body),
    });
  const files = (...names: string[]) => {
    const body = new FormData();
    for (const name of names)
      body.append('file', new File(['evidence'], name, { type: 'text/plain' }));
    return body;
  };
  const filename = 'attachment-access.txt';
  const created = await post(support.cookie, 'uploadOne', files(filename));
  expect(created.status).toBe(201);
  const {
    data: { record },
  } = (await created.json()) as { data: { record: { id: string } } };
  const { id } = record;
  const byId = { filter: { id } };
  const publicFile = (record: object) => {
    expect(record).not.toHaveProperty('pendingUploaderId');
    expect(record).not.toHaveProperty('commentId');
  };
  publicFile(record);
  const download = (cookie: string, fileId = id) =>
    testApp.fetch(
      new Request(
        origin + testApp.publicBasePath + '/uploads/itam/' + fileId + '.txt',
        { headers: { cookie } },
      ),
    );
  const write = (who: typeof manager, path: string, input: object) =>
    who.fetch('/itam/' + path, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  const capture = (who: typeof manager) =>
    write(who, 'purchase-orders/capture/document-text', { fileId: id });
  // The manifest exercise deletes its own fixtures. Use independent
  // records so receipt authorization is checked against an existing order.
  const orderId = randomUUID();
  const device = randomUUID();
  const query = testApp.database.query();
  const now = new Date();
  const common = { createdAt: now, updatedAt: now, ownerId: support.user.id };
  await query
    .insertInto('purchaseOrders')
    .values({
      ...common,
      id: orderId,
      orderNo: 'PO-ATTACH',
      reason: 'stockReplenishment',
      status: 'ordered',
    })
    .execute();
  await query
    .insertInto('devices')
    .values({
      ...common,
      id: device,
      deviceNo: 'DE-ATTACH',
      name: 'Laptop',
      modelId: 'model-latitude-5440',
      categoryId: 'cat-laptop',
      manufacturerId: 'mfr-dell',
      status: 'inStock',
      ownership: 'owned',
      locationId: 'loc-hq-warehouse',
      depreciationMethod: 'none',
    })
    .execute();
  const receive = (who: typeof manager) =>
    write(who, 'purchase-orders/' + orderId + '/receipt-runs', {
      fileId: id,
      documentName: 'note.txt',
    });
  const denied = async (response: Response, status = 403) => {
    expect(response.status).toBe(status);
    const body = await response.text();
    expect(body).not.toContain(filename);
    expect(body).not.toContain('evidence');
  };
  await denied(await download(member.cookie));
  await denied(await download(manager.cookie));
  await denied(await capture(manager), 404);
  expect(await (await download(support.cookie)).text()).toBe('evidence');
  expect(await (await capture(support)).json()).toMatchObject({
    data: { text: 'evidence' },
  });
  expect(await (await receive(support)).json()).toMatchObject({
    data: { documentText: 'evidence' },
  });
  await denied(await receive(manager), 404);
  const list = () => post(support.cookie, 'findMany', { filter: { filename } });

  for (const [cookie, status] of [
    ['', 401],
    [member.cookie, 403],
  ] as const) {
    for (const [action, body] of Object.entries({
      findMany: {},
      findOne: byId,
      uploadOne: files(filename),
      uploadMany: files(filename, filename),
      deleteOne: byId,
    })) {
      const response = await post(cookie, action, body);
      expect({ action, status: response.status }).toEqual({ action, status });
      expect(await response.text()).not.toContain(filename);
    }
  }
  // Support can read and upload, but only managers can delete.
  expect((await post(support.cookie, 'deleteOne', byId)).status).toBe(403);
  const foreign = await post(manager.cookie, 'findMany', {
    filter: { filename },
  });
  expect(foreign.status).toBe(200);
  expect(await foreign.json()).toEqual({ data: [] });
  const listed = await list();
  expect(listed.status).toBe(200);
  const library = await listed.json();
  expect(library).toMatchObject({ data: [{ id, filename }] });
  publicFile(library.data[0]);
  const one = await post(support.cookie, 'findOne', byId);
  expect(one.status).toBe(200);
  const metadata = await one.json();
  expect(metadata).toMatchObject({ data: { id, filename } });
  publicFile(metadata.data);
  const batch = await post(
    support.cookie,
    'uploadMany',
    files('a.txt', 'b.txt'),
  );
  expect(batch.status).toBe(201);
  const {
    data: { records },
  } = (await batch.json()) as { data: { records: { id: string }[] } };
  expect(records).toHaveLength(2);
  records.forEach(publicFile);
  const [comment, picture] = records;

  const commentBody = {
    subjectType: 'devices',
    subjectId: device,
    body: 'note',
    fileIds: [comment.id],
  };
  await denied(await write(manager, 'comments', commentBody), 400);
  expect((await write(support, 'comments', commentBody)).status).toBe(201);
  expect(await (await download(manager.cookie, comment.id)).text()).toBe(
    'evidence',
  );
  const model = await testApp.database
    .query()
    .selectFrom('models')
    .select('id')
    .executeTakeFirstOrThrow<{ id: string }>();
  const setPicture = (who: typeof manager) =>
    who.fetch('/itam/master/models/' + model.id, {
      method: 'PATCH',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageFileId: picture.id }),
    });
  await denied(await setPicture(manager), 400);
  expect((await setPicture(support)).status).toBe(200);
  expect(await (await download(manager.cookie, picture.id)).text()).toBe(
    'evidence',
  );
  expect(
    (await post(manager.cookie, 'findOne', { filter: { id: picture.id } }))
      .status,
  ).toBe(200);

  // File grants alone do not give access to an owner's attachments.
  const sets = app.container.resolve(authorizationToken).permissionSets;
  const key = 'attachment-maintainer';
  await sets.create({
    key,
    grants: [
      {
        resource: { type: 'database.collection', id: 'main.models' },
        actions: [
          {
            action: 'read',
            policy: {
              type: 'database',
              fields: ['id', 'name'],
              recordAccess: ['allRecords'],
            },
          },
        ],
      },
      {
        resource: { type: 'database.collection', id: 'main.attachmentLinks' },
        actions: ['read', 'delete'].map((action) => ({
          action,
          policy: {
            type: 'database',
            fields: '*',
            recordAccess: ['allRecords'],
          },
        })),
      },
    ],
  });
  try {
    await sets.assign({
      subject: { type: 'user', id: member.user.id },
      permissionSet: key,
    });
    expect((await post(member.cookie, 'findOne', byId)).status).toBe(403);
    expect(
      (await write(manager, 'attachments/devices/' + device, { fileIds: [id] }))
        .status,
    ).toBe(400);
    const linked = await support.fetch(`/itam/attachments/devices/${device}`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileIds: [id] }),
    });
    expect(linked.status).toBe(201);
    publicFile((await linked.json()).data[0]);
    // A broad lookup must be rejected before the caller's filename
    // predicate runs. Both the status and the body must be identical.
    const startsWith = (value: string) => ({
      filter: {
        kind: 'filter',
        version: 1,
        root: {
          kind: 'group',
          logic: 'and',
          items: [
            {
              kind: 'condition',
              path: ['filename'],
              operator: '$startsWith',
              value,
            },
          ],
        },
      },
    });
    const match = await post(
      support.cookie,
      'findMany',
      startsWith('attachment-access'),
    );
    expect(await match.json()).toMatchObject({ data: [{ id }] });
    for (const action of ['findOne', 'findMany']) {
      const prefix = (value: string) =>
        post(member.cookie, action, startsWith(value));
      const hit = await prefix('attachment-access');
      const miss = await prefix('absent');
      expect(hit.status).toBe(403);
      expect(miss.status).toBe(hit.status);
      expect(await miss.text()).toEqual(await hit.text());
    }
    const groups = await manager.fetch('/itam/attachments/devices/' + device);
    const groupData = (await groups.json()).data;
    expect(groupData).toHaveLength(2);
    for (const group of groupData) publicFile(group.files[0]);

    // A detached file and someone else's pending upload must not take
    // up slots in a page of matching results or deny the entire page.
    const extra = await post(
      manager.cookie,
      'uploadMany',
      files(filename, filename),
    );
    const [detached, pending] = (await extra.json()).data.records;
    const attach = await write(manager, 'attachments/devices/' + device, {
      fileIds: [detached.id],
    });
    const link = (await attach.json()).data.find(
      (file: { id: string }) => file.id === detached.id,
    );
    const remove = await manager.fetch(
      '/itam/attachments/links/' + link.linkId,
      { method: 'DELETE', headers: { Origin: origin } },
    );
    expect(remove.status).toBe(200);
    for (const who of [support, manager]) {
      const page = await post(who.cookie, 'findMany', {
        filter: { filename },
        sort: {
          kind: 'sort',
          version: 1,
          items: [{ kind: 'field', path: ['createdAt'], direction: 'desc' }],
        },
        limit: 1,
      });
      expect(page.status).toBe(200);
      expect(await page.json()).toMatchObject({
        data: [{ id: who === manager ? pending.id : id }],
      });
    }
    expect(await (await list()).json()).toMatchObject({ data: [{ id }] });

    await query
      .updateTable('itamFiles')
      .set({
        createdAt: new Date(Date.now() - 7200000).toISOString().slice(0, -1),
      })
      .where('id', '=', pending.id)
      .execute();
    const expired = await post(manager.cookie, 'findMany', {
      filter: { id: pending.id },
    });
    expect(await expired.json()).toMatchObject({ data: [] });
    await denied(await download(member.cookie, comment.id));
    await denied(await download(member.cookie, picture.id));
    await denied(
      await write(support, 'attachments/purchaseOrders/' + orderId, {
        fileIds: [id],
      }),
      400,
    );
    await denied(await receive(support), 404);
    await denied(await capture(support), 404);
    await denied(await download(member.cookie));
    await denied(await receive(manager), 404);
    const path = 'attachments/devices/' + device;
    expect(
      await (
        await write(manager, path + '/document-text', { fileId: id })
      ).json(),
    ).toMatchObject({ data: { text: 'evidence' } });
    await denied(await write(member, path + '/document-text', { fileId: id }));
    await denied(await member.fetch('/itam/' + path));
    expect((await post(member.cookie, 'findOne', byId)).status).toBe(403);
    expect((await post(member.cookie, 'findMany', byId)).status).toBe(403);
    expect((await post(member.cookie, 'findMany', {})).status).toBe(403);
    expect((await download(support.cookie)).status).toBe(200);
    expect((await post(support.cookie, 'findOne', byId)).status).toBe(200);
    expect((await post(member.cookie, 'deleteOne', byId)).status).toBe(403);
    const deleted = await post(manager.cookie, 'deleteOne', byId);
    expect(deleted.status).toBe(200);
    expect(await deleted.text()).not.toMatch(/pendingUploaderId|commentId/);
    expect(await (await list()).json()).toMatchObject({ data: [] });
  } finally {
    await sets.delete(key);
  }
});

const queued = {
  id: 'd-1',
  notificationId: 'n-1',
  purchaseOrderId: 'po-1',
  status: 'pending' as const,
  recipientId: null,
  messageId: null,
  lastError: null,
};

it('waits through a long approval queue and retry until the inbox item exists', async () => {
  const read = vi
    .fn<Parameters<typeof waitForApprovalDeliveries>[0]>()
    .mockResolvedValueOnce([])
    .mockResolvedValue([queued]);
  vi.useFakeTimers();
  try {
    const waiting = waitForApprovalDeliveries(read, 1);
    await vi.advanceTimersByTimeAsync(12_000);
    const calls = read.mock.calls.length;
    read
      .mockResolvedValueOnce([
        {
          ...queued,
          status: 'retrying',
          lastError: { category: 'storage', message: 'try again' },
        },
      ])
      .mockResolvedValueOnce([{ ...queued, status: 'accepted' }])
      .mockResolvedValue([
        {
          ...queued,
          status: 'accepted',
          messageId: 'message',
          recipientId: 'recipient',
        },
      ]);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(read).toHaveBeenCalledTimes(calls + 3);
    await expect(waiting).resolves.toEqual([
      {
        id: queued.id,
        notificationId: queued.notificationId,
        purchaseOrderId: queued.purchaseOrderId,
        messageId: 'message',
        recipientId: 'recipient',
        status: 'accepted',
      },
    ]);
  } finally {
    vi.useRealTimers();
  }
});

it('stops on the first indeterminate approval result without exposing raw diagnostics', async () => {
  const read = vi
    .fn<Parameters<typeof waitForApprovalDeliveries>[0]>()
    .mockResolvedValue([
      {
        ...queued,
        status: 'unknown',
        lastError: { code: 'LEASE_EXPIRED', message: 'raw diagnostics' },
      },
    ]);
  await expect(waitForApprovalDeliveries(read, 1)).rejects.toThrow(
    /^In-app approval delivery d-1 for purchase order po-1 is unknown: LEASE_EXPIRED\.$/,
  );
  expect(read).toHaveBeenCalledTimes(1);
});

test('reports a failed approval delivery even when it has no inbox item', async ({
  app,
}) => {
  const order = randomUUID();
  const result = await app.container.resolve(notificationServiceToken).send({
    idempotencyKey: order,
    source: { type: 'purchaseOrder', referenceId: order },
    messages: {
      'in-app': { to: randomUUID(), title: 'Approval', body: 'Test' },
    },
  });
  const delivery = result.deliveries[0];
  await expect(approvalDeliveries(app, [order], 1)).rejects.toThrow(
    new RegExp(
      delivery.id +
        '.*' +
        order +
        '.*failed.*IN_APP_NOTIFICATION_RECIPIENT_NOT_FOUND',
    ),
  );
});

test('refuses a database holding business data it did not write', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const created = await admin.fetch('/itam/devices', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Origin: origin,
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    body: JSON.stringify({
      modelId: 'model-macbook-pro-14-m3',
      locationId: 'loc-hq',
      name: 'A real laptop',
      serialNo: 'REAL-0001',
    }),
  });
  expect(created.status).toBe(201);
  await expect(seedQualityData(app, password)).rejects.toThrow(
    /isolated database without other business data \(devices\)/,
  );
});

it('refuses to start the dataset outside an isolated instance', async () => {
  const { default: TestDataProvider } =
    await import('../../server/test-data/provider.js');
  const start = (settings: Record<string, unknown>) => {
    const values: Record<string, unknown> = {
      'app.testData': 'quality',
      'app.publicOrigin': origin,
      'drive.disks.local.driver': 'fs',
      'app.testDataPassword': password,
      ...settings,
    };
    const app = {
      config: { get: (key: string) => values[key] },
      container: { has: () => false },
    };
    return new TestDataProvider(app as never).ready();
  };
  await expect(start({ 'app.testData': undefined })).resolves.toBeUndefined();
  await expect(
    start({ 'app.publicOrigin': 'https://itam.example.com' }),
  ).rejects.toThrow(/127\.0\.0\.1/);
  await expect(start({ 'app.sampleData': true })).rejects.toThrow(
    /sampleData=false/,
  );
  await expect(start({ 'drive.disks.local.driver': 's3' })).rejects.toThrow(
    /driver=fs/,
  );
  await expect(start({ 'app.testDataPassword': 'short' })).rejects.toThrow(
    /QUALITY_SEED_PASSWORD/,
  );
  for (const channel of [
    undefined,
    { type: 'smtp' },
    { type: 'in-app', enabled: false },
  ])
    await expect(
      start({ 'notification.channels.in-app': channel }),
    ).rejects.toThrow(/in-app notification channel/);
});
