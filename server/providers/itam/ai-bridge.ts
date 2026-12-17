import {
  authorizationToken,
  type AuthorizationContext,
  type DatabaseAuthorizationConditions,
} from '@nocobase/app-plugin-authorization/server';
import type { ServiceContainer } from '@nocobase/service-provider';

import { ForbiddenError } from '../../routes/itam/http.js';
import { decideWith, type Authorize } from './authz-resources.js';

/** HTTP commands carry the whole request scope. Background tools have only a user id. */
export type Actor = AuthorizationContext | string;

export const actorIdOf = (actor: Actor): string =>
  typeof actor === 'string' ? actor : actor.identity.principal.id;

/** A personal "same as me" key also has a keyScope, with null permissions. */
export function hasScopedKey(actor: Actor): boolean {
  if (typeof actor === 'string') return false;
  const key = actor.identity.keyScope;
  return !!key && (key.permissions !== null || key.personless === true);
}

export interface ActorScope {
  readonly actorId: string;
  /** Conditions for an action, or a forbidden error. */
  decide(
    collection: string,
    action: string,
  ): Promise<DatabaseAuthorizationConditions>;
  /** Conditions for an action, or undefined when denied. */
  may(
    collection: string,
    action: string,
  ): Promise<DatabaseAuthorizationConditions | undefined>;
}

async function userScope(container: ServiceContainer, id: string) {
  const authorization = container.resolve(authorizationToken);
  const principal = { type: 'user', id };
  return authorization.for({
    principal,
    subjects: [
      { type: 'authenticated', id: '*' },
      ...(await authorization.subjects.resolveFor(principal)),
    ],
  });
}

/** Resolve memberships once per tool call, sharing the result across parallel reads. */
export function scopeFor(
  container: ServiceContainer,
  actor: Actor,
): ActorScope {
  let resolved: Promise<AuthorizationContext> | undefined;
  const may: ActorScope['may'] = async (collection, action) => {
    const scope =
      typeof actor === 'string'
        ? await (resolved ??= userScope(container, actor))
        : actor;
    // Overloaded per resource type; this decision spans two of them.
    const authorize = scope.authorize.bind(scope) as unknown as Authorize;
    return decideWith(authorize, collection, action);
  };
  return {
    actorId: actorIdOf(actor),
    may,
    async decide(collection, action) {
      const conditions = await may(collection, action);
      if (!conditions)
        throw new ForbiddenError(`Not allowed: ${collection}.${action}`);
      return conditions;
    },
  };
}
