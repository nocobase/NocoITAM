import type {
  ActionGate,
  AgentsAccess,
  CallerIdentity,
} from '@nocobase/app-plugin-agents/server/tokens';
import {
  authorizationToken,
  type DatabaseAuthorizationParams,
} from '@nocobase/app-plugin-authorization/server';
import type { ServiceContainer } from '@nocobase/service-provider';

import { heldCliActions } from '../cli-action-gate.js';
import {
  GRANTABLE,
  PLAN_ACTION,
  READ_ACTIONS,
  VIEW_ACTION,
} from './actions.js';

/**
 * Who holds which of ITAM's agent actions (actions.ts), as the Agents
 * plugin asks: for the command manifest it offers a caller, and for each
 * request a run makes (the command routes check their action against it).
 *
 * A person holds both: what a command reads is narrowed to their own grants
 * by the services behind it, and a plan changes nothing until they carry it
 * out, each step then checked as them. A run holds those its agent is
 * configured with, never more than the person who woke it, and never one an
 * agent may not be given.
 *
 * The plugins' commands' actions the template gates by permission (`user/read`
 * for the Users plugin's scope commands, template 2.0.0-beta.13) are added as
 * `heldCliActions` finds them, since the plugin keeps one gate.
 */
export function itamActionGate(container: ServiceContainer): ActionGate {
  return {
    async allowed(identity: CallerIdentity) {
      const template = await heldCliActions(container, identity);
      const held = new Set([VIEW_ACTION, PLAN_ACTION]);
      if (identity.kind !== 'run')
        return new Set([
          ...held,
          ...template,
          ...(await heldReads(container, identity)),
        ]);
      const configured = new Set(identity.agent?.actions ?? []);
      const reads = configured.has(VIEW_ACTION)
        ? await heldReads(container, identity)
        : [];
      return new Set([
        ...[...held].filter(
          (action) => configured.has(action) && GRANTABLE.has(action),
        ),
        ...reads,
        ...template,
      ]);
    },
    // A consulted agent only reads, besides proposing a plan the person
    // confirms where the asking run works.
    consultable: (action) => action === PLAN_ACTION,
  };
}

/**
 * The record reads of `/api/itam` (`READ_ACTIONS`, 2026-12-11) a caller
 * holds: each by read on its Collection, under the person's grants and their
 * key's scope. A database decision is conditional — it carries a record
 * filter and field sets, which `can()` answers false for — so any decision
 * but a refusal holds the read, as `decideFor` in the route takes it. A run
 * holds them only when its agent reads (`VIEW_ACTION`).
 */
async function heldReads(
  container: ServiceContainer,
  identity: CallerIdentity,
): Promise<string[]> {
  const authorization = container.resolve(authorizationToken);
  const principal = { type: 'user', id: identity.userId };
  const access = authorization.for({
    principal,
    subjects: [
      { type: 'authenticated', id: '*' },
      ...(await authorization.subjects.resolveFor(principal)),
    ],
    ...(identity.keyScope ? { keyScope: identity.keyScope } : {}),
  });
  const held: string[] = [];
  for (const [collection, key] of Object.entries(READ_ACTIONS)) {
    const decision = await access.authorize<DatabaseAuthorizationParams>({
      resource: { type: 'database.collection', id: `main.${collection}` },
      action: 'read',
      params: { fields: {} },
    });
    if (decision.effect !== 'deny') held.push(key);
  }
  return held;
}

/**
 * How far the Agents plugin's own business action (changing agents and
 * skills) reaches for a caller, from the levels their permission sets give
 * on the plugin's `agents` resource type: every agent, or their own.
 */
export function itamAgentsAccess(container: ServiceContainer): AgentsAccess {
  return {
    async scopeOf(identity, key) {
      const scope = container.resolve(authorizationToken).for(identity);
      const business = key.slice(0, key.indexOf('/'));
      const action = key.slice(key.indexOf('/') + 1);
      const can = (level: string) =>
        scope.can({
          resource: { type: 'agents', id: business },
          action: `${action}.${level}`,
        });
      if (await can('all')) return 'all';
      if ((await can('related')) && identity.principal)
        return { users: [identity.principal.id] };
      return 'none';
    },
  };
}
