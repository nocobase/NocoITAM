import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import type { DatabaseManager } from '@nocobase/db';

import { compileAuthzScope, outputFields } from './authz-filter.js';
import { findItamCollection } from './collections.js';

export type ReadDecision = (
  collection: string,
) => Promise<DatabaseAuthorizationConditions | undefined>;

export function readableFields(
  collection: string,
  conditions: DatabaseAuthorizationConditions,
) {
  return new Set(
    outputFields(findItamCollection(collection)?.fields ?? [], conditions),
  );
}

/** Resolve a page's references together. Only unrestricted scopes can cover deleted sources. */
export async function relatedFields(
  database: DatabaseManager,
  read: ReadDecision,
  collection: string,
  ids: readonly string[],
) {
  const visible = new Map<string, ReadonlySet<string>>();
  if (!ids.length) return visible;
  const conditions = await read(collection);
  if (!conditions) return visible;
  const fields = readableFields(collection, conditions);
  if (conditions.scope === true) {
    for (const id of ids) visible.set(id, fields);
    return visible;
  }
  const rows = await database
    .query()
    .selectFrom(collection)
    .select('id')
    .where('id', 'in', [...new Set(ids)])
    .where((eb) => compileAuthzScope(eb, conditions.scope))
    .execute<{ id: string }>();
  for (const row of rows) visible.set(row.id, fields);
  return visible;
}

export function totalField(collection: string) {
  if (collection === 'purchaseOrders') return 'estimatedTotal';
  if (collection === 'disposals') return 'bookValueTotal';
  return undefined;
}
