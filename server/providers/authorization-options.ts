import { describeCollection } from '@nocobase/app-plugin-authorization/server/extension';
import {
  authorizationOptions,
  databaseHost,
} from '@nocobase/app-plugin-authorization/server/route-kit';
import type { AuthorizationTitle } from '@nocobase/authorization/core';
import type { DatabaseManager } from '@nocobase/db';

type Host = Parameters<typeof authorizationOptions>[0];
type Options = Awaited<ReturnType<typeof authorizationOptions>>;
type CatalogCollection = Options['collections'][number];

/**
 * How long one reading of the authorization catalogue answers the routes
 * that list it, at most.
 */
export const AUTHORIZATION_OPTIONS_TTL_MS = 5 * 60_000;

interface Entry {
  readonly expires: number;
  readonly options: Promise<Options>;
}

const cache = new WeakMap<Host, Map<'all' | 'rules' | 'inspector', Entry>>();

/**
 * The Authorization plugin's catalogue (`authorizationOptions`), read once
 * and kept for the routes that list it: the Permission Set, inspector,
 * grantable and rule settings pages' `options`.
 *
 * Application change (ITAM, 2026-12-18): reading it described every
 * registered Collection on its own, four metadata and catalogue queries
 * each, so every one of those requests ran some 119 SQL statements. What it
 * answers is the same for every reader — the resources, sections and record
 * access registered at startup, and the fields of the application's
 * Collections, which change only with a migration — so one reading serves
 * them all. It is read again after `AUTHORIZATION_OPTIONS_TTL_MS`, for a
 * migration run by another process while this one keeps serving, and at
 * once after a failed reading.
 */
export function cachedAuthorizationOptions(
  host: Host,
  options: {
    readonly rules?: boolean;
    /** The permission check's catalogue: every registered Collection listed, see `withRegisteredCollections`. */
    readonly inspector?: DatabaseManager;
  } = {},
  now: number = Date.now(),
): Promise<Options> {
  const key = options.inspector ? 'inspector' : options.rules ? 'rules' : 'all';
  let entries = cache.get(host);
  if (!entries) {
    entries = new Map();
    cache.set(host, entries);
  }
  const cached = entries.get(key);
  if (cached && cached.expires > now) return cached.options;
  // The permission check lists every registered Collection (see
  // withRegisteredCollections); only the rule pages' catalogue gets the data
  // scope fields: the full one also feeds the grantable options any
  // signed-in person reads, which must keep the plugin's answer (see
  // withQualifiedScopeFields).
  const database = options.inspector;
  const reading = database
    ? authorizationOptions(host).then((read) =>
        withRegisteredCollections(read, host, database),
      )
    : options.rules
      ? authorizationOptions(host, { rules: true }).then((read) =>
          withQualifiedScopeFields(host, read),
        )
      : authorizationOptions(host);
  const entry: Entry = {
    expires: now + AUTHORIZATION_OPTIONS_TTL_MS,
    options: reading,
  };
  entries.set(key, entry);
  const owner = entries;
  reading.catch(() => {
    if (owner.get(key) === entry) owner.delete(key);
  });
  return reading;
}

type Scope = NonNullable<
  Options['sections'][number]['subsections'][number]['resources'][number]['dataScopes']
>[string][number];

/**
 * The catalogue with the fields of every data scope on a connection-qualified
 * Collection filled in.
 *
 * Application change (ITAM, 2026-12-19): ITAM registers its Collections as
 * `main.devices`, the id its routes and stored grants name, but the plugin
 * describes a data scope's Collection by asking the main connection for that
 * literal name, which it does not know. Every `itam.<collection>` scope came
 * back with no fields, so the Custom Filter of the sharing, restriction and
 * default-access rules had nothing to choose and could never be applied.
 * Only the scopes are filled, the way the plugin fills them for a bare name:
 * its fields, and the record access whose required fields they now satisfy.
 * The catalogue's own `collections` list is left as it was, so the rule pages
 * do not start offering ITAM's tables as targets beside their composites.
 * Only the rules catalogue (`rules: true`), read by the rule settings pages
 * behind their settings guards, is filled: the full catalogue is also
 * narrowed into `permissionSets/grantableOptions`, which any signed-in person
 * reads, and filling it there would list every field name of each operation
 * they hold, cost fields included.
 * Remove this once the plugin describes qualified names itself.
 */
async function withQualifiedScopeFields(
  host: Host,
  options: Options,
): Promise<Options> {
  const connection = databaseHost(host.database)?.connection;
  if (!connection) return options;
  const resources = options.sections.flatMap((section) =>
    section.subsections.flatMap((subsection) => subsection.resources),
  );
  const unfilled = new Set(
    resources
      .flatMap((resource) => Object.values(resource.dataScopes ?? {}).flat())
      .filter((scope) => !scope.fields.length)
      .map((scope) => scope.collection),
  );
  const described = new Map<string, readonly string[]>();
  for (const collection of unfilled) {
    const [source, name] = collection.split('.');
    if (
      name === undefined ||
      source !== connection.name ||
      !host.database.collections.has(collection)
    )
      continue;
    const fields = (await describeCollection(connection, name))?.fields;
    if (fields?.length) described.set(collection, fields);
  }
  if (!described.size) return options;

  const fill = (resource: string, action: string, scope: Scope): Scope => {
    const fields = scope.fields.length
      ? undefined
      : described.get(scope.collection);
    if (!fields) return scope;
    const allowed = host.compositeResources
      .getAction(resource, action)
      ?.dataScopes?.find((entry) => entry.key === scope.key)?.options;
    const recordAccess = host.recordAccess
      .listFor(scope.collection)
      .filter((definition) => {
        const required = Reflect.get(definition, 'requiredFields') as unknown;
        return (
          required === undefined ||
          (Array.isArray(required) &&
            required.every(
              (field) => typeof field === 'string' && fields.includes(field),
            ))
        );
      })
      .filter((definition) => !allowed || allowed.includes(definition.key))
      .map((definition) => definition.key);
    return { ...scope, fields, recordAccess };
  };
  return {
    ...options,
    sections: options.sections.map((section) => ({
      ...section,
      subsections: section.subsections.map((subsection) => ({
        ...subsection,
        resources: subsection.resources.map((resource) =>
          resource.dataScopes
            ? {
                ...resource,
                dataScopes: Object.fromEntries(
                  Object.entries(resource.dataScopes).map(
                    ([action, scopes]) => [
                      action,
                      scopes.map((scope) => fill(resource.id, action, scope)),
                    ],
                  ),
                ),
              }
            : resource,
        ),
      })),
    })),
  };
}

const RELATION_TYPES = new Set([
  'belongsTo',
  'hasOne',
  'hasMany',
  'belongsToMany',
]);

/**
 * The catalogue with every Collection registered with authorization in its
 * `collections`, each with its non-relation fields, as the plugin lists one.
 *
 * Application change (ITAM, 2026-12-18): the plugin describes a registered
 * Collection by the name it was registered under, and this application
 * registers its own connection-qualified (`main.devices`, the id a grant and
 * a request name), which the connection does not resolve; so the catalogue
 * listed no table at all and the permission check could neither show nor
 * check what a role may read. A Collection the plugin did describe is kept
 * as it is; any other is described here by its name on its connection.
 */
export async function withRegisteredCollections(
  options: Options,
  host: Host,
  database: DatabaseManager,
): Promise<Options> {
  const listed = new Set(options.collections.map((item) => item.name));
  const added: CatalogCollection[] = [];
  for (const definition of host.database.collections.list()) {
    if (listed.has(definition.name)) continue;
    const [source, bare] = definition.name.includes('.')
      ? definition.name.split('.', 2)
      : [undefined, definition.name];
    let described;
    try {
      described = await database.connection(source).collections.get(bare);
    } catch {
      // A connection this process does not have: nothing to describe.
      continue;
    }
    if (!described) continue;
    added.push({
      name: definition.name,
      title: catalogTitle(definition.title, definition.name),
      fields: (described.fields ?? [])
        .filter((field) => !RELATION_TYPES.has(field.type))
        .map((field) => field.name),
    });
  }
  return added.length
    ? { ...options, collections: [...options.collections, ...added] }
    : options;
}

/** A registered title as the catalogue gives one: a plain string, or a key in its namespace. */
function catalogTitle(
  title: AuthorizationTitle | undefined,
  fallback: string,
): CatalogCollection['title'] {
  if (title === undefined || typeof title === 'string')
    return title ?? fallback;
  return { ...title, defaultValue: fallback };
}
