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

const send = (
  session: TestSession,
  method: string,
  path: string,
  body: unknown,
) =>
  session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    body: JSON.stringify(body),
  });
const ask = async (session: TestSession, actions: string) => {
  const response = await session.fetch(
    `/itam/settings/permissions?collection=entitlements&actions=${actions}`,
  );
  expect(response.status).toBe(200);
  return response.json();
};

/**
 * A role may update a record and not write every field of it. The pages ask
 * which, so they offer no editor the update would refuse (2026-12-23).
 */
test('the permission check names the fields an update may carry', async ({
  testApp,
}) => {
  const anonymous = await testApp.fetch(
    new Request(
      `http://localhost${testApp.application.publicBasePath}/api/itam/settings/permissions?collection=entitlements&actions=update`,
    ),
  );
  expect(anonymous.status).toBe(401);
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  expect(await ask(admin, 'update')).toEqual({
    data: { update: true },
    meta: { updateFields: '*' },
  });
  const created = await send(admin, 'POST', '/itam/entitlements', {
    kind: 'subscription',
    softwareProductId: 'sp-adobe-creative-cloud',
    name: 'Acme Suite',
    licensingModel: 'perUser',
    billingModel: 'perSeat',
    billingCycle: 'year',
    seatCount: 5,
    unitPrice: 10,
    expiryDate: '2030-01-01',
  });
  const body = await created.json();
  expect(created.status, JSON.stringify(body)).toBe(201);
  const { id } = body.data;

  const account = async (update?: string[]) => {
    const key = `fields-${randomUUID()}`;
    const policy = (fields: string[] | '*') => ({
      type: 'database' as const,
      fields,
      recordAccess: ['allRecords'],
    });
    await testApp.application.container
      .resolve(authorizationToken)
      .permissionSets.create({
        key,
        grants: [
          {
            resource: { type: 'database.collection', id: 'main.entitlements' },
            actions: [
              { action: 'read', policy: policy('*') },
              ...(update ? [{ action: 'update', policy: policy(update) }] : []),
            ],
          },
        ],
      });
    const credentials = {
      email: `${randomUUID()}@example.test`,
      password: randomUUID(),
    };
    const made = await send(admin, 'POST', '/users', {
      name: key,
      ...credentials,
      roleScopes: { app: [key] },
    });
    expect(made.status).toBe(201);
    return signIn(testApp, credentials);
  };

  const editor = await account(['name', 'notes']);
  const answer = await ask(editor, 'read,update');
  expect(answer.data).toEqual({ read: true, update: true });
  expect([...answer.meta.updateFields].toSorted()).toEqual(['name', 'notes']);
  // What the answer says is what the update does.
  const patch = (input: unknown) =>
    send(editor, 'PATCH', `/itam/entitlements/${id}`, input);
  expect((await patch({ notes: 'Renewed by card' })).status).toBe(200);
  expect((await patch({ unitPrice: 12 })).status).toBe(403);

  // Nothing about fields without an update, asked for or held.
  expect(await ask(editor, 'read')).toEqual({ data: { read: true } });
  expect(await ask(await account(), 'read,update')).toEqual({
    data: { read: true, update: false },
  });
});
