// @vitest-environment node
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';

import { itamMessages } from '../../server/providers/itam/notification-messages.js';
import { itamNotifierToken } from '../../server/providers/itam/notifier.js';
import { createStandaloneServer } from '../../server/standalone.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    notification: { channels: { 'in-app': { type: 'in-app' } } },
  },
});

// The templates page counts a send under the template it names; ITAM's named
// none and every row read 0 (2026-12-23).
test('counts what ITAM sends under its template', async ({ testApp, app }) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const session = (await (await admin.fetch('/auth/get-session')).json()) as {
    user: { id: string };
  };
  const counts = async () => {
    const response = await admin.fetch('/notifications/kinds?search=itam');
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: { id: string; sentLast7Days: number }[];
    };
    return Object.fromEntries(
      body.data
        .filter(({ sentLast7Days }) => sentLast7Days > 0)
        .map(({ id, sentLast7Days }) => [id, sentLast7Days]),
    );
  };
  expect(await counts()).toEqual({});

  const notifier = app.container.resolve(itamNotifierToken);
  const requested = {
    key: 'order-1:submit',
    to: [session.user.id],
    ...itamMessages.approvalRequested({
      subject: 'purchase',
      title: 'PO-000123',
    }),
  };
  await notifier.deliver(requested);
  // Repeated, it reaches nobody twice.
  await notifier.deliver(requested);
  await notifier.deliver({
    key: 'audit-1:start',
    to: [session.user.id],
    ...itamMessages.auditStarted({ name: 'Year end', date: '2026-01-31' }),
  });
  expect(await counts()).toEqual({
    'itam.purchase-requested': 1,
    'itam.audit-started': 1,
  });

  // A send from before templates were named keeps its key and its old
  // fingerprint: repeating it neither fails nor tells anyone again.
  const query = app.container.resolve(databaseManagerToken).query();
  await query
    .updateTable('notificationDispatches')
    .set({ kind: null, requestFingerprint: 'v2:before' })
    .where(
      'idempotencyKey',
      '=',
      `itam:order-1:submit:${session.user.id}:in-app`,
    )
    .execute();
  await notifier.deliver(requested);
  expect(await counts()).toEqual({ 'itam.audit-started': 1 });
});
