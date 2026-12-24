import type {
  DatabaseConnection,
  DatabaseDriverRuntimeContext,
} from '@nocobase/db';

import { ValidationError } from './errors.js';

// The portable query adapter doesn't expose locking reads. Use only the
// caller's transaction client, with the application's physical table names.
type Client = ReturnType<DatabaseDriverRuntimeContext['getClient']>;
const physical = (table: string) =>
  table.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());

export async function lockRows(
  tx: DatabaseConnection,
  table: string,
  ids: readonly string[],
  mode: 'update' | 'no key update' = 'update',
): Promise<void> {
  // SQLite serializes transactions on the application's single connection.
  if (!ids.length || tx.dialect === 'sqlite') return;
  const client = await tx.client<Client>();
  const rows = client(physical(table))
    .select('id')
    .whereIn('id', [...new Set(ids)])
    .orderBy('id');
  // A device assignment may name another device. Non-key changes are
  // compatible with the target check, even for reciprocal assignments.
  if (mode === 'no key update' && tx.dialect === 'postgres')
    await rows.forNoKeyUpdate();
  else await rows.forUpdate();
}

// A sequence may have no row yet. Serialize its creation as well as
// subsequent allocations, until the business record commits or rolls back.
export async function lockSequence(tx: DatabaseConnection, kind: string) {
  if (tx.dialect !== 'postgres') return;
  const client = await tx.client<Client>();
  await client.raw('select pg_advisory_xact_lock(hashtext(?))', [
    'itam.numberSequences.' + kind,
  ]);
}

// Like the parent check of a foreign key: a writer can share a reference
// with other writers, but deletion needs FOR UPDATE before counting children.
// If deletion won, the locking read returns no row after it wakes up.
export async function lockReferences(
  tx: DatabaseConnection,
  table: string,
  ids: readonly string[],
  field: string | ((missingId: string) => string),
  message: string,
) {
  const keys = [...new Set(ids)];
  if (!keys.length) return;
  const client = await tx.client<Client>();
  const query = client(physical(table))
    .select('id')
    .whereIn('id', keys)
    .orderBy('id');
  if (tx.dialect === 'postgres') query.forKeyShare();
  else if (tx.dialect !== 'sqlite') query.forShare();
  const rows = await query;
  if (rows.length === keys.length) return;
  // Several fields can point to the same table (vendorId and lenderVendorId).
  // Use the locking read itself to identify which input lost its parent.
  const found = new Set(rows.map((row: { id: string }) => row.id));
  const missing = keys.find((id) => !found.has(id))!;
  throw new ValidationError(
    message,
    typeof field === 'string' ? field : field(missing),
  );
}
