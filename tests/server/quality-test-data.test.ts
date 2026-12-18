import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { createStandaloneServer } from '../../server/standalone.js';
import {
  ENTITY_ROUTES,
  QUALITY_AUTHENTICATION,
  type QualityEntity,
} from '../../server/test-data/quality/identities.js';
import {
  seedQualityData,
  type QualityManifest,
} from '../../server/test-data/quality/seed.js';

// The quality test dataset (server/test-data/, APP_TEST_DATA=quality): built
// at startup, and its read and write lists agree with what the API does.
const origin = 'http://127.0.0.1:13999';
const password = 'quality-test-password';
const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    app: {
      publicOrigin: origin,
      testData: 'quality',
      testDataPassword: password,
    },
    auth: {
      secret: 'test-auth-secret-at-least-32-characters',
      trustedOrigins: [origin, 'http://localhost'],
    },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

const readManifest = async (file: string) =>
  JSON.parse(await readFile(file, 'utf8')) as QualityManifest;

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
      (manager && kind === 'submittedPurchaseOrders')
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
  } else if (key !== 'member') {
    let rule: string | undefined;
    if (operation.endsWith('/decide')) {
      if (manager || key === 'administrator') rule = 'NOT_APPROVER';
    } else if (operation === 'PATCH' && kind === 'submittedPurchaseOrders') {
      rule = 'INVALID_STATUS';
    } else if (
      kind === 'purchaseOrders' ||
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

test('builds the quality dataset at startup, matching what the API enforces', async ({
  app,
  testApp,
}) => {
  const manifest = await readManifest(
    app.paths.storage('quality/manifest.json'),
  );
  const identity = (key: string) => {
    const found = manifest.identities.find((i) => i.key === key);
    if (!found) throw new Error(`No ${key} identity.`);
    return found;
  };
  expect(manifest.identities.map((i) => i.key)).toEqual([
    'administrator',
    'manager',
    'otherManager',
    'support',
    'otherSupport',
    'member',
  ]);
  // The grants are the running permission sets: support is the manager
  // minus approving and deleting, and a Member holds no business action.
  expect(identity('manager').grants).toEqual(
    expect.arrayContaining([
      'itam.devices/assign',
      'itam.purchaseOrders/approve',
      'itam.repairs/delete',
      'settings:itam.settings/update',
    ]),
  );
  expect(identity('support').grants).toEqual(
    expect.arrayContaining([
      'itam.devices/assign',
      'itam.purchaseOrders/submit',
      'settings:itam.settings/update',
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
  // Two owners, one record of each kind apiece (two devices and two purchase orders).
  for (const [table, count] of Object.entries({
    people: 2,
    devices: 4,
    stockItems: 2,
    entitlements: 2,
    purchaseOrders: 4,
    repairs: 2,
    disposals: 2,
    auditTasks: 2,
  }))
    expect({ table, rows: manifest.entities[table]?.length }).toEqual({
      table,
      rows: count,
    });
  expect(manifest.disposableIdentities).toHaveLength(8);
  expect(JSON.stringify(manifest)).not.toContain(password);

  const sessions = new Map<string, Awaited<ReturnType<typeof signIn>>>();
  for (const { key } of manifest.identities)
    sessions.set(
      key,
      await signIn(testApp, { email: identity(key).signIn.email, password }),
    );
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
      if (
        entry.read.includes(key) ? !read.ok : ![403, 404].includes(read.status)
      )
        mismatches.push(`${key} reading ${kind} ${entry.id}: ${read.status}`);
      else if (read.ok && !(await read.text()).includes(entry.markers[0]))
        mismatches.push(`${key} reading ${kind} ${entry.id}: no marker`);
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
          bodyFor(operation, manifest, key),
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
  // Last, the last person a delete list names (a manager) deletes the record.
  for (const entry of manifest.protected.filter(
    (p) => p.on?.some((o) => o.startsWith('DELETE')) && p.write.length,
  )) {
    const kind = kindOf(entry.id);
    const response = await send(
      entry.write.at(-1)!,
      'DELETE',
      fill(entry.on![0].split(' ')[1], entry.id),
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
    const keys = entries.flatMap((p) => p.on ?? []);
    expect(new Set(keys).size).toBe(keys.length);
  }
  const named = [
    ...manifest.protected.flatMap((p) => p.on ?? []),
    ...manifest.declarations.flatMap((d) => d.on),
    ...Object.keys(manifest.bindings.paths),
  ];
  expect(named.filter((key) => !documents(key))).toEqual([]);
  // A grant is an exact action, `.related` where a record scope narrows it.
  for (const { grants } of manifest.identities)
    expect(
      grants.filter((g) => !/^[\w:.-]+\/\w+(\.related)?$/.test(g)),
    ).toEqual([]);
  // The administrator holds every action the document declares, but the one
  // only a run holds, so each has a positive control.
  const documented = [
    ...new Set(operations.map((op) => op.action).filter(Boolean)),
  ] as string[];
  expect(
    documented.filter((a) => !identity('administrator').grants.includes(a)),
  ).toEqual(['agents.runs/self']);
  // The framework's actions the grants name are what the API does.
  for (const [key, path, allowed] of [
    ['administrator', '/api/config', true],
    ['manager', '/api/config', false],
    ['administrator', '/api/mail/settings/overview', true],
    ['manager', '/api/mail/settings/overview', false],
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

  // A second start on the same database writes nothing new.
  const again = await seedQualityData(app, password);
  expect(again.reused).toBe(true);
  expect(again.manifest.entities).toEqual(manifest.entities);
});

test('settings are readable after sign-in but only IT can update them', async ({
  app,
  testApp,
  request,
}) => {
  const manifest = await readManifest(
    app.paths.storage('quality/manifest.json'),
  );
  const login = (key: string) =>
    signIn(testApp, {
      email: manifest.identities.find((user) => user.key === key)!.signIn.email,
      password,
    });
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
  const manifest = await readManifest(
    app.paths.storage('quality/manifest.json'),
  );
  const login = (key: string) =>
    signIn(testApp, {
      email: manifest.identities.find((user) => user.key === key)!.signIn.email,
      password,
    });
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
    data: {
      record: { id },
    },
  } = (await created.json()) as { data: { record: { id: string } } };
  const byId = { filter: { id } };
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
  const listed = await list();
  expect(listed.status).toBe(200);
  expect(await listed.json()).toMatchObject({ data: [{ id, filename }] });
  const one = await post(support.cookie, 'findOne', byId);
  expect(one.status).toBe(200);
  expect(await one.json()).toMatchObject({ data: { id, filename } });
  const batch = await post(
    support.cookie,
    'uploadMany',
    files('a.txt', 'b.txt'),
  );
  expect(batch.status).toBe(201);
  expect(await batch.json()).toMatchObject({ data: { createdCount: 2 } });

  // File grants alone do not give access to an owner's attachments.
  const sets = app.container.resolve(authorizationToken).permissionSets;
  const key = 'attachment-maintainer';
  await sets.create({
    key,
    grants: [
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
    expect((await post(member.cookie, 'findOne', byId)).status).toBe(200);
    const linked = await manager.fetch(
      `/itam/attachments/devices/${manifest.entities.devices[0].id}`,
      {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileIds: [id] }),
      },
    );
    expect(linked.status).toBe(201);
    expect((await post(member.cookie, 'findOne', byId)).status).toBe(403);
    expect((await post(member.cookie, 'findMany', byId)).status).toBe(403);
    expect((await post(member.cookie, 'findMany', {})).status).toBe(403);
    expect((await post(support.cookie, 'findOne', byId)).status).toBe(200);
    expect((await post(member.cookie, 'deleteOne', byId)).status).toBe(403);
    expect((await post(manager.cookie, 'deleteOne', byId)).status).toBe(200);
    expect(await (await list()).json()).toMatchObject({ data: [] });
  } finally {
    await sets.delete(key);
  }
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
  await expect(start({ 'app.testData': 'perf' })).rejects.toThrow(
    /no performance test data/,
  );
});
