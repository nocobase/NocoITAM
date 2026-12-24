// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { expect, onTestFinished } from 'vitest';
import { cliRoute, describeRoute } from '@nocobase/app-server/router';
import { RUN_SELF_ACTION } from '@nocobase/app-plugin-agents/server/tokens';
import { createAppTest, type TestApp } from '@nocobase/app-testing/server';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { scopedApiKeysToken } from '@nocobase/app-plugin-api-keys/server';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import {
  signIn,
  DEFAULT_ADMIN_CREDENTIALS,
  type TestSession,
} from '@nocobase/app-plugin-authentication/testing';

import {
  PLAN_ACTION,
  VIEW_ACTION,
} from '../../server/providers/itam-agents/actions.js';
import { createStandaloneServer } from '../../server/standalone.js';
import { readerFor } from '../../server/providers/itam-agents/reads.js';
import { agentCommandRoutes } from '../../server/routes/itam/agent-commands.js';

/**
 * The record reads of /api/itam open to an agent's run (2026-12-11): a run
 * token reads a list and a record, is offered their commands, and is refused
 * every other route — a write and a closed read at credential admission
 * (403 CREDENTIAL_NOT_ACCEPTED), a read its agent does not hold by ITAM's
 * own check (403 ACTION_NOT_ALLOWED).
 *
 * A run token is minted when a runner claims a run, which this test has no
 * runner for, so a credential resolver issues one of the same kind: the
 * `run` credential under the `runToken` scheme, carrying the run and its
 * agent as the Agents plugin's resolver does. Admission, the run's identity
 * and the command manifest are then the application's own.
 */
const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    // Off by default for people outside a run, whose command list is read below.
    agents: { cli: { enabled: true } },
  },
});

const RUN_HEADER = 'x-nocobase-run-token';

interface Manifest {
  readonly commands: readonly { readonly id: string }[];
}

const post = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    origin: 'http://localhost',
    'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
  },
  body: JSON.stringify(body),
});
const write = (session: TestSession, path: string, body: unknown) =>
  session.fetch(path, post(body));

const proposal = {
  title: 'Add a location',
  steps: [
    {
      op: 'create_record',
      params: {
        collection: 'locations',
        input: { name: 'Proposed room', type: 'room' },
      },
    },
  ],
};

function runRequests(testApp: TestApp, userId: string) {
  const agents: Record<string, readonly string[]> = {
    reading: [VIEW_ACTION, PLAN_ACTION],
    'not-reading': [],
    'plans-only': [PLAN_ACTION],
    'read-only': [VIEW_ACTION],
  };
  const release = testApp.application.container
    .resolve(authenticationToken)
    .addCredentialResolver((headers) => {
      const token = headers.get(RUN_HEADER);
      if (!token?.startsWith('itam-test-')) return Promise.resolve(undefined);
      const name = token.slice('itam-test-'.length);
      const agent = { id: `agent-${name}`, name, actions: agents[name] ?? [] };
      return Promise.resolve({
        type: 'run',
        id: `run-${name}`,
        userId,
        scheme: 'runToken',
        data: {
          run: {
            run: {
              id: `run-${name}`,
              agentId: agent.id,
              actorUserId: userId,
            },
          },
          agent,
        },
      });
    });
  onTestFinished(release);
  return (name: string, path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set(RUN_HEADER, `itam-test-${name}`);
    return testApp.request(path, { ...init, headers });
  };
}

test('an agent run reads records and proposes plans only with the corresponding actions', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const asRun = runRequests(testApp, admin.user.id);

  const created = await write(admin, '/itam/master/locations', {
    name: 'Server room',
    type: 'room',
  });
  expect(created.status).toBe(201);
  const location = ((await created.json()) as { data: { id: string } }).data;

  // The command line offers the run the opened reads, and none of the writes.
  const manifest = await asRun('reading', '/cli/manifest');
  expect(manifest.status).toBe(200);
  const ids = ((await manifest.json()) as { data: Manifest }).data.commands.map(
    (command) => command.id,
  );
  expect(ids).toEqual(
    expect.arrayContaining([
      'devices:list',
      'devices:get',
      'master:list',
      'master:get',
      'purchase-orders:lines',
    ]),
  );
  expect(
    ids.some((id) => id.startsWith('devices:') && id.endsWith('assign')),
  ).toBe(false);

  // It lists and reads a known record.
  const list = await asRun('reading', '/itam/master/locations');
  expect(list.status).toBe(200);
  expect(
    ((await list.json()) as { data: { id: string }[] }).data.map(
      (row) => row.id,
    ),
  ).toContain(location.id);
  const read = await asRun('reading', `/itam/master/locations/${location.id}`);
  expect(read.status).toBe(200);
  expect(((await read.json()) as { data: { name: string } }).data.name).toBe(
    'Server room',
  );
  expect((await asRun('reading', '/itam/devices')).status).toBe(200);
  const command = `/assistant/records/locations/${location.id}`;
  expect(await (await asRun('reading', command)).json()).toMatchObject({
    data: { record: { name: 'Server room' } },
  });
  expect((await asRun('not-reading', command)).status).toBe(403);
  const proposed = await asRun('reading', '/assistant/plans', post(proposal));
  expect(proposed.status).toBe(201);
  const { data: plan } = (await proposed.json()) as {
    data: { id: string; status: string };
  };
  expect(plan.status).toBe('pending');
  for (const decision of ['execute', 'void']) {
    const response = await asRun(
      'reading',
      `/assistant/plans/${plan.id}/${decision}`,
      {
        method: 'POST',
      },
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: { reason: 'CREDENTIAL_NOT_ACCEPTED' },
    });
  }

  // A write with the same credential stops at admission, and changes nothing.
  const update = await asRun(
    'reading',
    `/itam/master/locations/${location.id}`,
    {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost',
      },
      body: JSON.stringify({ name: 'Renamed by an agent' }),
    },
  );
  expect(update.status).toBe(403);
  expect(
    ((await update.json()) as { error: { reason: string } }).error.reason,
  ).toBe('CREDENTIAL_NOT_ACCEPTED');
  const after = await admin.fetch(`/itam/master/locations/${location.id}`);
  expect(((await after.json()) as { data: { name: string } }).data.name).toBe(
    'Server room',
  );

  // A person's directory and settings stay closed to runs.
  for (const path of [
    '/itam/settings',
    '/itam/settings/permissions?collection=devices&actions=read',
    '/itam/users',
    '/itam/users/repair-owners',
    '/itam/users/approvers?filter[subject]=disposal',
    `/itam/users/${admin.user.id}`,
    `/itam/users/repair-owners/${admin.user.id}`,
    `/itam/users/approvers/${admin.user.id}`,
  ]) {
    const response = await asRun('reading', path);
    expect({ path, status: response.status }).toEqual({ path, status: 403 });
    expect(await response.json()).toMatchObject({
      error: { reason: 'CREDENTIAL_NOT_ACCEPTED' },
    });
  }

  // An agent configured without reading may not read, whoever woke it.
  const refused = await asRun('not-reading', '/itam/devices');
  expect(refused.status).toBe(403);
  expect(
    ((await refused.json()) as { error: { reason: string } }).error.reason,
  ).toBe('ACTION_NOT_ALLOWED');
});

test('assistant commands require sign-in and the specific run action', async ({
  testApp,
  request,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const asRun = runRequests(testApp, admin.user.id);
  const person = await write(admin, '/itam/master/people', {
    name: 'New joiner',
    departmentId: 'dept-it',
  });
  expect(person.status).toBe(201);
  const {
    data: { id },
  } = (await person.json()) as { data: { id: string } };
  const proposed = await write(admin, '/assistant/plans', proposal);
  expect(proposed.status).toBe(201);
  const { data: plan } = (await proposed.json()) as {
    data: { id: string; revision: number };
  };

  const commands: [string, string, unknown?][] = [
    [VIEW_ACTION, 'context'],
    [VIEW_ACTION, 'search', { collection: 'people' }],
    [VIEW_ACTION, `records/people/${id}`],
    [VIEW_ACTION, 'stats', { devicesBy: 'status' }],
    [VIEW_ACTION, 'availability', { stockName: 'Cable' }],
    [VIEW_ACTION, 'models/match?text=laptop'],
    [VIEW_ACTION, `onboarding/${id}`],
    [VIEW_ACTION, 'device-sync/review?view=checks'],
    [PLAN_ACTION, 'plans/ops'],
    [PLAN_ACTION, 'plans', proposal],
    [PLAN_ACTION, 'plans'],
    [PLAN_ACTION, `plans/${plan.id}`],
  ];
  for (const [action, suffix, body] of commands) {
    const path = `/assistant/${suffix}`;
    const init = body ? post(body) : {};
    const anonymous = await request(path, init);
    expect({ path, status: anonymous.status }).toEqual({ path, status: 401 });
    const denied = await asRun(
      action === VIEW_ACTION ? 'plans-only' : 'read-only',
      path,
      init,
    );
    expect({ path, status: denied.status }).toEqual({ path, status: 403 });
    expect(await denied.json()).toMatchObject({
      error: { reason: 'ACTION_NOT_ALLOWED', metadata: { action } },
    });
    const permitted = await asRun(
      action === VIEW_ACTION ? 'read-only' : 'plans-only',
      path,
      init,
    );
    expect({ path, status: permitted.status }).toEqual({
      path,
      status: body && suffix === 'plans' ? 201 : 200,
    });
    expect(await permitted.json()).toHaveProperty('data');
  }

  for (const decision of ['execute', 'void']) {
    const response = await request(
      `/assistant/plans/${plan.id}/${decision}`,
      post({ revision: plan.revision }),
    );
    expect(response.status).toBe(401);
  }
});

test('runs must propose a plan even when granted a non-read action', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  runRequests(testApp, admin.user.id);
  // Published commands only read or propose plans. Give a fresh copy of the
  // router a test-only command with the non-read action every run holds.
  const router = await agentCommandRoutes.createRouter(testApp.application);
  router.post(
    '/assistant/test-write',
    describeRoute({
      summary: 'Test direct write',
      security: [{ runToken: [] }],
      ...cliRoute({ action: RUN_SELF_ACTION }),
      responses: { '200': { description: 'Unexpected write' } },
    }),
    (context) => context.json({ data: true }),
  );
  const response = await router.request('/assistant/test-write', {
    method: 'POST',
    headers: { [RUN_HEADER]: 'itam-test-read-only' },
  });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    error: {
      status: 'FAILED_PRECONDITION',
      reason: 'PLAN_REQUIRED',
      metadata: { action: RUN_SELF_ACTION },
    },
  });
});

test('assistant commands keep a team member’s API key within its read scope', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const username = 'assistantmember';
  const password = `Member-${randomUUID()}!`;
  const created = await write(admin, '/users', {
    name: username,
    username,
    email: `${username}@example.test`,
    password,
    roleScopes: { app: ['member'] },
  });
  expect(created.status).toBe(201);
  const member = await signIn(testApp, { username, password });
  const userId = member.user.id;
  expect(
    await readerFor(app.container, userId).scope.may('locations', 'read'),
  ).toBeUndefined();
  const authz = app.container.resolve(authorizationToken);
  const team = { type: 'test.team', id: 'asset-managers' };
  const release = authz.subjects.add(team.type, {
    resolveFor: async (principal) => (principal.id === userId ? [team.id] : []),
    filterActive: async (ids) => ids,
  });
  const assignment = await authz.permissionSets.assign({
    subject: team,
    permissionSet: 'itam-asset-manager',
  });
  try {
    const location = await write(admin, '/itam/master/locations', {
      name: 'Key test room',
      type: 'room',
    });
    expect(location.status).toBe(201);
    const {
      data: { id },
    } = (await location.json()) as { data: { id: string } };
    const keys = app.container.resolve(scopedApiKeysToken);
    const { secret } = await keys.create(
      userId,
      {
        name: 'Locations only',
        permissions: {
          grants: [
            {
              resource: { type: 'database.collection', id: 'main.locations' },
              actions: [{ action: 'read' }],
            },
          ],
        },
      },
      await keys.identityOf(admin.user.id),
    );
    const base = `http://localhost${testApp.publicBasePath}/api/assistant`;
    const asKey = (path: string, body?: unknown) =>
      testApp.fetch(
        new Request(`${base}/${path}`, {
          method: body ? 'POST' : 'GET',
          headers: {
            'x-api-key': secret,
            'content-type': 'application/json',
            origin: 'http://localhost',
            'Idempotency-Key': randomUUID(),
          },
          body: JSON.stringify(body),
        }),
      );
    const pathToRecord = `records/locations/${id}`;
    const anonymous = await testApp.fetch(
      new Request(`${base}/${pathToRecord}`),
    );
    expect(anonymous.status).toBe(401);
    const record = await asKey(pathToRecord);
    expect(await record.json()).toMatchObject({
      data: { record: { name: 'Key test room' }, history: [], related: {} },
    });
    const found = await asKey('search', { collection: 'locations', ids: [id] });
    expect(await found.json()).toMatchObject({ data: { rows: [{ id }] } });
    expect(
      (await write(member, '/assistant/search', { collection: 'devices' }))
        .status,
    ).toBe(200);
    expect((await asKey('search', { collection: 'devices' })).status).toBe(403);
    expect((await asKey('records/devices/unknown')).status).toBe(403);

    for (const path of [
      'context',
      'onboarding/unknown',
      'device-sync/review',
    ]) {
      expect((await asKey(path)).status).toBe(403);
    }
    expect((await asKey('stats', { report: 'repairs' })).status).toBe(403);

    const proposed = await write(member, '/assistant/plans', proposal);
    expect(proposed.status).toBe(201);
    const { data: plan } = (await proposed.json()) as {
      data: { id: string; revision: number };
    };
    expect(plan).toMatchObject({
      status: 'pending',
      steps: [{ status: 'pending' }],
    });
    const path = `plans/${plan.id}`;
    for (const decision of ['execute', 'void']) {
      const denied = await asKey(`${path}/${decision}`, {
        revision: plan.revision,
      });
      expect(denied.status).toBe(403);
      expect(await denied.json()).toMatchObject({
        error: { reason: 'SCOPED_KEY_FORBIDDEN' },
      });
      expect(await (await member.fetch(`/assistant/${path}`)).json()).toEqual({
        data: plan,
      });
    }
    expect((await asKey('plans', proposal)).status).toBe(403);
    expect((await asKey('plans')).status).toBe(403);
    expect((await asKey(path)).status).toBe(403);
    expect(
      await readerFor(app.container, userId).get('locations', id),
    ).toMatchObject({ id });
  } finally {
    await authz.permissionSets.revoke(assignment.id);
    release();
  }
});

test('the record reads are offered to whoever may read their Collection', async ({
  testApp,
  app,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  // Using the command line is a grant of its own, held by no role.
  await app.container.resolve(authorizationToken).permissionSets.create({
    key: 'cli-user',
    grants: [
      {
        resource: { type: 'resource', id: 'agents.cli' },
        actions: [{ action: 'use' }],
      },
    ],
  });
  const create = async (name: string, roles: string[]) => {
    const response = await write(admin, '/users', {
      name,
      username: name,
      email: `${name}@example.test`,
      password: 'Member-test-123!',
      roleScopes: { app: roles },
    });
    expect(response.status).toBe(201);
    return signIn(testApp, { username: name, password: 'Member-test-123!' });
  };
  const offered = async (session: TestSession) => {
    const response = await session.fetch('/cli/manifest');
    expect(response.status).toBe(200);
    return ((await response.json()) as { data: Manifest }).data.commands.map(
      (command) => command.id,
    );
  };

  // IT Support reads devices under a grant with field sets — a conditional
  // decision, which `can()` would have called a refusal.
  expect(
    await offered(
      await create('itsupport', ['member', 'cli-user', 'itam-it-support']),
    ),
  ).toEqual(expect.arrayContaining(['devices:list', 'stock:list']));
  // A member reads no ITAM Collection, and is offered none of their reads.
  const member = await offered(
    await create('plainmember', ['member', 'cli-user']),
  );
  expect(member).not.toContain('devices:list');
  expect(member).not.toContain('stock:list');
});
