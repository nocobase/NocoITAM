import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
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
const bodyFor = (operation: string, manifest: QualityManifest) => {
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
      approverId: manifest.identities.find((i) => i.key === 'manager')?.id,
    };
  if (operation.endsWith('/decide')) return { decision: 'approved' };
  if (operation.endsWith('/complete')) return { result: 'repaired' };
  return {};
};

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
      if (read.ok !== entry.read.includes(key))
        mismatches.push(`${key} reading ${kind} ${entry.id}: ${read.status}`);
      else if (read.ok && !(await read.text()).includes(entry.markers[0]))
        mismatches.push(`${key} reading ${kind} ${entry.id}: no marker`);
      const write = await send(key, 'PATCH', entry.readBack!, {
        [ENTITY_ROUTES[kind].markerField]: entry.markers[0],
      });
      if (write.ok !== entry.write.includes(key))
        mismatches.push(
          `${key} updating ${kind} ${entry.id}: ${write.status} ${write.ok ? '' : await write.text()}`,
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
      const path = template.replace('{id}', entry.id);
      for (const { key } of manifest.identities.filter(
        (i) => !entry.write.includes(i.key),
      )) {
        const response = await send(
          key,
          method,
          path,
          bodyFor(operation, manifest),
        );
        if (response.ok)
          mismatches.push(`${key} allowed ${operation} on ${kind} ${entry.id}`);
      }
    }
  }
  for (const entry of manifest.protected.filter(
    (p) => p.on && !p.on.some((o) => o.startsWith('DELETE')),
  )) {
    const kind = kindOf(entry.id);
    const operation = entry.on!.find(
      (o) => !o.endsWith('/submit') && !o.endsWith('/withdraw'),
    );
    if (!operation) continue;
    const [method, template] = operation.split(' ');
    const response = await send(
      entry.write.at(-1)!,
      method,
      template.replace('{id}', entry.id),
      bodyFor(operation, manifest),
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
      entry.on![0].split(' ')[1].replace('{id}', entry.id),
    );
    if (!response.ok)
      mismatches.push(
        `${entry.write.at(-1)} refused deleting ${kind} ${entry.id}: ${response.status} ${await response.text()}`,
      );
  }
  expect(mismatches).toEqual([]);

  // Every declared write is in the API document, and every record write of
  // the domains is declared, but the configuration and helper routes that
  // check no one record action.
  const document = (await (
    await send('administrator', 'GET', '/api/swagger')
  ).json()) as {
    paths: Record<string, Record<string, unknown>>;
  };
  const operations = Object.entries(document.paths).flatMap(([path, ops]) =>
    Object.keys(ops).map(
      (method) =>
        `${method.toUpperCase()} ${path.replace(/\{[^}]+\}/g, (p) => (p === '{key}' ? p : '{id}'))}`,
    ),
  );
  const declared = manifest.declarations.flatMap((d) => d.on);
  expect(declared.filter((on) => !operations.includes(on))).toEqual([]);
  const domain =
    /^(POST|PATCH|PUT|DELETE) \/api\/itam\/(devices|stock|entitlements|purchase-orders|repairs|audits|disposals)(\/|$)/;
  const helper =
    /\/(lifecycle\/approvers|capture\/[a-z-]+|preview-scope)$|\/receipt-runs\/\{id\}\/\{id\}$/;
  expect(
    operations.filter(
      (o) => domain.test(o) && !helper.test(o) && !declared.includes(o),
    ),
  ).toEqual([]);

  // A second start on the same database writes nothing new.
  const again = await seedQualityData(app, password);
  expect(again.reused).toBe(true);
  expect(again.manifest.entities).toEqual(manifest.entities);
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
