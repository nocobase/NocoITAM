import { expect } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createStandaloneServer } from '../../server/standalone.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
  },
});

interface DataScope {
  readonly key: string;
  readonly collection: string;
  readonly fields: readonly string[];
  readonly recordAccess: readonly string[];
}

interface Resource {
  readonly id: string;
  readonly dataScopes?: Record<string, readonly DataScope[]>;
}

interface Options {
  readonly sections: readonly {
    readonly subsections: readonly {
      readonly resources: readonly Resource[];
    }[];
  }[];
}

const resourceOf = (options: Options, id: string) =>
  options.sections
    .flatMap((section) => section.subsections)
    .flatMap((subsection) => subsection.resources)
    .find((resource) => resource.id === id);

// ITAM registers its Collections connection-qualified (`main.devices`). The
// rule pages' Custom Filter offers the fields their catalogue lists for that
// name; an empty list left the filter with nothing to choose (2026-12-19).
test('sharing and restriction rules list the fields a Custom Filter on devices can use', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  for (const path of [
    '/authorization/sharingRules/options',
    '/authorization/restrictionRules/options',
  ]) {
    const response = await admin.fetch(path);
    expect(response.status).toBe(200);
    const options = ((await response.json()) as { data: Options }).data;

    const devices = resourceOf(options, 'itam.devices');
    const scopes = Object.values(devices?.dataScopes ?? {}).flat();
    expect(scopes.length).toBeGreaterThan(0);
    for (const scope of scopes) {
      expect(scope.collection).toBe('main.devices');
      expect(scope.fields).toEqual(
        expect.arrayContaining(['deviceNo', 'status']),
      );
      expect(scope.recordAccess).toContain('customFilter');
    }
  }
});

const write = (method: string, body: unknown) => ({
  method,
  headers: {
    'content-type': 'application/json',
    origin: 'http://localhost',
    'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
  },
  body: JSON.stringify(body),
});

// The fields are filled into the rule pages' catalogue only. The full
// catalogue is also narrowed into the options any signed-in person reads to
// scope an API key, and filling it there would list every field name of the
// operations they hold, cost fields included (2026-12-19).
test('an ordinary user’s API key options keep the plugin’s fields after the rule catalogue is read', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const set = await admin.fetch(
    '/authorization/permissionSets',
    write('POST', {
      key: 'device-reserver',
      title: 'Device reserver',
      grants: [
        {
          resource: { type: 'composite', id: 'itam.devices' },
          actions: [
            {
              action: 'reserve',
              policy: { type: 'composite', scopes: { devices: 'allRecords' } },
            },
          ],
        },
      ],
    }),
  );
  expect(set.status).toBe(201);
  const user = await admin.fetch(
    '/users',
    write('POST', {
      name: 'Reserver',
      email: 'reserver@example.test',
      password: 'isolated-test-password',
      roleScopes: { app: ['device-reserver'] },
    }),
  );
  expect(user.status).toBe(201);

  // The administrator reads both rule catalogues first, so the filled
  // readings are cached when the ordinary user asks.
  for (const path of [
    '/authorization/sharingRules/options',
    '/authorization/restrictionRules/options',
  ])
    expect((await admin.fetch(path)).status).toBe(200);

  const person = await signIn(testApp, {
    email: 'reserver@example.test',
    password: 'isolated-test-password',
  });
  expect(
    (await person.fetch('/authorization/sharingRules/options')).status,
  ).toBe(403);
  const response = await person.fetch(
    '/authorization/permissionSets/grantableOptions',
  );
  expect(response.status).toBe(200);
  const options = ((await response.json()) as { data: Options }).data;
  const devices = resourceOf(options, 'itam.devices');
  const scopes = Object.values(devices?.dataScopes ?? {}).flat();
  expect(scopes.length).toBeGreaterThan(0);
  // What the plugin answers for a connection-qualified Collection: no field
  // names. When the plugin starts describing them itself, this and the
  // filling in authorization-options.ts go together.
  for (const scope of scopes) expect(scope.fields).toEqual([]);
});
