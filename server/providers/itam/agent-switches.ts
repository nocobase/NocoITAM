import type { DatabaseManager } from '@nocobase/db';

import {
  claimMarker,
  readMarkers,
  writeMarker,
} from '../itam-agents/markers.js';
import { AGENTS } from './agent-runs.js';
import { FORM_GROUP_KEYS } from './ai-setup.js';

/**
 * What has a switch: the two work agents, 入职建议 (2026-12-22) and 表单整理
 * (2026-12-11), whose "triggers" are the forms it fills, by group
 * (ai-setup.ts, FORM_GROUPS).
 */
export const SWITCHED = [...AGENTS, 'onboardingAdvice', 'formCapture'] as const;
export type SwitchedAgent = (typeof SWITCHED)[number];

/**
 * Whether each work agent runs on its own (2026-10-16, after NocoCRM's
 * Agent work page): the agent as a whole, and each trigger it runs on, an
 * administrator switches on 智能体工作. Every one is on until switched off.
 * Every automatic start asks `agentOn`; a person asking by hand is never
 * switched off, but for 入职建议, which only ever starts by hand. Kept in one
 * `itamSettings` row the settings service does not read, as the markers are.
 */

/** The triggers each agent runs on, in the order its page lists them. */
export const AGENT_TRIGGERS: Readonly<
  Record<SwitchedAgent, readonly string[]>
> = {
  // A purchase order or a disposal sent for approval.
  approvalReview: ['submitted'],
  // After each pull from a device platform (the 01:30 job, 立即同步).
  deviceSync: ['synced'],
  // None: only the 入职负责人 starts it, and switched off nobody does.
  onboardingAdvice: [],
  // Each group of forms it fills; off, those forms open plain.
  formCapture: FORM_GROUP_KEYS,
};

interface AgentSwitch {
  readonly enabled: boolean;
  readonly triggers: Readonly<Record<string, boolean>>;
}
export type AgentSwitches = Readonly<Record<SwitchedAgent, AgentSwitch>>;

const ROW = 'agent-switches';

export async function agentSwitches(
  database: DatabaseManager,
): Promise<AgentSwitches> {
  const rows = await readMarkers(database, [ROW, 'ai']).catch(() => null);
  const stored = (rows?.get(ROW) ?? {}) as Partial<
    Record<string, Partial<AgentSwitch>>
  >;
  // 入职建议 was the `ai.onboardingAdvice` setting until 2026-12-22: until its
  // own switch is saved, it stays as that left it.
  const wasOff =
    stored.onboardingAdvice?.enabled === undefined &&
    rows?.get('ai')?.onboardingAdvice === false;
  return Object.fromEntries(
    SWITCHED.map((agent) => [
      agent,
      {
        enabled:
          stored[agent]?.enabled !== false &&
          !(agent === 'onboardingAdvice' && wasOff),
        triggers: Object.fromEntries(
          AGENT_TRIGGERS[agent].map((trigger) => [
            trigger,
            stored[agent]?.triggers?.[trigger] !== false,
          ]),
        ),
      },
    ]),
  ) as unknown as AgentSwitches;
}

/** Whether the agent runs on this trigger now: itself on, and the trigger. */
export async function agentOn(
  database: DatabaseManager,
  agent: SwitchedAgent,
  trigger: string,
): Promise<boolean> {
  const switches = (await agentSwitches(database))[agent];
  return switches.enabled && switches.triggers[trigger] !== false;
}

/** An administrator's change to one agent's switches; unknown triggers are left out. */
export async function saveAgentSwitch(
  database: DatabaseManager,
  agent: SwitchedAgent,
  input: {
    readonly enabled?: boolean;
    readonly triggers?: Record<string, boolean>;
  },
): Promise<AgentSwitches> {
  const current = await agentSwitches(database);
  const known = new Set(AGENT_TRIGGERS[agent]);
  const next = {
    ...current,
    [agent]: {
      enabled: input.enabled ?? current[agent].enabled,
      triggers: {
        ...current[agent].triggers,
        ...Object.fromEntries(
          Object.entries(input.triggers ?? {}).filter(([trigger]) =>
            known.has(trigger),
          ),
        ),
      },
    },
  };
  if (!(await claimMarker(database, ROW, next)))
    await writeMarker(database, ROW, next);
  return next;
}
