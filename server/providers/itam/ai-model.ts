import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { databaseManagerToken } from '@nocobase/db';
import type { ServiceResolver } from '@nocobase/service-provider';
import { z, type ZodType } from 'zod';

import { SKILLS_DIR } from '../itam-agents/library.js';
import { WORK_AGENTS, type Work } from '../itam-agents/work-agents.js';
import { workInstructionsFor, workModel, workSkills } from './ai-setup.js';
import { BusinessRuleError } from './errors.js';

/**
 * ITAM's own model calls (template 1.0.0-beta.64, after NocoCRM's): reading
 * a delivery document, AI 整理 on a purchase order, a model's or a product's
 * details, Asset Steward choosing a joiner's equipment and the work agents
 * ask the Agents plugin's model gateway, which keeps the keys and records
 * the use. Each is a session of turns, each one call; the answer is JSON in
 * the reply, checked against the shape the caller gives — the gateway's
 * `generate` has no structured output of its own — and asked once more when
 * it is not.
 *
 * The model is the default chat model of 系统设置 → AI → 模型服务 (Agents plugin
 * 1.0, 2026-10-20: the plugin keeps no online agents any more, so Asset
 * Steward's and the work agents' own models went with them), else the first
 * an enabled service offers. None means the assistant is unavailable, and
 * the pages keep their plain forms.
 */

export const AI_SOURCE = 'NocoITAM';

type ModelRef = { modelService: string; model: string };

/** The model the work answers with, or null when there is none to ask. */
export async function itamModel(
  container: ServiceResolver,
): Promise<ModelRef | null> {
  if (!container.has(agentsToken)) return null;
  const models = container.resolve(agentsToken).models;
  try {
    const chat = (await models.services.defaults()).effectiveChat;
    if (chat) return { modelService: chat.modelService, model: chat.model };
  } catch {
    // Unreadable: the gateway's own default below.
  }
  const catalog = await models.gateway.catalog('chat').catch(() => null);
  return catalog?.defaultModel ?? null;
}

/**
 * A work's model and instructions (2026-10-16, work-agents.ts): as its page
 * on the Agents page sets them (ai-setup.ts, 2026-12-11), else the default
 * chat model and the instructions ITAM writes for the work; null when there
 * is no model to ask. Its method is its skills (`readWorkSkills`).
 */
export async function workRun(
  container: ServiceResolver,
  work: Work,
): Promise<{ model: ModelRef; instructions: string } | null> {
  if (!container.has(agentsToken)) return null;
  const database = container.has(databaseManagerToken)
    ? container.resolve(databaseManagerToken)
    : null;
  const model = await workModel(
    container.resolve(agentsToken),
    database,
    work,
  ).catch(() => null);
  return model
    ? { model, instructions: await workInstructionsFor(database, work) }
    : null;
}

/**
 * The method a work's run follows: the text of the skills chosen on its page
 * (ai-setup.ts, `workSkills`), else its method skills, each as `readSkill`
 * reads it. `keep` narrows them by slug (表单整理: the form's own method and
 * the skills that are no form's). Empty when there are none.
 */
export async function readWorkSkills(
  container: ServiceResolver,
  work: Work,
  keep: (slug: string) => boolean = () => true,
): Promise<string> {
  if (container.has(agentsToken)) {
    try {
      const agents = container.resolve(agentsToken);
      const database = container.has(databaseManagerToken)
        ? container.resolve(databaseManagerToken)
        : null;
      const { chosen, custom } = await workSkills(agents, database, work);
      if (custom || chosen.length) {
        const texts = await Promise.all(
          chosen
            .filter((skill) => keep(skill.slug))
            .map(async (skill) =>
              stripFrontmatter((await agents.skills.get(skill.id)).content),
            ),
        );
        return texts.filter(Boolean).join('\n\n');
      }
    } catch {
      // The library cannot be read: the shipped skills below.
    }
  }
  const texts = await Promise.all(
    WORK_AGENTS[work].skills
      .filter(keep)
      .map((slug) => readSkill(container, slug)),
  );
  return texts.filter(Boolean).join('\n\n');
}

const stripFrontmatter = (text: string): string =>
  text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, '').trim();

/** Whether the work can run: there is a model to ask. */
export async function aiAvailable(
  container: ServiceResolver,
): Promise<boolean> {
  return (await itamModel(container).catch(() => null)) !== null;
}

export interface ModelSession {
  /** Asks the next turn and returns the reply's text. */
  ask(content: string, signal?: AbortSignal): Promise<string>;
  /**
   * Asks for one JSON object in the given shape, spelled out after the
   * content; once more when the reply does not hold it. Null when neither
   * did.
   */
  askJson<T>(
    content: string,
    shape: ZodType<T>,
    signal?: AbortSignal,
  ): Promise<T | null>;
}

/**
 * A run of turns with the model, its system prompt today's date in the
 * deployment's time zone and the task's own instructions; null when there is
 * no model to ask.
 */
export async function openSession(
  container: ServiceResolver,
  {
    timeZone,
    system,
    work,
  }: {
    timeZone: string;
    system: string;
    /**
     * A work's run (2026-10-16): its model and instructions, its use
     * recorded under its name on 用量.
     */
    work?: Work;
  },
): Promise<(ModelSession & { readonly model: ModelRef }) | null> {
  const run = work
    ? await workRun(container, work).catch(() => null)
    : await itamModel(container)
        .then((model) => (model ? { model, instructions: '' } : null))
        .catch(() => null);
  if (!run) return null;
  const { model } = run;
  const now = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
  const prompt = [
    `The current time is ${now} (${timeZone}).`,
    run.instructions,
    system,
  ]
    .filter(Boolean)
    .join('\n\n');
  const gateway = container.resolve(agentsToken).models.gateway;
  const turns: { role: 'user' | 'assistant'; text: string }[] = [];
  const ask = async (content: string, signal?: AbortSignal) => {
    turns.push({ role: 'user', text: content });
    // One prompt: the earlier turns as a transcript, then the question.
    const text =
      turns.length === 1
        ? content
        : `${turns
            .slice(0, -1)
            .map(
              (turn) =>
                `${turn.role === 'user' ? 'User' : 'Assistant'}:\n${turn.text}`,
            )
            .join('\n\n')}\n\nUser:\n${content}`;
    const reply = await gateway.generate({
      model,
      system: prompt,
      prompt: text,
      maxOutputTokens: 16_000,
      source: work ? WORK_AGENTS[work].name : AI_SOURCE,
      ...(signal ? { signal } : {}),
    });
    turns.push({ role: 'assistant', text: reply.text });
    return reply.text;
  };
  return {
    model,
    ask,
    async askJson<T>(
      content: string,
      shape: ZodType<T>,
      signal?: AbortSignal,
    ): Promise<T | null> {
      const read = (text: string) => shape.safeParse(jsonIn(text));
      const first = read(
        await ask(
          `${content}\n\nReturn only one JSON object, with no other text, matching this JSON Schema:\n${shapeOf(shape)}`,
          signal,
        ),
      );
      if (first.success) return first.data;
      const again = read(
        await ask(
          `The previous reply was not in the required format. Keeping the same answer, return only one JSON object and nothing else, matching this JSON Schema:\n${shapeOf(shape)}`,
          signal,
        ),
      );
      return again.success ? again.data : null;
    },
  };
}

/** A zod shape as the JSON Schema a prompt shows the model. */
export function shapeOf(shape: ZodType): string {
  try {
    return JSON.stringify(z.toJSONSchema(shape, { unrepresentable: 'any' }));
  } catch {
    return '{}';
  }
}

/**
 * A method skill's text without its frontmatter: the Agents plugin's
 * library's current version, where people edit it (library.ts puts it
 * there), else its SKILL.md as shipped. Empty when neither has it.
 */
export async function readSkill(
  container: ServiceResolver,
  name: string,
): Promise<string> {
  let text: string | null = null;
  if (container.has(agentsToken))
    try {
      const skills = container.resolve(agentsToken).skills;
      const skill = (await skills.list()).find((s) => s.slug === name);
      if (skill) text = (await skills.get(skill.id)).content;
    } catch {
      // The library cannot be read: the shipped file below.
    }
  text ??= await readFile(join(SKILLS_DIR, name, 'SKILL.md'), 'utf8').catch(
    () => '',
  );
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, '').trim();
}

/** The JSON a reply wrote, alone, in a ```json fence or among other text. */
export function jsonIn(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/u.exec(text)?.[1];
  const candidates = [
    fenced,
    text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1),
  ];
  for (const candidate of candidates) {
    if (!candidate?.trim()) continue;
    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      // Not JSON; try the next reading.
    }
  }
  return undefined;
}

/**
 * A model call that failed, as ITAM's error: no usable model (no service, a
 * refused key) is the assistant being unavailable, anything else the reading
 * failing. The gateway's `ModelError` is known by its name and code; the
 * plugin does not export it.
 */
export function modelFailure(error: unknown): BusinessRuleError {
  const raw =
    error instanceof Error && error.name === 'ModelError'
      ? (error as Error & { code?: unknown }).code
      : undefined;
  const code = typeof raw === 'string' ? raw : '';
  const detail = error instanceof Error ? error.message : String(error);
  return code === 'config' || code === 'auth'
    ? new BusinessRuleError(detail, 'AI_UNAVAILABLE')
    : new BusinessRuleError(detail, 'AI_FAILED');
}
