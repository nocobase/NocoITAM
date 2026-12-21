import { describeCollection } from '@nocobase/app-plugin-authorization/server/extension';
import { databaseHost } from '@nocobase/app-plugin-authorization/server/route-kit';
import type { DatabaseManager } from '@nocobase/db';

/**
 * Lets the Authorization plugin describe the Collections this application
 * registers by their connection-qualified name (`main.devices`).
 *
 * The plugin decides on such a name (`collectionResolver`), but the
 * description its catalogue and its rule validation read asks the default
 * connection for the literal name, which it does not know: a sharing,
 * restriction or default-access rule then has no fields for its Custom
 * Filter, and the permission check lists no data table (found 2026-12-18
 * in Authorization beta.46, still so in 3.0.0-beta.2). Only names with a
 * connection in front are answered here; a bare one stays the plugin's.
 *
 * Remove this once `describe` in the plugin's `server/database/plugin.ts`
 * resolves a qualified name itself:
 * `tests/server/authorization-rule-filter-fields.test.ts` passes without it.
 */
export function describeQualifiedCollections(
  api: Parameters<typeof databaseHost>[0],
  database: DatabaseManager,
): void {
  const host = databaseHost(api);
  if (!host) return;
  const own = host.describe.bind(host);
  host.describe = async (name) => {
    const [source, collection, ...rest] = name.split('.');
    if (collection === undefined || rest.length || !api.collections.has(name))
      return own(name);
    let connection;
    try {
      connection = database.connection(source);
    } catch {
      // A connection this process does not have: nothing to describe.
      return undefined;
    }
    const described = await describeCollection(connection, collection);
    return (
      described && {
        ...described,
        name,
        relations: Object.fromEntries(
          Object.entries(described.relations ?? {}).map(([key, relation]) => [
            key,
            {
              ...relation,
              target: `${source}.${relation.target}`,
              ...(relation.through
                ? { through: `${source}.${relation.through}` }
                : {}),
            },
          ]),
        ),
      }
    );
  };
}
