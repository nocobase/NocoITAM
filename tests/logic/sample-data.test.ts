// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { expect } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { sampleDataToken } from '@nocobase/app-server/sample-data';
import { createStandaloneServer } from '../../server/standalone.js';
import {
  demoAccountsIn,
  demoServiceToken,
} from '../../server/providers/itam/demo.js';
import { timeLimit } from '../support/test-database.js';

// ITAM's sample data goes through NocoBase's sample data service
// (server/providers/itam-sample-data.ts): a start with sample data enabled
// builds the demo story once, as the initial administrator, with the
// generator the Demo Mode dataset shares (2026-12-09, as NocoCRM).
const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    secrets: { keys: [{ version: 1, key: 'a'.repeat(64) }] },
    notification: { channels: { 'in-app': { provider: 'in-app' } } },
  },
});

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
