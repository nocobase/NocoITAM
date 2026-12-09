import type { Application } from '@nocobase/app-server/application';
import {
  agentsToken,
  type CallerIdentity,
} from '@nocobase/app-plugin-agents/server/tokens';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import {
  ServiceProvider,
  type ServiceContainer,
} from '@nocobase/service-provider';

/**
 * The business actions the application's commands name (`x-cli.action`), each with the permission that grants it.
 * The command line offers a command only to a caller holding its action, so an action listed here is offered to
 * exactly those its permission admits; add an entry when a command this application registers names a new one.
 */
const CLI_ACTIONS: Readonly<
  Record<
    string,
    { readonly resource: { type: string; id: string }; readonly action: string }
  >
> = {
  // The Users plugin's user scope commands (`user scope types`, `candidates`, `resolve`): Users · View.
  'user/read': { resource: { type: 'user', id: '*' }, action: 'read' },
};

/**
 * The actions of `CLI_ACTIONS` a command-line caller holds, from that person's own permissions and the scope of the
 * API key they call with. An agent's run holds only those of the waking person's actions its agent is configured with.
 *
 * Application change (ITAM, template 2.0.0-beta.13, 2026-12-09): the Agents plugin keeps one gate, and ITAM's
 * (server/providers/itam-agents/gate.ts) adds these to its own actions, so this provider is not registered
 * (server/providers/index.ts) and ITAM's gate calls this instead.
 */
export async function heldCliActions(
  container: ServiceContainer,
  identity: CallerIdentity,
): Promise<Set<string>> {
  const authorization = container.resolve(authorizationToken);
  const principal = { type: 'user', id: identity.userId };
  const subjects = [
    { type: 'authenticated', id: '*' },
    ...(await authorization.subjects.resolveFor(principal)),
  ];
  const access = authorization.for({
    principal,
    subjects,
    ...(identity.keyScope ? { keyScope: identity.keyScope } : {}),
  });
  const configured =
    identity.kind === 'run'
      ? new Set(identity.agent?.actions ?? [])
      : undefined;
  const held = new Set<string>();
  for (const [key, request] of Object.entries(CLI_ACTIONS)) {
    if (configured && !configured.has(key)) continue;
    if (await access.can(request)) held.add(key);
  }
  return held;
}

/**
 * Tells the agents plugin which business actions a command-line caller holds (`gate.set`), as `heldCliActions`.
 */
export default class CliActionGateProvider extends ServiceProvider<Application> {
  public readonly name = 'app/cli-action-gate';
  private release?: () => void;

  public override boot(): Promise<void> {
    const { container } = this.app;
    // A composition without the agents or authorization plugin has no command line to gate.
    if (!container.has(agentsToken) || !container.has(authorizationToken))
      return Promise.resolve();
    this.release = container.resolve(agentsToken).gate.set({
      allowed: (identity) => heldCliActions(container, identity),
    });
    return Promise.resolve();
  }

  public override shutdown(): Promise<void> {
    this.release?.();
    this.release = undefined;
    return Promise.resolve();
  }
}
