// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { userAdministrationServiceToken } from '@nocobase/app-plugin-authentication';
import { expect, vi } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { sampleDataToken } from '@nocobase/app-server/sample-data';
import { createStandaloneServer } from '../../server/standalone.js';
import {
  DEMO_STAFF,
  demoAccountsIn,
  demoServiceToken,
} from '../../server/providers/itam/demo.js';
import { resetData } from '../../scripts/data-reset.js';
import { demoAccounts } from '../../server/providers/itam/index.js';
import { timeLimit } from '../support/test-database.js';

// ITAM's sample data goes through NocoBase's sample data service
// (server/providers/itam-sample-data.ts): a start with sample data enabled
// builds the demo story once, as the initial administrator, with the
// generator the Demo Mode dataset shares (2026-12-09, as NocoCRM).
const installation = (sampleData: boolean) =>
  createAppTest({
    scope: 'test',
    createServer: createStandaloneServer,
    connections: ['main'],
    config: {
      app: { publicOrigin: 'http://localhost', sampleData },
      auth: { secret: 'test-auth-secret-at-least-32-characters' },
      users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
      secrets: { keys: [{ version: 1, key: 'a'.repeat(64) }] },
      notification: { channels: { 'in-app': { provider: 'in-app' } } },
    },
  });

const test = installation(true);
const it = installation(false);

test(
  'builds the demo story once at install, owned by the initial administrator',
  async ({ app, connection, testApp }) => {
    expect(
      app.container
        .resolve(sampleDataToken)
        .registrations()
        .map((registration) => registration.name),
    ).toContain('itam/demo');
    const status = await app.container.resolve(demoServiceToken).status();
    // English, the installation's default language.
    expect(status).toMatchObject({ generated: true, language: 'en-US' });
    expect(status.counts.devices).toBeGreaterThan(50);
    const usernames = (
      await connection.query.selectFrom('user').select('username').execute()
    ).map((user) => String(user.username));
    for (const account of demoAccountsIn('en-US'))
      expect(usernames).toContain(account.username);
    const staff = await connection.query
      .selectFrom('user')
      .select(['id', 'username', 'disabledAt'])
      .where(
        'username',
        'in',
        demoAccountsIn('en-US').map((a) => a.username),
      )
      .execute();
    for (const row of staff) expect(row.disabledAt).toBeTruthy();
    const leaver = demoAccountsIn('en-US').find((a) => a.role === 'leaver')!;
    const leaverId = staff.find(
      (user) => user.username === leaver.username,
    )!.id;
    expect(
      await connection.query
        .selectFrom('purchaseOrders')
        .select('id')
        .where('ownerId', '=', String(leaverId))
        .where('status', '=', 'draft')
        .executeTakeFirst(),
    ).toBeDefined();
    // The administrator imported it: some of the orders are theirs.
    const root = await connection.query
      .selectFrom('user')
      .select('id')
      .where('username', '=', DEFAULT_ADMIN_CREDENTIALS.username)
      .executeTakeFirstOrThrow();
    expect(
      await connection.query
        .selectFrom('purchaseOrders')
        .select('id')
        .where('ownerId', '=', String(root.id))
        .executeTakeFirst(),
    ).toBeDefined();
    const webcam = await connection.query
      .selectFrom('models')
      .select(['imageFileId', 'imageCredit'])
      .where('name', '=', 'Brio 301')
      .executeTakeFirstOrThrow();
    expect(webcam.imageCredit).toContain('Hayden Schiff');
    const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
    const image = await admin.fetch(
      `http://localhost${testApp.publicBasePath}/uploads/itam/${webcam.imageFileId}.jpg`,
    );
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/jpeg');
    expect(Buffer.from(await image.arrayBuffer())).toEqual(
      await readFile(
        app.paths.database('main/seeds/assets/models/brio-301.jpg'),
      ),
    );
    // Recorded as run, so it is not built again.
    const result = await app.container.resolve(sampleDataToken).run();
    expect(result.executed).not.toContain('itam/demo');
    expect(result.failed).toEqual([]);
  },
  timeLimit(300_000),
);

it(
  'keeps existing and legacy accounts intact through sample generation and cleanup',
  async ({ app, connection, testApp }) => {
    const demo = app.container.resolve(demoServiceToken);
    const users = app.container.resolve(userAdministrationServiceToken);
    const root = await connection.query
      .selectFrom('user')
      .select('id')
      .where('username', '=', DEFAULT_ADMIN_CREDENTIALS.username)
      .executeTakeFirstOrThrow();
    const password = crypto.randomUUID();
    const real = await users.create({
      username: 'daniel',
      name: 'Existing',
      email: 'existing@example.org',
      password,
    });
    const reserved = await users.create({
      username: 'reserved',
      name: 'Reserved',
      email: DEMO_STAFF['en-US'][1]!.email,
      password: crypto.randomUUID(),
    });
    await users.disable(reserved.id);
    const disabled = await users.get(reserved.id);
    const assignments = () =>
      connection.query
        .selectFrom('authorizationPermissionSetAssignments')
        .selectAll()
        .where('subjectId', '=', real.id)
        .execute();
    const before = await assignments();
    const check = async () => {
      expect(await users.get(reserved.id)).toEqual(disabled);
      expect(await users.get(real.id)).toEqual(real);
      expect(await assignments()).toEqual(before);
      await signIn(testApp, { username: 'daniel', password });
    };
    const created = vi.spyOn(
      Object.getPrototypeOf(users) as typeof users,
      'create',
    );
    await demo.generate(String(root.id), 'en-US');
    await check();
    const passwords = created.mock.calls.map(([input]) => input.password);
    expect(new Set(passwords).size).toBe(4);
    for (const value of passwords)
      expect(value.length).toBeGreaterThanOrEqual(32);
    created.mockRestore();
    await connection.query
      .insertInto('demoRecords')
      .values({
        collection: 'accounts',
        recordId: real.id,
        createdAt: new Date(),
      })
      .execute();
    await demo.clear(String(root.id));
    await check();
    expect((await users.list()).total).toBe(3);
  },
  timeLimit(300_000),
);

it(
  'regenerates the development dataset while retaining legacy sample accounts',
  async ({ app, connection }) => {
    const users = app.container.resolve(userAdministrationServiceToken);
    const legacy = await users.create({
      username: 'daniel',
      name: 'Daniel',
      email: DEMO_STAFF['en-US'][0]!.email,
      password: crypto.randomUUID(),
    });
    await connection.query
      .insertInto('demoRecords')
      .values({
        collection: 'accounts',
        recordId: legacy.id,
        createdAt: new Date(),
      })
      .execute();

    await resetData(app, true);

    expect(await users.get(legacy.id)).toEqual(legacy);
    expect(
      await app.container.resolve(demoServiceToken).status(),
    ).toMatchObject({
      generated: true,
      counts: { devices: expect.any(Number) },
    });
    expect(
      await connection.query
        .selectFrom('devices')
        .select('id')
        .executeTakeFirst(),
    ).toBeDefined();
  },
  timeLimit(300_000),
);

it('rolls back the sample user and its credentials when disabling fails', async ({
  app,
  connection,
}) => {
  const users = app.container.resolve(userAdministrationServiceToken);
  const disable = vi
    .spyOn(Object.getPrototypeOf(users) as typeof users, 'disable')
    .mockRejectedValueOnce(new Error('disable failed'));
  try {
    await expect(
      demoAccounts(app.container).create({
        username: 'daniel',
        name: 'Daniel',
        email: 'daniel@example.org',
        password: crypto.randomUUID(),
        permissionSet: 'itam-asset-manager',
      }),
    ).rejects.toThrow('disable failed');
    const [id] = disable.mock.calls[0]!;
    expect(
      await connection.query
        .selectFrom('user')
        .select('id')
        .where('id', '=', id)
        .executeTakeFirst(),
    ).toBeUndefined();
    expect(
      await connection.query
        .selectFrom('account')
        .select('id')
        .where('userId', '=', id)
        .executeTakeFirst(),
    ).toBeUndefined();
  } finally {
    disable.mockRestore();
  }
});
