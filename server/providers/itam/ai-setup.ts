import type { ModelService } from '@nocobase/app-plugin-agents/shared/models';
import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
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
 * NocoCRM's): Asset Steward's switch, and for each work agent the model it
 * asks, the skills its runs follow and its instructions. Kept in
 * `itamSettings` rows the settings service does not read, as the agents'
 * switches are (agent-switches.ts).
 *
 * The models Asset Steward's conversations may answer with are not here but
 * the plugin's Chat Agents (2026-12-21, itam-agents/chat-agents.ts).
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
  return (await chatCatalog(agents)).models;
}

/** The gateway resolves the effective default and search capabilities with the catalog. */
export async function chatCatalog(agents: Agents) {
  const { services, defaultModel } =
    await agents.models.gateway.catalog('chat');
  const models = catalogModels(services);
  const webSearch =
    services
      .find((service) => service.name === defaultModel?.modelService)
      ?.models.find((model) => model.value === defaultModel?.model)
      ?.capabilities?.webSearch ?? false;
  return { models, defaultModel: defaultModel ?? null, webSearch };
}

function catalogModels(services: readonly ModelService[]): ChatModel[] {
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

/** Whether Asset Steward is switched on; off, no conversation starts. */
export async function assistantOn(database: DatabaseManager): Promise<boolean> {
  const value = await readMarker(database, ASSISTANT).catch(() => null);
  return value?.enabled !== false;
}

/**
 * The models picked for Asset Steward before 2026-12-21, as `service/model`
 * (empty for every one), and the default: read once, to become Chat Agents.
 */
export async function assistantModels(database: DatabaseManager): Promise<{
  readonly models: readonly string[];
  readonly defaultModel: string | null;
}> {
  const value = (await readMarker(database, ASSISTANT)) ?? {};
  return {
    models: Array.isArray(value.models)
      ? value.models.filter((key): key is string => typeof key === 'string')
      : [],
    defaultModel:
      typeof value.defaultModel === 'string' ? value.defaultModel : null,
  };
}

/** Switches Asset Steward, keeping the rest of its row as it is. */
export async function switchAssistant(
  database: DatabaseManager,
  enabled: boolean,
): Promise<void> {
  const current = await readMarker(database, ASSISTANT);
  await writeSetting(database, ASSISTANT, { version: 1, ...current, enabled });
}

async function writeSetting(
  database: DatabaseManager,
  key: string,
  value: Record<string, unknown>,
): Promise<void> {
  if (!(await claimMarker(database, key, value)))
    await writeMarker(database, key, value);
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
  const catalog = await chatCatalog(agents);
  return selectWorkModel(catalog, chosen);
}

export function selectWorkModel(
  { models, defaultModel }: Awaited<ReturnType<typeof chatCatalog>>,
  chosen?: ModelRef | null,
): ModelRef | null {
  if (
    chosen &&
    models.some((model) => modelKeyOf(model) === modelKeyOf(chosen))
  )
    return chosen;
  const fallback = defaultModel ? modelKeyOf(defaultModel) : null;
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
function defaultSkillSlugs(work: Work): readonly string[] {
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
  return selectWorkSkills(all, work, setting);
}

export function selectWorkSkills(
  all: readonly Skill[],
  work: Work,
  setting?: WorkSetting,
) {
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
