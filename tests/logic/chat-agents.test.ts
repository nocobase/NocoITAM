import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { Agent } from '@nocobase/app-plugin-agents/shared/agents';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  provisionChatAgents,
  startingModel,
} from '../../server/providers/itam-agents/chat-agents.js';
import {
  claimMarker,
  readMarker,
} from '../../server/providers/itam-agents/markers.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

/**
 * The models picked for Asset Steward before 2026-12-21 become the plugin's
 * Chat Agents, once. The plugin is stood in for by one that keeps its agents
 * in its table, as far as this reads it.
 */
describe('Asset Steward’s models as Chat Agents', () => {
  let app: TestApp;
  let calls: string[];
  let defaultAgentId: string | null;
  let agents: Agents;
  const list: Agent[] = [];
  const idOf = (key: string) => `chat-${key.replaceAll('/', '-')}`;
  const store = async (key: string, status: string, removed = false) => {
    const slash = key.indexOf('/');
    const chat = {
      modelService: key.slice(0, slash),
      model: key.slice(slash + 1),
      effort: null,
      webSearch: true,
    };
    await app.db.database
      .query()
      .insertInto('agAgents')
      .values({
        id: idOf(key),
        source: 'service',
        modelEntries: [chat],
        deletedAt: removed ? '2026-12-01' : null,
      })
      .execute();
    const agent = {
      id: idOf(key),
      status,
      revision: 1,
      chatRoles: null,
      chat,
    } as unknown as Agent;
    if (!removed) list.push(agent);
    return agent;
  };
  const enabled = () =>
    list.filter((agent) => agent.status === 'enabled').map((agent) => agent.id);
  const pick = (models: string[], defaultModel: string | null) =>
    claimMarker(app.db.database, 'ai-assistant', {
      version: 1,
      enabled: false,
      models,
      defaultModel,
    });
  const run = (created: string[] = []) =>
    provisionChatAgents(agents, app.db.database, created);

  beforeEach(async () => {
    app = await createTestApp({ seeds: true });
    await app.db.database
      .connection()
      .builder.createCollection('agAgents', (c) => {
        c.string('id', { length: 64 }).primary().notNull();
        c.string('source', { length: 32 }).nullable();
        c.json('modelEntries').nullable();
        c.string('deletedAt', { length: 64 }).nullable();
      });
    calls = [];
    list.length = 0;
    defaultAgentId = null;
    agents = {
      models: {
        gateway: {
          catalog: async () => ({
            defaultModel: { modelService: 'cloud', model: 'large' },
            services: [
              {
                name: 'cloud',
                title: 'Cloud',
                models: ['small', 'large', 'org/slashed'].map((value) => ({
                  kind: 'chat',
                  value,
                })),
              },
              {
                name: 'local',
                title: 'Local',
                models: [{ kind: 'chat', value: 'qwen' }],
              },
            ],
          }),
        },
      },
      agents: {
        list: async () => [...list],
        createChatAgents: async (input: {
          modelService: string;
          agents: readonly { model: string }[];
        }) => {
          const key = `${input.modelService}/${input.agents[0]!.model}`;
          calls.push(`create ${key}`);
          return [await store(key, 'enabled')];
        },
        update: async (
          id: string,
          _by: string | null,
          patch: { expectedRevision: number; enabled: boolean },
        ) => {
          const at = list.findIndex((agent) => agent.id === id);
          const agent = list[at]!;
          if (patch.expectedRevision !== agent.revision)
            throw new Error('REVISION_CONFLICT');
          calls.push(`${patch.enabled ? 'enable' : 'disable'} ${id}`);
          list[at] = {
            ...agent,
            status: patch.enabled ? 'enabled' : 'disabled',
            revision: agent.revision + 1,
          };
          return list[at];
        },
      },
      chat: {
        settings: async () => ({ defaultAgentId }),
        updateSettings: async (
          _by: string,
          patch: { defaultAgentId: string },
        ) => {
          if (!enabled().includes(patch.defaultAgentId))
            throw new Error('Not an enabled agent');
          calls.push(`default ${patch.defaultAgentId}`);
          ({ defaultAgentId } = patch);
          return patch;
        },
      },
    } as unknown as Agents;
  });

  afterEach(async () => {
    await app.destroy();
  });

  it('adds, enables and disables them as the models picked say, once', async () => {
    await pick(['cloud/org/slashed', 'cloud/large'], 'cloud/org/slashed');
    await store('cloud/small', 'enabled');
    await store('cloud/large', 'disabled');
    defaultAgentId = 'chat-cloud-small';
    await run();
    expect(enabled().sort()).toEqual([
      'chat-cloud-large',
      'chat-cloud-org-slashed',
    ]);
    // The new default before the one it replaces is disabled.
    expect(calls.slice(-2)).toEqual([
      'default chat-cloud-org-slashed',
      'disable chat-cloud-small',
    ]);
    expect(await startingModel(agents)).toEqual({
      modelService: 'cloud',
      model: 'org/slashed',
    });
    // The switch stays as it was.
    expect(await readMarker(app.db.database, 'ai-assistant')).toMatchObject({
      enabled: false,
    });
    calls = [];
    await run();
    expect(calls).toEqual([]);
  });

  it('takes none picked for every model, leaving those disabled or removed', async () => {
    await store('cloud/small', 'disabled');
    await store('local/qwen', 'enabled', true);
    await run();
    expect(enabled().sort()).toEqual([
      'chat-cloud-large',
      'chat-cloud-org-slashed',
    ]);
    // The system's default chat model, as a conversation started before.
    expect(defaultAgentId).toBe('chat-cloud-large');
  });

  it('keeps the default an administrator set while its model stays', async () => {
    await store('local/qwen', 'enabled');
    defaultAgentId = 'chat-local-qwen';
    await run();
    expect(defaultAgentId).toBe('chat-local-qwen');
  });

  it('afterwards adds only the models of a service the configuration created', async () => {
    await pick(['cloud/large'], null);
    await run();
    calls = [];
    await run(['local']);
    expect(calls).toEqual(['create local/qwen']);
  });
});
