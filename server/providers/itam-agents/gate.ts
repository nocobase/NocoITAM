import {
  ONLINE_AGENT_CREDENTIAL,
  RUN_CREDENTIAL,
  type ActionGate,
  type CallerIdentity,
  type RunCredentialData,
} from '@nocobase/app-plugin-agents/server/tokens';
import type { CredentialRoutePolicy } from '@nocobase/app-plugin-authentication';
import {
  authorizationToken,
  type DatabaseAuthorizationParams,
} from '@nocobase/app-plugin-authorization/server';
import { declaredRouteActionsOf } from '@nocobase/app-server/router';
import type { ServiceContainer } from '@nocobase/service-provider';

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
 * out, each step then checked as them. An agent (a run, or a Chat Agent)
 * holds those it is configured with, never more than the person it works
 * for, and never one an agent may not be given.
 *
 * The plugin keeps one gate, so ITAM's also answers for the plugins' own
 * commands (`users/view` for the Users plugin's scope commands,
 * `mail.admin/read`), as the plugin's fallback gate does for an application
 * that sets none (`heldPlatformActions`).
 */
export function itamActionGate(container: ServiceContainer): ActionGate {
  return {
    async allowed(identity: CallerIdentity) {
      const configured = configuredActions(identity);
      const platform = await heldPlatformActions(
        container,
        identity,
        configured,
      );
      const held = new Set([VIEW_ACTION, PLAN_ACTION]);
      if (configured === undefined)
        return new Set([
          ...held,
          ...platform,
          ...(await heldReads(container, identity)),
        ]);
      const may = (action: string) =>
        configured === 'business' || configured.has(action);
      const reads = may(VIEW_ACTION)
        ? await heldReads(container, identity)
        : [];
      return new Set([
        ...[...held].filter((action) => may(action) && GRANTABLE.has(action)),
        ...reads,
        ...platform,
      ]);
    },
    // A consulted agent only reads, besides proposing a plan the person
    // confirms where the asking run works.
    consultable: (action) => action === PLAN_ACTION,
  };
}

/**
 * What limits an agent beside the person's own permissions: the actions it is
 * configured with, or `business` for a Chat Agent that follows the person on
 * everything but system settings. Undefined for a person.
 */
function configuredActions(
  identity: CallerIdentity,
): ReadonlySet<string> | 'business' | undefined {
  const { agent } = identity;
  if (identity.kind !== 'run' && !identity.onlineAgent) return undefined;
  if (agent ? agent.actionScope === 'caller_business' : identity.onlineAgent)
    return 'business';
  return new Set(agent?.actions ?? []);
}

/**
 * The plugins' own actions a caller holds, each from the permission of the
 * same name (`<resource>/<action>`), under the scope of the key they call
 * with. ITAM's operations are left out: a command reads or proposes a plan,
 * whose steps check them. An agent never holds one only a person may take, and
 * one that follows its person never holds a high-risk one.
 */
async function heldPlatformActions(
  container: ServiceContainer,
  identity: CallerIdentity,
  configured: ReturnType<typeof configuredActions>,
): Promise<string[]> {
  const authorization = container.resolve(authorizationToken);
  const wanted = authorization.resources.list().flatMap((resource) => {
    if (resource.id.startsWith('itam.')) return [];
    if (configured === 'business' && resource.surface === 'settings') return [];
    return Object.entries(resource.actions).flatMap(([action, definition]) => {
      const key = `${resource.id}/${action}`;
      if (configured === undefined) return [{ id: resource.id, action, key }];
      if (resource.humanOnly ?? definition.humanOnly) return [];
      // An agent that follows its person takes no high-risk action: one must be
      // given to an agent by name (2026-12-23, as the plugin's own gate).
      if (configured === 'business' && definition.risk === 'high') return [];
      if (configured !== 'business' && !configured.has(key)) return [];
      return [{ id: resource.id, action, key }];
    });
  });
  if (!wanted.length) return [];
  const access = await accessOf(container, identity);
  const held = await Promise.all(
    wanted.map(({ id, action }) =>
      access.can({ resource: { type: 'resource', id }, action }),
    ),
  );
  return wanted.filter((_, index) => held[index]).map(({ key }) => key);
}

/**
 * Keeps an agent to the actions it holds on the plugins' own routes too, when
 * it calls one directly rather than through a command it was offered. The
 * plugin's policy does this only for an application that sets no gate. ITAM's
 * routes check their own action (`itamAccess` in `server/routes/itam/http.ts`,
 * and `agent-commands.ts`). It never opens a route: undefined leaves it to
 * the route's own security and the person's permissions.
 */
export function platformRoutePolicy(
  allowed: (identity: CallerIdentity) => Promise<ReadonlySet<string>>,
): CredentialRoutePolicy {
  return async (context, credential) => {
    const identity = agentIdentityOf(credential);
    if (!identity) return undefined;
    const { action, requiresAll, requiresAny } =
      declaredRouteActionsOf(context);
    const named = [action, ...list(requiresAll), ...list(requiresAny)].filter(
      (key): key is string =>
        typeof key === 'string' && !key.startsWith('itam.'),
    );
    if (!named.length) return undefined;
    const held = await allowed(identity);
    const may = (key: unknown) =>
      typeof key === 'string' && (key.startsWith('itam.') || held.has(key));
    if (action && !may(action)) return false;
    if (!list(requiresAll).every(may)) return false;
    if (list(requiresAny).length && !list(requiresAny).some(may)) return false;
    return undefined;
  };
}

const list = (value: unknown): readonly unknown[] =>
  Array.isArray(value) ? value : [];

/** Who an agent's credential works for; undefined for any other credential. */
function agentIdentityOf(
  credential: Parameters<CredentialRoutePolicy>[1],
): CallerIdentity | undefined {
  if (credential.type === RUN_CREDENTIAL) {
    const { run, agent } = credential.data as RunCredentialData;
    return {
      kind: 'run',
      userId: run.run.actorUserId,
      displayName: agent.name,
      run,
      agent,
    };
  }
  if (credential.type !== ONLINE_AGENT_CREDENTIAL) return undefined;
  const agent = (credential.data as { agent?: CallerIdentity['agent'] })?.agent;
  return {
    kind: 'user',
    onlineAgent: true,
    userId: credential.userId,
    displayName: agent?.name ?? credential.userId,
    ...(agent ? { agent } : {}),
  };
}

/** The permissions a caller's person holds, under the scope of their key. */
async function accessOf(container: ServiceContainer, identity: CallerIdentity) {
  const authorization = container.resolve(authorizationToken);
  const principal = { type: 'user', id: identity.userId };
  return authorization.for({
    principal,
    subjects: [
      { type: 'authenticated', id: '*' },
      ...(await authorization.subjects.resolveFor(principal)),
    ],
    ...(identity.keyScope ? { keyScope: identity.keyScope } : {}),
  });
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
  const access = await accessOf(container, identity);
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
