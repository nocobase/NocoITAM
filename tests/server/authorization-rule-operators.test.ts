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

const send = async (
  session: TestSession,
  method: string,
  path: string,
  body?: unknown,
) => {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await response.text());
  return response;
};

/**
 * What an administrator sets up under Data rules reaches the lists: the
 * records a rule names, and the conditions of a Custom Filter. Both used
 * operators the lists did not know, and answered 500 (2026-12-25).
 */
test('a restricted person sees the records their rule allows and no others', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const ids: Record<string, string> = {};
  for (const name of ['Acme North', 'Acme South', 'Globex']) {
    const response = await send(admin, 'POST', '/itam/master/vendors', {
      name,
      types: ['equipment'],
    });
    ids[name] = ((await response.json()) as { data: { id: string } }).data.id;
  }

  const role = `vendors-${randomUUID()}`;
  await testApp.application.container
    .resolve(authorizationToken)
    .permissionSets.create({
      key: role,
      grants: [
        {
          resource: { type: 'database.collection', id: 'main.vendors' },
          actions: [
            {
              action: 'read',
              policy: {
                type: 'database',
                fields: '*',
                recordAccess: ['allRecords'],
              },
            },
          ],
        },
      ],
    });
  const credentials = {
    email: `${randomUUID()}@example.test`,
    password: randomUUID(),
  };
  const made = await send(admin, 'POST', '/users', {
    name: role,
    ...credentials,
    roleScopes: { app: [role] },
  });
  const user = ((await made.json()) as { data: { id: string } }).data;
  const person = await signIn(testApp, credentials);

  const list = async (): Promise<string[]> => {
    const response = await person.fetch('/itam/master/vendors?pageSize=200');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { data: { name: string }[] };
    return body.data
      .map((row) => row.name)
      .filter((name) => name in ids)
      .toSorted();
  };
  const status = async (name: string) =>
    (await person.fetch(`/itam/master/vendors/${ids[name]}`)).status;

  expect(await list()).toEqual(['Acme North', 'Acme South', 'Globex']);

  const restrict = async (selection: unknown) => {
    const key = `only-${randomUUID()}`;
    await send(admin, 'POST', '/authorization/restrictionRules', {
      key,
      resource: { type: 'database.collection', id: 'main.vendors' },
      actions: [{ action: 'read', selection }],
      subjects: [{ type: 'user', id: user.id }],
    });
    return () =>
      send(admin, 'DELETE', `/authorization/restrictionRules/${key}`);
  };

  const liftRecords = await restrict({
    type: 'records',
    ids: [ids['Acme South'], ids.Globex],
  });
  expect(await list()).toEqual(['Acme South', 'Globex']);
  expect(await status('Globex')).toBe(200);
  expect(await status('Acme North')).toBe(404);
  await liftRecords();

  const liftFilter = await restrict({
    type: 'recordAccess',
    key: 'customFilter',
    params: {
      filter: {
        kind: 'group',
        logic: 'and',
        items: [
          {
            kind: 'condition',
            path: ['name'],
            operator: '$startsWith',
            value: 'Acme',
          },
          {
            kind: 'condition',
            path: ['name'],
            operator: '$notIncludes',
            value: 'South',
          },
        ],
      },
    },
  });
  expect(await list()).toEqual(['Acme North']);
  expect(await status('Acme South')).toBe(404);
  await liftFilter();

  expect(await list()).toEqual(['Acme North', 'Acme South', 'Globex']);
});
