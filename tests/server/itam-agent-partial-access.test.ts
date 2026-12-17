// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { createAppTest, type TestApp } from '@nocobase/app-testing/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
  type TestSession,
} from '@nocobase/app-plugin-authentication/testing';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { createStandaloneServer } from '../../server/standalone.js';
import { SEARCHABLE_COLLECTIONS } from '../../server/providers/itam-agents/reads.js';
import { ITAM_WORK_GUIDE } from '../../server/providers/itam-agents/skill.js';

/**
 * Asset Steward's reads and the 完善 readings for a person who holds only
 * part of what they touch (2026-12-17): a related Collection the person
 * may not read is left out instead of refusing the whole read, and a
 * manufacturer may be completed with either its create or its update grant.
 */
const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: randomUUID() },
  },
});

const post = (session: TestSession, path: string, body: unknown) =>
  session.fetch(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    body: JSON.stringify(body),
  });

/**
 * A person whose only role grants these actions on these Collections, on
 * their id and name.
 */
async function signInWith(
  testApp: TestApp,
  admin: TestSession,
  grants: Record<string, string[]>,
) {
  const key = 'partial-' + randomUUID();
  await testApp.application.container
    .resolve(authorizationToken)
    .permissionSets.create({
      key,
      grants: Object.entries(grants).map(([name, actions]) => ({
        resource: { type: 'database.collection', id: 'main.' + name },
        actions: actions.map((action) => ({
          action,
          policy: {
            type: 'database',
            fields: ['id', 'name'],
            recordAccess: ['allRecords'],
          },
        })),
      })),
    });
  const email = key + '@example.test';
  const password = randomUUID();
  const created = await post(admin, '/users', {
    name: key,
    email,
    password,
    roleScopes: { app: [key] },
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { email, password });
}

test('the collections the work guide names are the ones the search takes', () => {
  const line = ITAM_WORK_GUIDE.split('\n').find((text) =>
    text.includes('Collections: '),
  );
  const named = line!
    .slice(line!.indexOf('Collections: ') + 'Collections: '.length)
    .replace(/\.$/, '')
    .split(', ');
  expect(named).toContain('auditTasks');
  for (const collection of named)
    expect(SEARCHABLE_COLLECTIONS).toContain(collection);
});

test('a person record and a model match leave out what the reader may not read', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const person = await post(admin, '/itam/master/people', {
    name: 'Partial Reader Subject',
    departmentId: 'dept-it',
  });
  expect(person.status).toBe(201);
  const {
    data: { id },
  } = (await person.json()) as { data: { id: string } };
  const model = await post(admin, '/itam/master/models', {
    name: 'Zephyr Book 14',
    categoryId: 'cat-laptop',
    manufacturerId: 'mfr-apple',
  });
  expect(model.status).toBe(201);

  const reader = await signInWith(testApp, admin, {
    people: ['read'],
    models: ['read'],
  });
  const record = await reader.fetch(`/assistant/records/people/${id}`);
  expect(record.status).toBe(200);
  const { data } = (await record.json()) as {
    data: { record: { name: string }; related: Record<string, unknown> };
  };
  expect(data.record.name).toBe('Partial Reader Subject');
  expect(data.related).not.toHaveProperty('devices');

  const match = await reader.fetch('/assistant/models/match?text=Zephyr');
  expect(match.status).toBe(200);
  const matched = ((await match.json()) as { data: Record<string, unknown> })
    .data;
  expect(matched.models).toEqual([
    expect.objectContaining({ name: 'Zephyr Book 14' }),
  ]);
  expect(matched).not.toHaveProperty('categories');
  expect(matched).not.toHaveProperty('softwareProducts');

  // The record itself still needs its own read.
  const modelsOnly = await signInWith(testApp, admin, { models: ['read'] });
  expect(
    (await modelsOnly.fetch(`/assistant/records/people/${id}`)).status,
  ).toBe(403);
});

test('completing a manufacturer takes its create or its update grant', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const read = (session: TestSession) =>
    post(session, '/itam/ai/read', {
      task: 'manufacturer',
      material: 'Lenovo',
    });

  for (const action of ['create', 'update']) {
    const session = await signInWith(testApp, admin, {
      manufacturers: ['read', action],
    });
    const response = await read(session);
    // Admitted: without a model configured the reading itself is unavailable.
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ rule: 'AI_UNAVAILABLE' });
  }
  const neither = await signInWith(testApp, admin, {
    manufacturers: ['read'],
  });
  expect((await read(neither)).status).toBe(403);
});
