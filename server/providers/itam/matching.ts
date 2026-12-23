import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import type { DatabaseManager, DatabaseConnection } from '@nocobase/db';

import { compileAuthzScope, outputFields } from './authz-filter.js';

export type ReadAccess = (
  collection: string,
) => Promise<DatabaseAuthorizationConditions | undefined>;

/** Match only on readable values. Every match returns an id, so it too must be readable. */
export async function matchRows<T>(
  database: DatabaseManager | DatabaseConnection,
  read: ReadAccess,
  collection: string,
  required: readonly string[],
  optional: readonly string[] = [],
  within: DatabaseAuthorizationConditions['scope'] = true,
  ids?: readonly string[],
): Promise<T[]> {
  const access = await read(collection);
  if (!access) return [];
  const fields = ['id', ...required];
  const columns = outputFields([...fields, ...optional], access);
  if (!fields.every((key) => columns.includes(key))) return [];
  const source =
    typeof database.query === 'function' ? database.query() : database.query;
  let query = source
    .selectFrom(collection)
    .select(columns)
    .where((eb) => compileAuthzScope(eb, access.scope));
  if (within !== true)
    query = query.where((eb) => compileAuthzScope(eb, within));
  if (ids) query = query.where('id', 'in', [...ids]);
  return query.execute<T>();
}
