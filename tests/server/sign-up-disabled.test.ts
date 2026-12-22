import { expect } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import { createStandaloneServer } from '../../server/standalone.js';

// ITAM's accounts are created by an administrator in User management, so
// password self-registration is off by default (server/config/auth.ts,
// 2026-12-22): the server refuses it and creates no account.
const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
  },
});

test('password self-registration is refused by default', async ({
  testApp,
  connection,
}) => {
  const response = await testApp.request('/auth/sign-up/email', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
    },
    body: JSON.stringify({
      name: 'Signup',
      email: 'signup@example.test',
      password: 'Signup-test-123!',
    }),
  });
  expect(response.status).toBe(400);
  expect((await response.json()).code).toBe('EMAIL_PASSWORD_SIGN_UP_DISABLED');
  const created = await connection.query
    .selectFrom('user')
    .select('id')
    .where('email', '=', 'signup@example.test')
    .execute();
  expect(created).toEqual([]);
});
