// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import {
  signIn,
  DEFAULT_ADMIN_CREDENTIALS,
  type TestSession,
} from '@nocobase/app-plugin-authentication/testing';

import { VIEW_ACTION } from '../../server/providers/itam-agents/actions.js';
import { createStandaloneServer } from '../../server/standalone.js';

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
  },
});

const RUN_HEADER = 'x-nocobase-run-token';

interface Manifest {
  readonly commands: readonly { readonly id: string }[];
}

const write = (session: TestSession, path: string, body: unknown) =>
  session.fetch(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    body: JSON.stringify(body),
  });

test('an agent run reads the opened ITAM records and nothing else', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);

  // Two runs for the administrator: one whose agent reads, one whose agent
  // was configured without reading.
  const agents: Record<string, readonly string[]> = {
    reading: [VIEW_ACTION],
    'not-reading': [],
  };
  app.container
    .resolve(authenticationToken)
    .addCredentialResolver((headers) => {
      const token = headers.get(RUN_HEADER);
      if (!token?.startsWith('itam-test-')) return Promise.resolve(undefined);
      const name = token.slice('itam-test-'.length);
      const agent = { id: `agent-${name}`, name, actions: agents[name] ?? [] };
      return Promise.resolve({
        type: 'run',
        id: `run-${name}`,
        userId: admin.user.id,
        scheme: 'runToken',
        data: {
          run: {
            run: {
              id: `run-${name}`,
              agentId: agent.id,
              actorUserId: admin.user.id,
            },
          },
          agent,
        },
      });
    });
  const asRun = (name: string, path: string, init: RequestInit = {}) =>
    testApp.fetch(
      new Request(`http://localhost${testApp.publicBasePath}/api${path}`, {
        ...init,
        headers: {
          ...(init.headers as Record<string, string>),
          [RUN_HEADER]: `itam-test-${name}`,
        },
      }),
    );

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

  // A GET that stays closed is refused the same way.
  const settings = await asRun('reading', '/itam/settings');
  expect(settings.status).toBe(403);
  expect(
    ((await settings.json()) as { error: { reason: string } }).error.reason,
  ).toBe('CREDENTIAL_NOT_ACCEPTED');

  // An agent configured without reading may not read, whoever woke it.
  const refused = await asRun('not-reading', '/itam/devices');
  expect(refused.status).toBe(403);
  expect(
    ((await refused.json()) as { error: { reason: string } }).error.reason,
  ).toBe('ACTION_NOT_ALLOWED');
});

test('the record reads are offered to whoever may read their Collection', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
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
    await offered(await create('itsupport', ['member', 'itam-it-support'])),
  ).toEqual(expect.arrayContaining(['devices:list', 'stock:list']));
  // A member reads no ITAM Collection, and is offered none of their reads.
  const member = await offered(await create('plainmember', ['member']));
  expect(member).not.toContain('devices:list');
  expect(member).not.toContain('stock:list');
});
