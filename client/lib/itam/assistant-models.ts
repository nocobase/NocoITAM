import {
  agentsQueryClient,
  useSetting,
} from '@nocobase/app-plugin-agents/client/chat';
import {
  newChatAgent,
  type Agent,
} from '@nocobase/app-plugin-agents/shared/agents';
import type { ModelService } from '@nocobase/app-plugin-agents/shared/models';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useApi } from './api.js';

/**
 * The models Asset Steward's conversations may answer with (2026-12-21,
 * after NocoCRM's `assistant-model-setup.tsx`): the chat panel answers only
 * through the Agents plugin's Chat Agents, one per model, so a model picked
 * is its Chat Agent enabled (added the first time), one let go is it
 * disabled, and the default is the team's default agent. All of it goes
 * through the plugin's own routes; ITAM keeps no choice of its own.
 */
const AGENTS = 'settings/agents';
const CHAT_SETTINGS = 'settings/agents/chatSettings';
const QUERY = ['itam', 'assistant-models'] as const;

/** A chat model a person may pick, by `service/model`. */
interface ModelChoice {
  readonly key: string;
  readonly modelService: string;
  readonly model: string;
  readonly label: string;
}

export interface AssistantModels {
  /** Every chat model of the enabled services, then those picked before. */
  readonly choices: readonly ModelChoice[];
  readonly picked: readonly string[];
  /** The model a new conversation starts on; null for the first one. */
  readonly start: string | null;
  readonly agents: readonly Agent[];
}

const keyOf = (agent: Agent): string =>
  agent.chat ? `${agent.chat.modelService}/${agent.chat.model}` : '';

function assistantModelsOf(
  all: readonly Agent[],
  defaultAgentId: string | null,
  services: readonly ModelService[],
): AssistantModels {
  const agents = all.filter((agent) => agent.chat);
  const enabled = agents.filter((agent) => agent.status === 'enabled');
  const offered = services.flatMap((service) =>
    service.models
      .filter((model) => model.kind === 'chat')
      .map((model): ModelChoice => {
        const key = `${service.name}/${model.value}`;
        return {
          key,
          modelService: service.name,
          model: model.value,
          // Named as its Chat Agent is, which may have been renamed.
          label:
            agents.find((agent) => keyOf(agent) === key)?.name ??
            `${service.title || service.name} · ${model.label || model.value}`,
        };
      }),
  );
  // One picked before that its service no longer offers can be let go.
  const gone = enabled
    .filter((agent) => !offered.some((choice) => choice.key === keyOf(agent)))
    .map((agent): ModelChoice => ({
      key: keyOf(agent),
      modelService: agent.chat!.modelService,
      model: agent.chat!.model,
      label: agent.name,
    }));
  const start = enabled.find((agent) => agent.id === defaultAgentId);
  return {
    choices: [...offered, ...gone],
    picked: enabled.map(keyOf),
    start: start ? keyOf(start) : null,
    agents,
  };
}

/** Whether the reader may choose the models: the plugin's own permission. */
export const useCanManageModels = (): boolean =>
  useSetting('agents.agents', 'manage');

export function useAssistantModels(enabled: boolean): {
  readonly data: AssistantModels | undefined;
  readonly error: Error | null;
  readonly isFetching: boolean;
  readonly refetch: () => unknown;
  readonly save: (
    picked: readonly string[],
    start: string | null,
  ) => Promise<void>;
} {
  const api = useApi();
  const client = useQueryClient();
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: QUERY,
    enabled,
    queryFn: async () => {
      const [agents, settings, services] = await Promise.all([
        api.request<{ data: Agent[] }>({ path: AGENTS }),
        api.request<{ data: { defaultAgentId: string | null } }>({
          path: CHAT_SETTINGS,
        }),
        // The plugin's `useChatModels` lists only the Chat Agents' models.
        api.request<{ data: ModelService[] }>({
          path: 'settings/agents/models',
          query: { kind: 'chat' },
        }),
      ]);
      return assistantModelsOf(
        agents.data,
        settings.data.defaultAgentId,
        services.data,
      );
    },
  });
  const save = useCallback(
    async (picked: readonly string[], start: string | null) => {
      if (!data) return;
      const ids = new Map(data.agents.map((agent) => [keyOf(agent), agent.id]));
      const setEnabled = (agent: Agent, on: boolean) =>
        api.request({
          path: `agents/${encodeURIComponent(agent.id)}`,
          method: 'PATCH',
          json: { expectedRevision: agent.revision, enabled: on },
        });
      try {
        for (const key of picked.filter(
          (item) => !data.picked.includes(item),
        )) {
          const agent = data.agents.find((item) => keyOf(item) === key);
          const choice = data.choices.find((item) => item.key === key);
          if (agent) await setEnabled(agent, true);
          else if (choice) {
            const made = await api.request<{ data: Agent[] }>({
              path: 'agents/chatAgents',
              method: 'POST',
              json: {
                modelService: choice.modelService,
                agents: [newChatAgent(choice.model)],
              },
            });
            if (made.data[0]) ids.set(key, made.data[0].id);
          }
        }
        // Once its agent is enabled, and before the one it replaces is not.
        if (start !== data.start)
          await api.request({
            path: 'agents/chatSettings',
            method: 'PATCH',
            json: { defaultAgentId: (start && ids.get(start)) ?? null },
          });
        for (const agent of data.agents)
          if (
            data.picked.includes(keyOf(agent)) &&
            !picked.includes(keyOf(agent))
          )
            await setEnabled(agent, false);
      } finally {
        // Some of it may be saved when a later step fails.
        await Promise.all([
          client.invalidateQueries({ queryKey: QUERY }),
          agentsQueryClient().invalidateQueries(),
        ]);
      }
    },
    [api, client, data],
  );
  return { data, error, isFetching, refetch, save };
}
