import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import {
  newChatAgent,
  type Agent,
} from '@nocobase/app-plugin-agents/shared/agents';
import type { DatabaseManager } from '@nocobase/db';

import {
  assistantModels,
  chatCatalog,
  modelKeyOf,
  type ModelRef,
} from '../itam/ai-setup.js';
import { claimMarker, readMarker } from './markers.js';

/**
 * The Chat Agents Asset Steward answers through, one per model (2026-12-21,
 * after NocoCRM's). They are the one record of the models it may use: the
 * Agents page adds, enables and disables them through the plugin's own
 * routes, and the default is the team's default agent.
 *
 * Until then the models picked were ITAM's own (`models` and `defaultModel`
 * of the `ai-assistant` marker), which the plugin's panel never saw: a model
 * picked without a Chat Agent was not offered, and one let go stayed in the
 * list and was refused.
 */

/** Set once the models picked before have become Chat Agents. */
const CONVERTED = 'agents-chat-models';

const keyOf = (agent: Agent): string | null =>
  agent.chat ? modelKeyOf(agent.chat) : null;

const refOf = (key: string): ModelRef => {
  // A service's name has no slash; a model's may.
  const slash = key.indexOf('/');
  return { modelService: key.slice(0, slash), model: key.slice(slash + 1) };
};

/**
 * Turns what was picked before into Chat Agents, once, and gives the models
 * of a service the configuration has just created theirs (`created`).
 *
 * - Models picked: each gets its Chat Agent, added or enabled, and every
 *   other Chat Agent is disabled, as the assistant refused its model.
 * - None picked, which meant every model: each model without a Chat Agent
 *   gets one; those an administrator disabled or removed stay so.
 */
export async function provisionChatAgents(
  agents: Agents,
  database: DatabaseManager,
  created: readonly string[],
): Promise<void> {
  const converted = (await readMarker(database, CONVERTED)) !== null;
  if (converted && !created.length) return;
  const { models, defaultModel } = await chatCatalog(agents);
  const offered = models.map(modelKeyOf);
  const before = await assistantModels(database);
  const picked = converted
    ? []
    : offered.filter((key) => before.models.includes(key));
  const wanted = converted
    ? offered.filter((key) => created.includes(refOf(key).modelService))
    : picked.length
      ? picked
      : offered;

  const chatAgents = new Map(
    (await agents.agents.list()).flatMap((agent) => {
      const key = keyOf(agent);
      return key ? [[key, agent] as const] : [];
    }),
  );
  for (const key of wanted) {
    const agent = chatAgents.get(key);
    if (agent) {
      if (picked.length && agent.status !== 'enabled')
        chatAgents.set(
          key,
          await agents.agents.update(agent.id, null, {
            expectedRevision: agent.revision,
            enabled: true,
          }),
        );
      continue;
    }
    if (!picked.length && (await wasRemoved(database, key))) continue;
    const { modelService, model } = refOf(key);
    const [made] = await agents.agents.createChatAgents(
      { modelService, agents: [newChatAgent(model)] },
      null,
    );
    if (made) chatAgents.set(key, made);
  }
  if (converted) return;

  const letGo = picked.length
    ? [...chatAgents].filter(
        ([key, agent]) => !picked.includes(key) && agent.status === 'enabled',
      )
    : [];
  // The default before the one it replaces is disabled.
  const usable = (id: string | null) =>
    [...chatAgents].some(
      ([key, agent]) =>
        agent.id === id &&
        agent.status === 'enabled' &&
        !letGo.some(([gone]) => gone === key),
    );
  const settings = await agents.chat.settings();
  const start = [
    before.defaultModel,
    ...(usable(settings.defaultAgentId)
      ? []
      : [defaultModel && modelKeyOf(defaultModel), ...wanted]),
  ]
    .map((key) => (key ? chatAgents.get(key) : undefined))
    .find((agent) => agent && !agent.chatRoles?.length && usable(agent.id));
  if (start && start.id !== settings.defaultAgentId)
    await agents.chat.updateSettings('system', { defaultAgentId: start.id });
  for (const [, agent] of letGo)
    await agents.agents.update(agent.id, null, {
      expectedRevision: agent.revision,
      enabled: false,
    });
  await claimMarker(database, CONVERTED, { version: 1 });
}

/** Whether an administrator removed this model's Chat Agent. */
async function wasRemoved(
  database: DatabaseManager,
  key: string,
): Promise<boolean> {
  const rows = await database
    .query()
    .selectFrom('agAgents')
    .select('modelEntries')
    .where('source', '=', 'service')
    .where('deletedAt', 'is not', null)
    .execute<{ modelEntries: unknown }>();
  return rows.some((row) => {
    const entries = (
      typeof row.modelEntries === 'string'
        ? JSON.parse(row.modelEntries)
        : row.modelEntries
    ) as readonly ModelRef[] | null;
    return Boolean(entries?.some((entry) => modelKeyOf(entry) === key));
  });
}

/**
 * The model a new conversation starts on: the default Chat Agent's, else the
 * first enabled one's, else the system's default chat model.
 */
export async function startingModel(agents: Agents): Promise<ModelRef | null> {
  const enabled = (await agents.agents.list()).filter(
    (agent) => agent.chat && agent.status === 'enabled',
  );
  const { defaultAgentId } = await agents.chat.settings();
  const agent =
    enabled.find((item) => item.id === defaultAgentId) ?? enabled[0];
  if (agent?.chat)
    return { modelService: agent.chat.modelService, model: agent.chat.model };
  return (await chatCatalog(agents)).defaultModel;
}
