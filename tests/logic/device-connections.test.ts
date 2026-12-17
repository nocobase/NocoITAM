// @vitest-environment node
import { randomBytes } from 'node:crypto';

import {
  createSecretsService,
  secretsServiceToken,
  type SecretsService,
} from '@nocobase/app-server/secrets';
import { databaseManagerToken } from '@nocobase/db';
import { fetch, Response } from 'undici';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import migration from '../../database/main/migrations/202610150002_device_sync_connections.js';
import {
  createDeviceConnectionsSecretsStore,
  createDeviceConnectionsService,
  deviceConnectionsServiceToken,
} from '../../server/providers/itam/device-connections.js';
import { configuredSources } from '../../server/providers/itam/device-sources.js';
import { createDeviceSyncService } from '../../server/providers/itam/device-sync.js';
import {
  historyServiceToken,
  type HistoryService,
} from '../../server/providers/itam/history.js';
import { deviceSyncRoutes } from '../../server/routes/itam/device-sync.js';
import { createTestDatabase, schemaClient } from '../support/test-database.js';
import { createTestApp, json, type TestApp } from '../support/test-app.js';

const dns = vi.hoisted(() => ({ privateHost: 'private.example' }));
vi.mock('node:dns/promises', () => ({
  lookup: async (host: string) => {
    if (host === dns.privateHost) return [{ address: '10.1.2.3', family: 4 }];
    const addresses = [{ address: '93.184.216.34', family: 4 }];
    if (host === 'mixed.example')
      addresses.push({ address: '10.0.0.1', family: 4 });
    return addresses;
  },
}));
vi.mock('undici', async (original) => ({
  ...(await original<typeof import('undici')>()),
  fetch: vi.fn(),
}));

const support = { user: 'sam', role: 'support' as const };
const employee = { user: 'eve', role: 'employee' as const };

const keys = () =>
  createSecretsService({
    keys: [{ version: 1, key: randomBytes(32).toString('hex') }],
  });
const put = (body: unknown) => ({ ...json(body), method: 'PUT' });
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

describe('device sync connections entered on the settings page', () => {
  let app: TestApp;
  let secrets: SecretsService;
  const query = () => app.container.resolve(databaseManagerToken).query();
  const connections = () =>
    app.container.resolve(deviceConnectionsServiceToken);

  beforeEach(async () => {
    app = await createTestApp({ seeds: true });
    secrets = keys();
    app.container.instance(secretsServiceToken, secrets);
    await app.mount(deviceSyncRoutes);
  });

  afterEach(async () => {
    dns.privateHost = 'private.example';
    vi.mocked(fetch).mockReset();
    await app.destroy();
  });

  it('is open only to a holder of the settings grant', async () => {
    expect(
      (await app.request('/api/itam/device-sync/connections')).status,
    ).toBe(401);
    expect(
      (await app.request('/api/itam/device-sync/connections', employee)).status,
    ).toBe(403);
    expect(
      (
        await app.request('/api/itam/device-sync/connections/intune', {
          ...put({ tenantId: 't', clientId: 'c', clientSecret: 's' }),
          ...employee,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request('/api/itam/device-sync/connections/intune', {
          method: 'DELETE',
          ...employee,
        })
      ).status,
    ).toBe(403);
    const listed = await app.request('/api/itam/device-sync/connections', {
      ...support,
    });
    expect(listed.status).toBe(200);
    expect(await listed.json()).toEqual({
      data: {
        secretsReady: true,
        connections: [
          expect.objectContaining({ source: 'intune', origin: null }),
          expect.objectContaining({ source: 'jamf', origin: null }),
        ],
      },
    });
  });

  it('seals the secret, never answers it, and connects the platform', async () => {
    const saved = await app.request(
      '/api/itam/device-sync/connections/intune',
      {
        ...put({
          tenantId: ' tenant-1 ',
          clientId: 'client-1',
          clientSecret: 'super-secret-value',
        }),
        ...support,
      },
    );
    expect(saved.status).toBe(200);
    const body = await saved.text();
    expect(body).not.toContain('super-secret-value');
    expect(JSON.parse(body)).toMatchObject({
      data: {
        source: 'intune',
        origin: 'settings',
        tenantId: 'tenant-1',
        clientId: 'client-1',
        updatedById: 'sam',
      },
    });

    const row = await query()
      .selectFrom('deviceSyncConnections')
      .selectAll()
      .executeTakeFirstOrThrow<Record<string, string>>();
    expect(row.clientSecretSealed).not.toContain('super-secret-value');
    expect(
      secrets.open(row.clientSecretSealed, {
        purpose: 'itam/device-sync-client-secret',
        aad: ['intune'],
      }),
    ).toBe('super-secret-value');

    const listed = await app.request('/api/itam/device-sync/connections', {
      ...support,
    });
    expect(await listed.text()).not.toContain('super-secret-value');
    // A pull now reads Intune.
    const status = (await (
      await app.request('/api/itam/device-sync', { ...support })
    ).json()) as { data: { key: string; configured: boolean }[] };
    expect(status.data.find((source) => source.key === 'intune')).toMatchObject(
      { configured: true },
    );
    expect(await connections().effective()).toEqual({
      intune: {
        tenantId: 'tenant-1',
        url: undefined,
        clientId: 'client-1',
        clientSecret: 'super-secret-value',
      },
    });

    // The history says who connected it, never with the secret.
    const events = await app.container
      .resolve(historyServiceToken)
      .events({ subjectType: 'deviceSyncConnections', subjectId: 'intune' });
    expect(events.data).toHaveLength(1);
    expect(events.data[0]).toMatchObject({
      type: 'connectionCreated',
      actorId: 'sam',
      payload: { clientId: 'client-1', secretChanged: true },
    });
    expect(JSON.stringify(events.data)).not.toContain('super-secret-value');
  });

  it('keeps the stored secret when saved again without one', async () => {
    await connections().save('jamf', {
      url: 'https://acme.jamfcloud.com/',
      clientId: 'a',
      clientSecret: 'first',
    });
    await connections().save('jamf', { clientId: 'b' }, 'sam');
    expect((await connections().effective()).jamf).toMatchObject({
      url: 'https://acme.jamfcloud.com',
      clientId: 'b',
      clientSecret: 'first',
    });
    const events = await app.container
      .resolve(historyServiceToken)
      .events({ subjectType: 'deviceSyncConnections', subjectId: 'jamf' });
    expect(events.data.map((event) => event.type).sort()).toEqual([
      'connectionCreated',
      'connectionUpdated',
    ]);
  });

  it('requires a new secret for a different Jamf server, port or path on test and save', async () => {
    const path = '/api/itam/device-sync/connections/jamf';
    const saved = {
      url: 'https://old.example/team',
      clientId: 'c',
      clientSecret: 'first',
    };
    await connections().save('jamf', saved);
    const changed = 'https://new.example/team';
    for (const url of [
      changed,
      'https://old.example:8443/team',
      'https://old.example/other',
    ]) {
      for (const response of [
        await app.request(path + '/test', { ...json({ url }), ...support }),
        await app.request(path, {
          ...put({ url, clientSecret: '  ' }),
          ...support,
        }),
      ]) {
        expect(response.status).toBe(422);
        expect(await response.json()).toMatchObject({
          rule: 'deviceSync.secretRequired',
        });
      }
    }
    expect(fetch).not.toHaveBeenCalled();
    expect((await connections().effective()).jamf).toMatchObject(saved);

    for (const input of [
      { url: saved.url + '/' },
      { url: changed, clientSecret: 'second' },
    ]) {
      vi.mocked(fetch)
        .mockResolvedValueOnce(reply(200, { access_token: 'token' }))
        .mockResolvedValueOnce(reply(200, { results: [{ id: 1 }] }));
      const test = await app.request(path + '/test', {
        ...json(input),
        ...support,
      });
      expect(await test.json()).toEqual({ data: { ok: true, devices: 1 } });
    }
    const tokens = vi
      .mocked(fetch)
      .mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(
      tokens.map(([url, init]) => [
        url,
        new URLSearchParams(String(init?.body)).get('client_secret'),
      ]),
    ).toEqual([
      [saved.url + '/api/oauth/token', 'first'],
      [changed + '/api/oauth/token', 'second'],
    ]);
    expect((await connections().effective()).jamf).toMatchObject(saved);
    await connections().save('jamf', { url: changed, clientSecret: 'second' });
    expect((await connections().effective()).jamf).toMatchObject({
      url: changed,
      clientSecret: 'second',
    });
  });

  it('rejects unsafe Jamf destinations before sending or saving credentials', async () => {
    const path = '/api/itam/device-sync/connections/jamf';
    for (const url of [
      'https://127.0.0.1:1',
      'https://[::1]',
      'https://169.254.169.254',
      'https://[::ffff:127.0.0.1]',
      'https://2130706433',
      'https://10.1.2.3',
      'https://private.example',
      'https://mixed.example',
    ]) {
      const input = {
        url,
        clientId: 'c',
        clientSecret: 'first',
        origin: 'config',
        allowPrivateHosts: ['private.example'],
      };
      for (const response of [
        await app.request(path + '/test', { ...json(input), ...support }),
        await app.request(path, { ...put(input), ...support }),
      ]) {
        expect(response.status).toBe(422);
        const body = await response.json();
        expect(body).toMatchObject({
          rule: 'deviceSync.urlInvalid',
        });
        if (url === 'https://private.example' || url === 'https://10.1.2.3')
          expect(body).toMatchObject({
            message: expect.stringMatching(
              /public.*deviceSync\.jamf.*config\.yml/,
            ),
          });
      }
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(await connections().effective()).toEqual({});

    // The same hostname was public when saved. A later pull must still
    // apply the settings policy, even if the request claimed config origin.
    dns.privateHost = '';
    const saved = await app.request(path, {
      ...put({
        url: 'https://private.example',
        clientId: 'c',
        clientSecret: 'first',
        origin: 'config',
      }),
      ...support,
    });
    expect(saved.status).toBe(200);
    dns.privateHost = 'private.example';
    const [source] = configuredSources(await connections().effective());
    await expect(
      source.pages()[Symbol.asyncIterator]().next(),
    ).rejects.toMatchObject({ rule: 'deviceSync.urlInvalid' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('tests and schedules the private Jamf server defined by the operator, ignoring caller overrides', async () => {
    const database = app.container.resolve(databaseManagerToken);
    const history = app.container.resolve(historyServiceToken);
    const jamf = {
      url: 'https://private.example',
      clientId: 'operator',
      clientSecret: 'fake',
    };
    const service = createDeviceConnectionsService({
      database,
      history,
      config: () => ({ jamf }),
      secrets: () => secrets,
    });
    const sync = createDeviceSyncService({
      database,
      history,
      sources: async () => configuredSources(await service.effective()),
    });
    const token = () => reply(200, { access_token: 'token' });
    const inventory = () => reply(200, { results: [{ id: 1 }] });
    vi.mocked(fetch)
      .mockResolvedValueOnce(token())
      .mockResolvedValueOnce(inventory())
      .mockResolvedValueOnce(token())
      .mockResolvedValueOnce(inventory())
      .mockResolvedValueOnce(reply(200, { results: [] }));
    const override = { url: 'https://10.0.0.9', clientSecret: 'other' };
    await expect(service.save('jamf', override)).rejects.toMatchObject({
      rule: 'deviceSync.managedByConfig',
    });
    await expect(service.test('jamf', override)).resolves.toEqual({
      devices: 1,
    });
    expect(await sync.runAll('schedule')).toMatchObject([
      { source: 'jamf', status: 'succeeded', seen: 1 },
    ]);
    expect(fetch).toHaveBeenCalledTimes(5);
    for (const [url, init] of vi.mocked(fetch).mock.calls) {
      expect(new URL(String(url)).origin).toBe(jamf.url);
      expect(init?.dispatcher).toBeDefined();
      expect(init?.redirect).toBe('manual');
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      if (init?.method === 'POST')
        expect(
          new URLSearchParams(String(init.body)).get('client_secret'),
        ).toBe(jamf.clientSecret);
    }
  });

  it('refuses what is incomplete or not an https address', async () => {
    const refused = async (source: string, body: unknown) =>
      (await (
        await app.request(`/api/itam/device-sync/connections/${source}`, {
          ...put(body),
          ...support,
        })
      ).json()) as { message?: string };
    expect(
      await refused('intune', { tenantId: 't', clientId: 'c' }),
    ).toMatchObject({ message: 'The client secret is required' });
    expect(
      await refused('intune', { clientId: 'c', clientSecret: 's' }),
    ).toMatchObject({ message: 'The tenant ID is required' });
    expect(
      await refused('jamf', {
        url: 'http://acme.jamfcloud.com',
        clientId: 'c',
        clientSecret: 's',
      }),
    ).toMatchObject({
      message:
        'Enter a valid Jamf Pro HTTPS address without credentials, a query or a fragment',
    });
    expect(
      (
        await app.request('/api/itam/device-sync/connections/kandji', {
          ...put({ clientId: 'c', clientSecret: 's' }),
          ...support,
        })
      ).status,
    ).toBe(400);
    expect(
      await query()
        .selectFrom('deviceSyncConnections')
        .select('source')
        .execute(),
    ).toEqual([]);
  });

  it('disconnects, leaving what was synced', async () => {
    await connections().save('intune', {
      tenantId: 't',
      clientId: 'c',
      clientSecret: 's',
    });
    const removed = await app.request(
      '/api/itam/device-sync/connections/intune',
      { method: 'DELETE', ...support },
    );
    expect(removed.status).toBe(200);
    expect(await connections().effective()).toEqual({});
    const events = await app.container
      .resolve(historyServiceToken)
      .events({ subjectType: 'deviceSyncConnections', subjectId: 'intune' });
    expect(events.data.map((event) => event.type)).toContain(
      'connectionRemoved',
    );
  });

  it('binds a sealed secret to its platform', async () => {
    await connections().save('intune', {
      tenantId: 't',
      clientId: 'c',
      clientSecret: 's',
    });
    const { clientSecretSealed } = await query()
      .selectFrom('deviceSyncConnections')
      .select('clientSecretSealed')
      .executeTakeFirstOrThrow<{ clientSecretSealed: string }>();
    // A copy pasted into another platform's row does not open there.
    await query()
      .insertInto('deviceSyncConnections')
      .values({
        source: 'jamf',
        url: 'https://acme.jamfcloud.com',
        clientId: 'c',
        clientSecretSealed,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
    expect(Object.keys(await connections().effective())).toEqual(['intune']);
  });

  it('is counted by secrets status, for a key rotation', async () => {
    await connections().save('intune', {
      tenantId: 't',
      clientId: 'c',
      clientSecret: 's',
    });
    const store = createDeviceConnectionsSecretsStore(() =>
      app.container.resolve(databaseManagerToken).connection(),
    );
    expect(
      await store.status({ secrets, batchSize: 10, dryRun: false }),
    ).toMatchObject({ total: 1, needsReseal: 0 });
  });

  it('answers a connection test without storing anything', async () => {
    // The platform answers from a script: a token and a page, then a
    // refused sign-in.
    const fetches: string[] = [];
    const answers = [
      reply(200, { access_token: 'token' }),
      reply(200, { value: [{ id: 'd1' }, { id: 'd2' }] }),
      reply(401, { error_description: 'AADSTS7000215: Invalid client secret' }),
    ];
    vi.mocked(fetch).mockImplementation(async (url) => {
      fetches.push(String(url));
      return answers.shift()!;
    });
    const test = (clientSecret: string) =>
      app.request('/api/itam/device-sync/connections/intune/test', {
        ...json({ tenantId: 't', clientId: 'c', clientSecret }),
        ...support,
      });
    expect(await (await test('s')).json()).toEqual({
      data: { ok: true, devices: 2 },
    });
    expect(await (await test('wrong')).json()).toEqual({
      data: {
        ok: false,
        failureCode: 'AUTH_FAILED',
        failure: 'AADSTS7000215: Invalid client secret',
      },
    });
    // One attempt each: a token and a page, then the refused token.
    expect(fetches).toHaveLength(3);
    expect(fetches[0]).toContain('login.microsoftonline.com/t/');
    expect(
      await query()
        .selectFrom('deviceSyncConnections')
        .select('source')
        .execute(),
    ).toEqual([]);
  });
});

describe('device sync connections, by config.yml or without secrets keys', () => {
  let db: Awaited<ReturnType<typeof createTestDatabase>>;
  let history: HistoryService;
  beforeEach(async () => {
    const app = await createTestApp();
    db = app.db;
    history = app.container.resolve(historyServiceToken);
  });

  it('lets config.yml win, read-only, and never shows its secret', async () => {
    const service = createDeviceConnectionsService({
      database: db.database,
      history,
      config: () => ({
        intune: { tenantId: 'cfg', clientId: 'cfg-client', clientSecret: 'x' },
      }),
      secrets: keys,
    });
    expect((await service.describe())[0]).toEqual({
      source: 'intune',
      origin: 'config',
      tenantId: 'cfg',
      url: null,
      clientId: 'cfg-client',
      updatedAt: null,
      updatedById: null,
    });
    await expect(
      service.save('intune', {
        tenantId: 't',
        clientId: 'c',
        clientSecret: 's',
      }),
    ).rejects.toMatchObject({ rule: 'deviceSync.managedByConfig' });
    await expect(service.remove('intune')).rejects.toMatchObject({
      rule: 'deviceSync.managedByConfig',
    });
    expect((await service.effective()).intune?.clientSecret).toBe('x');
  });

  it('stores nothing without secrets keys, and says so', async () => {
    const service = createDeviceConnectionsService({
      database: db.database,
      history,
      config: () => undefined,
      secrets: () => createSecretsService({}),
    });
    expect(service.secretsReady()).toBe(false);
    await expect(
      service.save('intune', {
        tenantId: 't',
        clientId: 'c',
        clientSecret: 's',
      }),
    ).rejects.toMatchObject({ rule: 'deviceSync.secretsNotConfigured' });
  });
});

describe('device sync connections migration', () => {
  it('creates the table on up and drops it on down', async () => {
    const db = await createTestDatabase();
    try {
      const client = await schemaClient(db.database);
      const connection = db.database.connection();
      const context = {
        connection,
        query: connection.query,
        builder: connection.builder,
      };
      expect(await client.schema.hasTable('device_sync_connections')).toBe(
        true,
      );
      await migration.down!(context);
      expect(await client.schema.hasTable('device_sync_connections')).toBe(
        false,
      );
      await migration.up(context);
      expect(
        await client.schema.hasColumn(
          'device_sync_connections',
          'client_secret_sealed',
        ),
      ).toBe(true);
    } finally {
      await db.destroy();
    }
  });
});
