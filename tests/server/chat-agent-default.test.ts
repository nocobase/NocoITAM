// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  signIn,
  DEFAULT_ADMIN_CREDENTIALS,
} from '@nocobase/app-plugin-authentication/testing';
import { createStandaloneServer } from '../../server/standalone.js';

/**
 * A person's default chat agent may be a Chat Agent added from a model
 * service, while one they may not chat with stays refused (2026-12-19). The
 * Agents plugin's preference check took only agents with a coding tool, so
 * every Chat Agent was refused with 403; `patches/` carries the fix.
 */
const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
  },
});

const json = (body: unknown, method = 'POST') => ({
  method,
  headers: {
    'content-type': 'application/json',
    origin: 'http://localhost',
    'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
  },
  body: JSON.stringify(body),
});

test('a Chat Agent is saved as the default only for someone who may chat with it', async ({
  testApp,
  connection,
}) => {
  const now = new Date().toISOString();
  // A Chat Agent as adding a model to a model service stores it.
  const chatAgent = async (
    id: string,
    model: string,
    extra: Record<string, unknown> = {},
  ) =>
    connection.repository('agAgents').createOne({
      values: {
        id,
        name: `Service · ${model}`,
        description: null,
        nameText: null,
        descriptionText: null,
        avatar: null,
        type: 'online',
        source: 'service',
        status: 'enabled',
        tool: null,
        model,
        modelEntries: [
          { modelService: 'service', model, effort: null, webSearch: true },
        ],
        instructions: null,
        runnerIds: [],
        actions: [],
        access: 'everyone',
        ownerUserId: 'system',
        maxConcurrentRuns: 1,
        maxAttempts: 1,
        toolPolicy: null,
        lastReportedAt: null,
        lastClaimAt: null,
        archivedAt: null,
        deletedAt: null,
        revision: 1,
        createdAt: now,
        updatedAt: now,
        ...extra,
      },
    });
  await chatAgent('chat-open', 'open-model');
  await chatAgent('chat-limited', 'limited-model', {
    chatRoles: ['nobody-has-this-role'],
  });
  await chatAgent('chat-disabled', 'disabled-model', { status: 'disabled' });

  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const created = await admin.fetch(
    '/users',
    json({
      name: 'chatcase',
      username: 'chatcase',
      email: 'chatcase@example.test',
      password: 'Member-test-123!',
    }),
  );
  expect(created.status).toBe(201);
  const person = await signIn(testApp, {
    username: 'chatcase',
    password: 'Member-test-123!',
  });
  const choose = (defaultAgentId: string) =>
    person.fetch('/agents/chatPreferences', json({ defaultAgentId }, 'PATCH'));

  const saved = await choose('chat-open');
  expect(saved.status).toBe(200);
  expect((await saved.json()).data.defaultAgentId).toBe('chat-open');
  const reread = await person.fetch('/agents/chatPreferences');
  expect((await reread.json()).data.defaultAgentId).toBe('chat-open');

  // Limited to a role the person lacks, or disabled: still refused.
  expect((await choose('chat-limited')).status).toBe(403);
  expect((await choose('chat-disabled')).status).toBe(403);
  const kept = await person.fetch('/agents/chatPreferences');
  expect((await kept.json()).data.defaultAgentId).toBe('chat-open');
});
