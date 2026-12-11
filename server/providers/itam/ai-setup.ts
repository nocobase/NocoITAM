import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import { newChatAgent } from '@nocobase/app-plugin-agents/shared/agents';
import type { Skill } from '@nocobase/app-plugin-agents/shared/skills';
import type { DatabaseManager } from '@nocobase/db';

import {
  claimMarker,
  readMarker,
  writeMarker,
} from '../itam-agents/markers.js';
import {
  WORKS,
  WORK_AGENTS,
  workInstructions,
  type Work,
} from '../itam-agents/work-agents.js';
import type { ReadingTask } from './ai-reading.js';

/**
 * How ITAM's AI is set up on the Agents page (`/agents`, 2026-12-11, after
 * NocoCRM's): Asset Steward's switch, the bottom ask box's switch, and the
 * models its conversations may answer with; and for each work agent the
 * model it asks, the skills its runs follow and its instructions. Kept in
 * `itamSettings` rows the settings service does not read, as the agents'
 * switches are (agent-switches.ts).
 *
 * The plugin's chat answers through Chat Agents, one a model. So the models
 * chosen here are the Chat Agents: saving makes a Chat Agent for each, enabled,
 * the others disabled, and the default model's the team default, named as
 * Asset Steward (`syncChatAgents`), so the panel and the ask box offer the
 * models chosen here and nothing a conversation would be refused.
 */

export type ModelRef = {
  readonly modelService: string;
  readonly model: string;
};

/** A model as the plugin's scopes name it: `service/model`. */
export const modelKeyOf = (model: ModelRef): string =>
  `${model.modelService}/${model.model}`;

/** A chat model of an enabled service, with the names a person reads. */
export interface ChatModel extends ModelRef {
  readonly serviceTitle: string;
  readonly label: string;
}

/** Every chat model of the enabled services, in their order. */
export async function chatModels(agents: Agents): Promise<ChatModel[]> {
  const { services } = await agents.models.gateway.catalog('chat');
  return services.flatMap((service) =>
    service.models
      .filter((model) => model.kind === 'chat')
      .map((model) => ({
        modelService: service.name,
        model: model.value,
        serviceTitle: service.title || service.name,
        label: model.label || model.value,
      })),
  );
}

// ---------------------------------------------------------------------------
// Asset Steward

const ASSISTANT = 'ai-assistant';

export interface AssistantSetting {
  /** Whether Asset Steward answers at all; off, no conversation starts. */
  readonly enabled: boolean;
  /** The models picked, as `service/model`; empty for every one. */
  readonly models: readonly string[];
  /** The one a new conversation starts on; null for the first offered. */
  readonly defaultModel: string | null;
}

export async function assistantSetting(
  database: DatabaseManager,
): Promise<AssistantSetting> {
  const value = ((await readMarker(database, ASSISTANT).catch(() => null)) ??
    {}) as Partial<Record<keyof AssistantSetting, unknown>>;
  return {
    enabled: value.enabled !== false,
    models: Array.isArray(value.models)
      ? value.models.filter((key): key is string => typeof key === 'string')
      : [],
    defaultModel:
      typeof value.defaultModel === 'string' ? value.defaultModel : null,
  };
}

async function writeSetting(
  database: DatabaseManager,
  key: string,
  value: Record<string, unknown>,
): Promise<void> {
  if (!(await claimMarker(database, key, value)))
    await writeMarker(database, key, value);
}

/** Whether Asset Steward is switched on. */
export async function assistantOn(database: DatabaseManager): Promise<boolean> {
  return (await assistantSetting(database)).enabled;
}

/**
 * The models a conversation is offered now, the one it starts on first:
 * those picked that an enabled service still offers, in the services'
 * order, else every one; the default first while it is among them, else
 * the system's default chat model.
 */
export function offeredModels(
  all: readonly string[],
  setting: Pick<AssistantSetting, 'models' | 'defaultModel'>,
  systemDefault: string | null = null,
): string[] {
  const picked = all.filter((key) => setting.models.includes(key));
  const models = picked.length ? picked : [...all];
  const first =
    [setting.defaultModel, systemDefault].find(
      (key): key is string => key !== null && models.includes(key),
    ) ?? null;
  return first ? [first, ...models.filter((key) => key !== first)] : models;
}

/** The system's default chat model, as `service/model`; null without one. */
async function systemDefault(agents: Agents): Promise<string | null> {
  try {
    const chat = (await agents.models.services.defaults()).effectiveChat;
    return chat ? modelKeyOf(chat) : null;
  } catch {
    return null;
  }
}

/** The models Asset Steward's conversations may answer with, the default first. */
export async function assistantModels(
  agents: Agents,
  database: DatabaseManager | null,
): Promise<string[]> {
  // No catalog, no model: the conversation then says so, as before.
  const all = (await chatModels(agents).catch(() => [])).map(modelKeyOf);
  const setting = database
    ? await assistantSetting(database)
    : { models: [], defaultModel: null };
  return offeredModels(all, setting, await systemDefault(agents));
}

export type AssistantInput = Partial<AssistantSetting>;

/**
 * An administrator's change. A model no enabled service offers is refused,
 * and so is a default outside the models picked. Changing the models makes
 * the Chat Agents follow (`syncChatAgents`, `steward` naming the default).
 */
export async function saveAssistant(
  agents: Agents | null,
  database: DatabaseManager,
  input: AssistantInput,
  byUserId: string,
  steward: { readonly name: string; readonly description: string },
): Promise<
  | { readonly invalid: 'models' | 'defaultModel' }
  | { readonly setting: AssistantSetting }
> {
  const current = await assistantSetting(database);
  const next: AssistantSetting = {
    enabled: input.enabled ?? current.enabled,
    models: input.models ? [...new Set(input.models)] : current.models,
    defaultModel:
      input.defaultModel === undefined
        ? current.defaultModel
        : input.defaultModel,
  };
  const modelsChanged =
    input.models !== undefined || input.defaultModel !== undefined;
  if (modelsChanged) {
    const all = agents ? (await chatModels(agents)).map(modelKeyOf) : [];
    if (next.models.some((key) => !all.includes(key)))
      return { invalid: 'models' };
    if (
      next.defaultModel &&
      !(next.models.length ? next.models : all).includes(next.defaultModel)
    )
      return { invalid: 'defaultModel' };
  }
  await writeSetting(database, ASSISTANT, { version: 1, ...next });
  if (modelsChanged && agents)
    await syncChatAgents(agents, database, byUserId, steward);
  return { setting: next };
}

/**
 * The Chat Agents as the models chosen say: one for each model offered,
 * enabled, the others disabled; the first's, the default, named as Asset
 * Steward and made the team default, the others named by their model.
 */
export async function syncChatAgents(
  agents: Agents,
  database: DatabaseManager,
  byUserId: string,
  steward: { readonly name: string; readonly description: string },
): Promise<void> {
  const catalog = await chatModels(agents);
  const offered = await assistantModels(agents, database);
  const label = (key: string) => {
    const found = catalog.find((model) => modelKeyOf(model) === key);
    return found ? found.label : key;
  };
  const list = async () =>
    (await agents.agents.list()).filter((agent) => agent.chat);
  const keyOf = (agent: { chat?: ModelRef | null }) =>
    agent.chat ? modelKeyOf(agent.chat) : '';
  // Each model offered gets its Chat Agent, made by service as the plugin
  // takes them.
  const existing = new Set((await list()).map(keyOf));
  const byService = new Map<string, string[]>();
  for (const key of offered) {
    if (existing.has(key)) continue;
    const [service = '', ...rest] = key.split('/');
    byService.set(service, [...(byService.get(service) ?? []), rest.join('/')]);
  }
  for (const [modelService, models] of byService)
    await agents.agents.createChatAgents(
      { modelService, agents: models.map((model) => newChatAgent(model)) },
      byUserId,
    );
  const [first] = offered;
  for (const agent of await list()) {
    const key = keyOf(agent);
    const on = offered.includes(key);
    const name = key === first ? steward.name : label(key);
    const description = key === first ? steward.description : agent.description;
    if (
      (agent.status === 'enabled') === on &&
      (!on || (agent.name === name && agent.description === description))
    )
      continue;
    await agents.agents.update(agent.id, byUserId, {
      enabled: on,
      ...(on ? { name, description } : {}),
      expectedRevision: agent.revision,
    });
  }
  const named = (await list()).find((agent) => keyOf(agent) === first);
  if (named)
    await agents.chat.updateSettings(byUserId, { defaultAgentId: named.id });
}

// ---------------------------------------------------------------------------
// The work agents

const WORK_SETUP = 'ai-work-agents';

/**
 * What an administrator set for a work: its model (null: the default), its
 * instructions (null: the shipped ones) and the skills of the library its
 * runs follow, by id (null: its method skills, the ones ITAM ships).
 */
export interface WorkSetting {
  readonly model: ModelRef | null;
  readonly instructions: string | null;
  readonly skills: readonly string[] | null;
}

const modelOf = (value: unknown): ModelRef | null => {
  const found = value as { modelService?: unknown; model?: unknown } | null;
  return typeof found?.modelService === 'string' &&
    found.modelService &&
    typeof found.model === 'string' &&
    found.model
    ? { modelService: found.modelService, model: found.model }
    : null;
};

export async function workSettings(
  database: DatabaseManager,
): Promise<Partial<Record<Work, WorkSetting>>> {
  const stored = ((await readMarker(database, WORK_SETUP).catch(() => null)) ??
    {}) as { works?: Record<string, unknown> };
  const works: Partial<Record<Work, WorkSetting>> = {};
  for (const work of WORKS) {
    const entry = stored.works?.[work] as {
      model?: unknown;
      instructions?: unknown;
      skills?: unknown;
    } | null;
    if (!entry) continue;
    works[work] = {
      model: modelOf(entry.model),
      instructions:
        typeof entry.instructions === 'string' && entry.instructions.trim()
          ? entry.instructions
          : null,
      skills: Array.isArray(entry.skills)
        ? entry.skills.filter((id): id is string => typeof id === 'string')
        : null,
    };
  }
  return works;
}

/**
 * Sets a work's model, instructions and skills; null for any goes back to
 * the default. The shipped instructions are kept as such, so a later
 * release's apply.
 */
export async function saveWork(
  database: DatabaseManager,
  work: Work,
  setting: WorkSetting,
): Promise<void> {
  const stored = ((await readMarker(database, WORK_SETUP).catch(() => null)) ??
    {}) as { works?: Record<string, unknown> };
  const instructions = setting.instructions?.trim() || null;
  await writeSetting(database, WORK_SETUP, {
    version: 1,
    works: {
      ...stored.works,
      [work]: {
        model: setting.model,
        instructions:
          instructions === workInstructions(work).trim() ? null : instructions,
        skills: setting.skills,
      },
    },
  });
}

/**
 * The model a work asks: the one an administrator chose while an enabled
 * service still offers it, else the system's default chat model, else the
 * first offered; null when there is none.
 */
export async function workModel(
  agents: Agents,
  database: DatabaseManager | null,
  work: Work,
): Promise<ModelRef | null> {
  const chosen = database ? (await workSettings(database))[work]?.model : null;
  const models = await chatModels(agents);
  if (
    chosen &&
    models.some((model) => modelKeyOf(model) === modelKeyOf(chosen))
  )
    return chosen;
  const fallback = await systemDefault(agents);
  const found =
    models.find((model) => modelKeyOf(model) === fallback) ?? models[0];
  return found
    ? { modelService: found.modelService, model: found.model }
    : null;
}

/** A work's instructions: what an administrator wrote, else the shipped ones. */
export async function workInstructionsFor(
  database: DatabaseManager | null,
  work: Work,
): Promise<string> {
  const written = database
    ? (await workSettings(database))[work]?.instructions
    : null;
  return (written ?? workInstructions(work)).trim();
}

/** The skills a work ships with, by slug. */
export function defaultSkillSlugs(work: Work): readonly string[] {
  return WORK_AGENTS[work].skills;
}

/**
 * The skills a work's runs follow, as the library has them: the ones an
 * administrator chose, in their order, any deleted since left out; while they
 * chose none, its method skills (`defaults`). `library` is every skill there,
 * to choose from.
 */
export async function workSkills(
  agents: Agents,
  database: DatabaseManager | null,
  work: Work,
  library?: readonly Skill[],
): Promise<{
  readonly chosen: readonly Skill[];
  readonly defaults: readonly string[];
  readonly custom: boolean;
  readonly library: readonly Skill[];
}> {
  const all = library ?? (await agents.skills.list());
  const setting = database ? (await workSettings(database))[work] : undefined;
  const slugs = defaultSkillSlugs(work);
  const defaults = slugs.flatMap((slug) =>
    all.filter((skill) => skill.slug === slug).map((skill) => skill.id),
  );
  const ids = setting?.skills ?? defaults;
  return {
    chosen: ids.flatMap((id) => all.filter((skill) => skill.id === id)),
    defaults,
    custom: Boolean(setting?.skills),
    library: all,
  };
}

// ---------------------------------------------------------------------------
// Form capture: the forms it fills, each group a switch of its own

/** The forms 表单整理 fills, grouped as its page switches them. */
export const FORM_GROUPS = {
  purchasing: ['purchaseOrder', 'purchaseLines'],
  receiving: ['deliveryDocument'],
  catalog: [
    'model',
    'softwareProduct',
    'manufacturer',
    'category',
    'categoryFields',
  ],
  repairs: ['repairTriage', 'repairReport', 'repairQuote'],
  disposals: ['disposalTriage', 'disposalCertificate'],
} as const satisfies Record<string, readonly ReadingTask[]>;

export type FormGroup = keyof typeof FORM_GROUPS;
export const FORM_GROUP_KEYS = Object.keys(FORM_GROUPS) as FormGroup[];

/** The group a reading task belongs to. */
export function formGroupOf(task: ReadingTask): FormGroup {
  const found = FORM_GROUP_KEYS.find((group) =>
    (FORM_GROUPS[group] as readonly string[]).includes(task),
  );
  if (!found) throw new Error(`No form group for ${task}`);
  return found;
}
