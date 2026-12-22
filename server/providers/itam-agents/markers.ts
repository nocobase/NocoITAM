import type { DatabaseManager } from '@nocobase/db';

/**
 * What ITAM put into the Agents plugin from code, once (template
 * 1.0.0-beta.64): a row of `itamSettings` per thing, keyed by a marker the
 * settings service never reads. Writing the marker before the thing means
 * an instance starting beside this one finds it (the second insert fails on
 * the key) and creates nothing, and a crash in between leaves nothing rather
 * than a second one later.
 */
export async function readMarker(
  database: DatabaseManager,
  key: string,
): Promise<Record<string, unknown> | null> {
  const row = await database
    .query()
    .selectFrom('itamSettings')
    .select('value')
    .where('key', '=', key)
    .executeTakeFirst<{ value: unknown }>();
  return row ? decode(row.value) : null;
}

function decode(raw: unknown): Record<string, unknown> {
  const value = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};
}

/** Several rows in one query, by key; one that is not there is absent. */
export async function readMarkers(
  database: DatabaseManager,
  keys: readonly string[],
): Promise<ReadonlyMap<string, Record<string, unknown>>> {
  const rows = await database
    .query()
    .selectFrom('itamSettings')
    .select(['key', 'value'])
    .where('key', 'in', [...keys])
    .execute<{ key: string; value: unknown }>();
  return new Map(rows.map((row) => [row.key, decode(row.value)]));
}

/** Claims a marker: false when it is there already (or another instance won). */
export async function claimMarker(
  database: DatabaseManager,
  key: string,
  value: Record<string, unknown>,
): Promise<boolean> {
  try {
    await database
      .query()
      .insertInto('itamSettings')
      .values({ key, value, updatedById: null, updatedAt: new Date() })
      .execute();
    return true;
  } catch {
    return false;
  }
}

export async function writeMarker(
  database: DatabaseManager,
  key: string,
  value: Record<string, unknown>,
): Promise<void> {
  await database
    .query()
    .updateTable('itamSettings')
    .set({ value, updatedAt: new Date() })
    .where('key', '=', key)
    .execute();
}
