import { authorizationOptions } from '@nocobase/app-plugin-authorization/server/route-kit';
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
  const database = options.inspector;
  const reading = database
    ? authorizationOptions(host).then((read) =>
        withRegisteredCollections(read, host, database),
      )
    : authorizationOptions(host, { rules: options.rules });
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
