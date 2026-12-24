import type { DatabaseConnection } from '@nocobase/db';

// The portable query adapter doesn't expose locking reads. Bind identifiers
// separately from values on the transaction's Knex client.
interface Transaction {
  raw(sql: string, bindings: readonly unknown[]): Promise<unknown>;
}

export async function lockRows(
  tx: DatabaseConnection,
  table: string,
  ids: readonly string[],
): Promise<void> {
  if (!ids.length || tx.dialect === 'sqlite') return;
  const client = await tx.client<Transaction>();
  await client.raw(
    `select id from ?? where id in (${ids.map(() => '?').join(',')}) order by id for update`,
    [table.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()), ...ids],
  );
}

// A sequence may have no row yet. Serialize its creation as well as
// subsequent allocations, until the business record commits or rolls back.
export async function lockSequence(tx: DatabaseConnection, kind: string) {
  if (tx.dialect !== 'postgres') return;
  const client = await tx.client<Transaction>();
  await client.raw('select pg_advisory_xact_lock(hashtext(?))', [
    'itam.numberSequences.' + kind,
  ]);
}
