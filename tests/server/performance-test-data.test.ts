import { expect } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createStandaloneServer } from '../../server/standalone.js';

const origin = 'http://127.0.0.1:13998';
const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  server: { env: { APP_TEST_DATA: 'perf' } },
  config: {
    database: { connections: { main: { filename: ':memory:' } } },
    app: { publicOrigin: origin },
    auth: {
      secret: 'test-auth-secret-at-least-32-characters',
      trustedOrigins: [origin, 'http://localhost'],
    },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

test('loads performance fixtures on an isolated database', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  expect((await admin.fetch('/itam/devices')).status).toBe(200);
});
