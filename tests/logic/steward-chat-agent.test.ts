import type { Agent } from '@nocobase/app-plugin-agents/shared/agents';
import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import { expect, it } from 'vitest';

import { ensureStewardChatAgent } from '../../server/providers/itam-agents/assistant.js';

/**
 * Asset Steward as a Chat Agent (2026-12-11): the Chat Agent of the default
 * chat model, added when missing, named and made the team's default.
 */
function fakeAgents(initial: readonly Partial<Agent>[]) {
  const agents = initial.map((agent) => ({ ...agent }) as Agent);
  const calls: string[] = [];
  let defaultAgentId: string | null = null;
  const fake = {
    models: {
      services: {
        list: async () => [
          {
            name: 'deepseek',
            enabled: true,
            models: [{ kind: 'chat', value: 'deepseek-flash' }],
          },
          {
            name: 'ollama',
            enabled: true,
            models: [{ kind: 'chat', value: 'qwen' }],
          },
        ],
        defaults: async () => ({
          effectiveChat: { modelService: 'ollama', model: 'qwen' },
        }),
      },
    },
    agents: {
      list: async () => agents,
      createChatAgents: async (input: {
        modelService: string;
        agents: readonly { model: string }[];
      }) => {
        calls.push(`create ${input.modelService}/${input.agents[0]?.model}`);
        agents.push({
          id: 'chat-new',
          name: 'Ollama · qwen',
          status: 'enabled',
          revision: 1,
          chat: {
            modelService: input.modelService,
            model: input.agents[0]?.model ?? '',
            effort: null,
            webSearch: false,
          },
        } as Agent);
        return [];
      },
      update: async (
        id: string,
        _by: string,
        patch: {
          name: string;
          description: string;
          enabled: boolean;
          expectedRevision: number;
        },
      ) => {
        calls.push(`update ${id} ${patch.name} r${patch.expectedRevision}`);
        const agent = agents.find((item) => item.id === id) as Agent;
        Object.assign(agent, {
          name: patch.name,
          description: patch.description,
          status: 'enabled',
          revision: agent.revision + 1,
        });
        return agent;
      },
    },
    chat: {
      updateSettings: async (
        _by: string,
        patch: { defaultAgentId: string },
      ) => {
        defaultAgentId = patch.defaultAgentId;
        return patch;
      },
    },
  };
  return {
    agents: fake as unknown as Agents,
    calls,
    defaultAgentId: () => defaultAgentId,
  };
}

it('adds the default chat model’s Chat Agent, names it and makes it the default', async () => {
  const fake = fakeAgents([]);
  await expect(
    ensureStewardChatAgent(
      fake.agents,
      { name: '资产管家', description: '查台账' },
      'mia',
    ),
  ).resolves.toEqual({ modelService: 'ollama', model: 'qwen' });
  expect(fake.calls).toEqual([
    'create ollama/qwen',
    'update chat-new 资产管家 r1',
  ]);
  expect(fake.defaultAgentId()).toBe('chat-new');
});

it('renames and enables the one there, and leaves a named one as it is', async () => {
  const steward = { name: 'Asset Steward', description: 'Looks things up' };
  const there = {
    id: 'chat-qwen',
    name: 'Ollama · qwen',
    description: null,
    status: 'disabled' as const,
    revision: 4,
    chat: {
      modelService: 'ollama',
      model: 'qwen',
      effort: null,
      webSearch: false,
    },
  };
  const fake = fakeAgents([there]);
  await ensureStewardChatAgent(fake.agents, steward, 'mia');
  expect(fake.calls).toEqual(['update chat-qwen Asset Steward r4']);
  expect(fake.defaultAgentId()).toBe('chat-qwen');

  const named = fakeAgents([
    {
      ...there,
      ...steward,
      status: 'enabled' as const,
    },
  ]);
  await ensureStewardChatAgent(named.agents, steward, 'mia');
  expect(named.calls).toEqual([]);
  expect(named.defaultAgentId()).toBe('chat-qwen');
});
