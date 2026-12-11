import type { AgentActionOption } from '@nocobase/app-plugin-agents/shared/agents';

/**
 * ITAM's business actions as the Agents plugin knows them (template
 * 1.0.0-beta.64, after NocoCRM's): what an agent may be configured with,
 * what a person or a run holds (gate.ts), and what each command a run may
 * call needs (`cliRoute({ action })` on server/routes/itam/agent-commands.ts).
 *
 * Two, because the register's own authorization already decides record by
 * record what the person may read and do: reading through the commands
 * (searching, a record, statistics, an onboarding plan, a report) goes no
 * further than the person's own grants, and every change is proposed as a
 * plan the person confirms, each step then checked as them.
 */
export const VIEW_ACTION = 'itam.records/view';
export const PLAN_ACTION = 'itam.plans/create';

const text = (key: string) => ({ key, ns: 'itam' });

export function agentActionOptions(): AgentActionOption[] {
  return [
    {
      key: VIEW_ACTION,
      group: 'itam.records',
      groupTitle: text('ai.agentActions.records'),
      title: text('ai.agentActions.view'),
      description: text('ai.agentActions.viewDescription'),
      defaultOn: true,
    },
    {
      key: PLAN_ACTION,
      group: 'itam.plans',
      groupTitle: text('ai.agentActions.plans'),
      title: text('ai.agentActions.planCreate'),
      description: text('ai.agentActions.planCreateDescription'),
      defaultOn: true,
    },
  ];
}

/**
 * The record reads `/api/itam/*` opens to the command line (2026-12-11), one
 * per Collection, each held by whoever may read that Collection: the lists,
 * records and histories a page shows, `itam devices list` beside
 * `itam search`. They are not configured on an agent one by one: a run holds
 * those its person holds when its agent reads (`VIEW_ACTION`). gate.ts
 * decides both.
 */
export const READ_ACTIONS = {
  devices: 'itam.devices/read',
  stockItems: 'itam.stockItems/read',
  entitlements: 'itam.entitlements/read',
  purchaseOrders: 'itam.purchaseOrders/read',
  repairs: 'itam.repairs/read',
  disposals: 'itam.disposals/read',
  auditTasks: 'itam.auditTasks/read',
  approvals: 'itam.approvals/read',
} as const;

/** The actions an agent may be given at all. */
export const GRANTABLE: ReadonlySet<string> = new Set([
  VIEW_ACTION,
  PLAN_ACTION,
]);
