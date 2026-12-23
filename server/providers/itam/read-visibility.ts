import type { Row } from './collection-query.js';
import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import type { DatabaseManager, ExpressionBuilder } from '@nocobase/db';

import { compileAuthzScope, outputFields, pickFields } from './authz-filter.js';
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

/** One operation's decisions. Keep each joined table's filter in its own
 * subquery so that unqualified fields (especially id) stay unambiguous. */
export async function readSet(
  read: ReadDecision,
  collections: readonly string[],
) {
  const grants = new Map(
    await Promise.all(
      [...new Set(collections)].map(
        async (name) => [name, await read(name)] as const,
      ),
    ),
  );
  const can = (name: string, ...fields: string[]) => {
    const grant = grants.get(name);
    return !!grant && outputFields(fields, grant).length === fields.length;
  };
  const within =
    (name: string, column = name + '.id', ...fields: string[]) =>
    (eb: ExpressionBuilder) => {
      const grant = grants.get(name);
      if (!grant || !can(name, 'id', ...fields)) return eb(column, 'in', []);
      if (grant.scope === true && column === name + '.id') return eb.and([]);
      return eb(
        column,
        'in',
        eb
          .selectFrom(name)
          .select('id')
          .where((inner) => compileAuthzScope(inner, grant.scope)),
      );
    };
  const project = (row: Row, sources: Record<string, string[]>) =>
    pickFields(
      row,
      Object.entries(sources).flatMap(([name, fields]) => {
        const grant = grants.get(name);
        return grant ? outputFields(fields, grant) : [];
      }),
    );
  return { can, within, project, get: (name: string) => grants.get(name) };
}
export type ReadSet = Awaited<ReturnType<typeof readSet>>;
export const purchaseSources = ['purchaseReceipts', 'purchaseOrderLines'];
export const canPrice = (access: ReadSet) =>
  access.can(
    'purchaseReceipts',
    'id',
    'generatedId',
    'generatedType',
    'lineId',
    'quantity',
  ) && access.can('purchaseOrderLines', 'id', 'unitPrice');

/** A child must expose its link to the parent. Check scoped IDs in one batch. */
export async function visibleChildren(
  database: DatabaseManager,
  read: ReadDecision,
  collection: string,
  rows: readonly Row[],
  ...links: string[]
) {
  const visible = await relatedFields(
    database,
    read,
    collection,
    rows.map((row) => String(row.id)),
  );
  return rows.flatMap((row) => {
    const fields = visible.get(String(row.id));
    return fields?.has('id') && links.every((key) => fields.has(key))
      ? [pickFields(row, [...fields]) as Row]
      : [];
  });
}

export async function visibleHoldings(
  database: DatabaseManager,
  read: ReadDecision,
  collection: 'stockHoldings' | 'entitlementSeats',
  rows: readonly Row[],
) {
  const seats = collection === 'entitlementSeats';
  const children = await visibleChildren(
    database,
    read,
    collection,
    rows,
    'holderId',
    'holderType',
    ...(seats ? ['entitlementId', 'releasedAt'] : ['stockItemId']),
  );
  const result: Row[] = [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  const holders = new Map<string, Map<string, ReadonlySet<string>>>();
  for (const [type, name] of [
    ['person', 'people'],
    ['device', 'devices'],
    ['location', 'locations'],
  ]) {
    const ids = children
      .filter((row) => row.holderType === type && row.holderId)
      .map((row) => String(row.holderId));
    holders.set(type, await relatedFields(database, read, name, ids));
  }
  const keys =
    seats && (await readSet(read, ['entitlements', 'entitlementSeats']));
  for (const row of children) {
    const fields = holders
      .get(String(row.holderType))
      ?.get(String(row.holderId));
    if (row.holderId && !fields?.has('id')) continue;
    const original = byId.get(row.id);
    result.push({
      ...row,
      ...(keys &&
      keys.can('entitlements', 'productKey') &&
      keys.get('entitlementSeats')?.fieldAccess?.output === '*'
        ? {
            productKey: original?.productKey,
            hasProductKey: original?.hasProductKey,
          }
        : {}),
      ...(seats && fields?.has('employmentStatus')
        ? { holderLeft: original?.holderLeft }
        : {}),
    });
  }
  return result;
}
