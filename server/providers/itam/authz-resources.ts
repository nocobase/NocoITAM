import type { AppAuthorization } from '@nocobase/app-plugin-authorization/server';
import type { DatabaseManager } from '@nocobase/db';
import { describeQualifiedCollections } from './describe-collections.js';
import type { ResourceDefinition } from '@nocobase/authorization/core';
import { APP_NS } from '@nocobase/i18n';
import type {
  DatabaseAuthorizationConditions,
  DatabaseAuthorizationParams,
} from '@nocobase/app-plugin-authorization/server';

import {
  ITAM_COLLECTIONS,
  type ItamCollectionDefinition,
} from './collections.js';

/**
 * This application's business operations as authorization sees them.
 *
 * Since template beta.43 a database Collection carries only `read`, `create`,
 * `update` and `delete`; anything else is a business operation and belongs to
 * a resource of its own (see the authorization plugin's Skill). Registering
 * `assign` or `issue` on the Collection instead makes every one of them deny
 * with `UNKNOWN_DATABASE_RESOURCE_OR_ACTION`.
 *
 * Since authorization 3.0 (template 3.0.0-beta.11) such a resource is defined
 * with `authz.resources.define` and stored as `type: 'resource'`; it was a
 * *composite* before. The policy of a stored grant still has the
 * discriminator `composite`, which is part of the storage format. The role
 * editor lists every resource defined, on the pages `usedOn` names.
 *
 * Each operation grants the Collection it works on, so a stored grant on
 * `itam.devices/assign` expands at resolve time into a database grant whose
 * `origin` names that operation. The route asks the Collection for its
 * conditions with that origin (`server/routes/itam/crud-routes.ts`), which is
 * how the record scope of one operation stays independent of another's — and
 * why the rules of the default-access, sharing and restriction plugins keep
 * applying to what an operation may touch.
 */

/**
 * A title the permission workspace translates in this application's
 * namespace: `admin.authz.*` in `client/locales/admin.ts`. A plain string is
 * shown as written in every language, and an operation with no title at all
 * is shown by its name (`markLeft`), which is what this replaced (2026-10-16).
 */
const authzTitle = (key: string) =>
  ({ key: `admin.authz.${key}`, ns: APP_NS }) as const;

/** What the permission workspace calls a Collection, and its operations' heading. */
export const collectionTitleOf = (collection: string) =>
  authzTitle(`collections.${collection}`);

/** What the permission workspace calls one operation, worded as its page words it. */
const operationTitleOf = (collection: string, action: string) =>
  authzTitle(`operations.${collection}.${action}`);

/** The four a Collection owns; everything else is an operation of its own. */
const CRUD = new Set(['read', 'create', 'update', 'delete']);

/**
 * What an operation does to its Collection's rows. A read-only operation
 * (exporting a list, revealing a product key) asks for `read`, so a grant that
 * allows it never implies the right to write.
 */
const READ_ONLY = new Set(['export', 'viewKey']);

export const databaseActionOf = (action: string): 'read' | 'update' =>
  READ_ONLY.has(action) ? 'read' : 'update';

export const operationsOf = (
  collection: ItamCollectionDefinition,
): readonly string[] => collection.actions.filter((name) => !CRUD.has(name));

/** `itam.devices` for the `devices` Collection. */
export const resourceIdOf = (collection: string): string =>
  `itam.${collection}`;

/**
 * The page each Collection's operations are carried out on, by its route name
 * (the id its page grant names); the role editor lists them together. Stock
 * items have three pages and approvals none of their own, so neither is here.
 */
const PAGE_OF: Readonly<Record<string, string>> = {
  people: 'people',
  devices: 'devices',
  entitlements: 'entitlements',
  purchaseOrders: 'procurement',
  repairs: 'repairs',
  auditTasks: 'audits',
  disposals: 'disposals',
};

const resourceOf = (
  collection: ItamCollectionDefinition,
): ResourceDefinition => {
  const page = PAGE_OF[collection.name];
  return {
    id: resourceIdOf(collection.name),
    title: collectionTitleOf(collection.name),
    ...(page ? { usedOn: [page] } : {}),
    // The slot is the Collection's bare name, which is the scope key the
    // stored grants and rules have used since they were composites.
    collections: { [collection.name]: `main.${collection.name}` },
    actions: Object.fromEntries(
      operationsOf(collection).map((action) => [
        action,
        {
          title: operationTitleOf(collection.name, action),
          // An operation grants **no readable field of its own**: one that
          // only reads names none. It used to grant the Collection's whole
          // field list, on the reasoning that a response is narrowed again by
          // the caller's `read` grant — but that narrowing asks the
          // Collection for the caller's plain `read` decision, and this grant
          // is one of the branches that decision is composed from, so IT
          // support, whose `read` excludes the cost fields, saw
          // `purchasePrice` on every device because they also hold `assign`
          // and `export` (found 2026-09-27).
          scopes: [
            databaseActionOf(action) === 'read'
              ? { slot: collection.name, on: 'read', fields: [] }
              : {
                  slot: collection.name,
                  on: 'update',
                  fields: [...collection.fields],
                },
          ],
        },
      ]),
    ),
  };
};

/** One resource per Collection that has operations; registered at boot. */
export const ITAM_RESOURCES: readonly ResourceDefinition[] =
  ITAM_COLLECTIONS.filter(
    (collection) => operationsOf(collection).length > 0,
  ).map((collection) => resourceOf(collection));

interface DecisionLike {
  readonly effect: string;
  readonly conditions?: { readonly type?: string } | undefined;
}

/** How a caller asks authorization for a decision, whatever it holds one on. */
export type Authorize = <P>(request: {
  readonly resource: { readonly type: string; readonly id: string };
  readonly action: string;
  readonly params?: P;
}) => Promise<DecisionLike>;

/** The conditions a Collection's own decision states, when it states any. */
export const asConditions = (
  decision: DecisionLike,
): DatabaseAuthorizationConditions | undefined =>
  decision.effect === 'conditional' && decision.conditions?.type === 'database'
    ? (decision.conditions as DatabaseAuthorizationConditions)
    : undefined;

/** The conditions an operation's decision states for one Collection it works on. */
function checkOf(
  held: DecisionLike,
  collection: string,
  action: string,
): DatabaseAuthorizationConditions | undefined {
  if (held.effect !== 'conditional') return undefined;
  const checks = (
    held.conditions as
      | {
          readonly checks?: readonly {
            readonly resource: { readonly id: string };
            readonly action: string;
            readonly decision: DecisionLike;
          }[];
        }
      | undefined
  )?.checks;
  const check = checks?.find(
    (entry) => entry.resource.id === collection && entry.action === action,
  );
  return check && asConditions(check.decision);
}

/**
 * The conditions one operation works under, or `undefined` when the caller
 * does not hold it.
 *
 * `read` / `create` / `update` / `delete` belong to the Collection and are
 * asked for directly, with the input fields `params` names. Everything else is
 * a business operation, decided on its own resource. Since authorization 3.0
 * that decision carries the conditions of each Collection the operation works
 * on, and they are found nowhere else: asking the Collection with
 * `params.operation`, as this did before, is refused to everybody who is not
 * unrestricted (2026-12-21).
 *
 * What the operation may touch is its own grant; what its response may show
 * stays the caller's `read` grant, so an operation never reveals a field — a
 * price, a product key — the caller cannot read on the record itself.
 */
export async function decideWith(
  authorize: Authorize,
  collection: string,
  action: string,
  params?: DatabaseAuthorizationParams,
): Promise<DatabaseAuthorizationConditions | undefined> {
  const resource = {
    type: 'database.collection',
    id: `main.${collection}`,
  } as const;
  if (!operationNames.has(action)) {
    const conditions = asConditions(
      await authorize<DatabaseAuthorizationParams>({
        resource,
        action,
        params: params ?? { fields: {} },
      }),
    );
    return conditions && action !== 'read'
      ? withReadableOutput(authorize, resource, conditions)
      : conditions;
  }
  const held = await authorize({
    resource: { type: 'resource', id: resourceIdOf(collection) },
    action,
  });
  const conditions = checkOf(held, resource.id, databaseActionOf(action));
  if (!conditions) return undefined;
  return withReadableOutput(
    authorize,
    resource,
    conditions,
    action === 'export',
  );
}

/**
 * The same conditions, with the fields a response may show taken from the
 * caller's `read` grant.
 *
 * A grant states one field list per action — what a write accepts — so a
 * `create` or `update` decision says nothing about what may be read back.
 * Asking the Collection separately is what keeps a write from revealing a
 * price or a product key the caller cannot read, and what gives a route the
 * output list it narrows its response with (`outputFields` in
 * `authz-filter.ts`). A caller that may write but not read sees nothing back.
 */
async function withReadableOutput(
  authorize: Authorize,
  resource: { readonly type: string; readonly id: string },
  conditions: DatabaseAuthorizationConditions,
  requireRead = false,
): Promise<DatabaseAuthorizationConditions | undefined> {
  const read = asConditions(
    await authorize<DatabaseAuthorizationParams>({
      resource,
      action: 'read',
      params: { fields: {} },
    }),
  );
  // Export can only narrow the list the caller can already read.
  if (requireRead) {
    if (!read) return undefined;
    const scope = conditions.scope;
    if (scope === true) return read;
    if (read.scope === true) return { ...read, scope };
    return {
      ...read,
      scope: {
        ...scope,
        root: {
          kind: 'group',
          logic: 'and',
          items: [scope.root, read.scope.root],
        },
      },
    };
  }
  const output = read?.fieldAccess?.output;
  return output === undefined
    ? conditions
    : {
        ...conditions,
        fieldAccess: { ...conditions.fieldAccess, output },
        allFields: output === '*' && conditions.allFields,
      };
}

/** Every operation name this application declares, across all Collections. */
const operationNames = new Set(
  ITAM_COLLECTIONS.flatMap((collection) => [...operationsOf(collection)]),
);

export function registerItamResources(
  authz: AppAuthorization,
  database: DatabaseManager,
) {
  // Registration is the opt-in for granting on a collection. Since beta.43
  // a Collection owns only read / create / update / delete; this
  // application's own operations (assign, issue, approve…) are
  // resources of their own, declared in `authz-resources.ts` and registered below.
  const crud = new Set(['read', 'create', 'update', 'delete']);
  for (const collection of ITAM_COLLECTIONS) {
    authz.database.collections.add({
      // The id a request and a stored grant name: the connection-qualified
      // form the routes build (`main.devices`). Registering the bare name
      // leaves every ITAM collection outside the permission model, which
      // denies each read with COLLECTION_NOT_REGISTERED.
      name: `main.${collection.name}`,
      title: collectionTitleOf(collection.name),
      actions: collection.actions.filter((name) => crud.has(name)),
    });
  }
  describeQualifiedCollections(authz.database, database);
  // The role editor lists every resource defined here: the operations among
  // the application's, the settings among the settings pages'.
  for (const resource of ITAM_RESOURCES) authz.resources.define(resource);
}
