import type { DatabaseManager } from '@nocobase/db';
import { expect, vi } from 'vitest';
import type { TestApp } from './test-app.js';

// Hold the first request at a child write. The second must queue behind
// the first on the parent, not reach the child table independently.
export async function overlappingWrites(
  app: TestApp,
  table:
    | 'entitlement_seats'
    | 'approvals'
    | 'audit_items'
    | 'purchase_receipts'
    | 'stock_movements',
  first: () => Promise<Response>,
  second: () => Promise<Response>,
) {
  const db = app.db.database;
  if (db.connection().dialect !== 'postgres')
    return Promise.all([first(), second()]);
  return queuedWrites(db, { table }, first, second);
}

// PostgreSQL only. Block a shared row or table until both transactions
// are queued, then release them and verify the second waited on the first.
export async function queuedWrites<T>(
  db: DatabaseManager,
  lock: { table: string; id?: string },
  first: () => Promise<T>,
  second: () => Promise<T>,
) {
  const requests: Promise<T>[] = [];
  let serialized = false;
  await db.transaction(async (tx) => {
    const client = await tx.client<{
      raw(
        sql: string,
        bindings?: string[],
      ): Promise<{ rows: { direct: boolean }[] }>;
    }>();
    if (lock.id !== undefined)
      await client.raw('select id from ?? where id = ? for update', [
        lock.table,
        lock.id,
      ]);
    else await client.raw('lock table ?? in share mode', [lock.table]);
    const waiters = async () =>
      (
        await client.raw(`
    with waiting as (
      select pid, pg_blocking_pids(pid) blockers from pg_locks where not granted
    ), direct as (
      select pid from waiting where pg_backend_pid() = any(blockers)
    )
    select pg_backend_pid() = any(blockers) as direct from waiting
    where pg_backend_pid() = any(blockers) or exists (
      select 1 from direct where direct.pid = any(blockers)
    )
  `)
      ).rows;
    requests.push(first());
    await vi.waitFor(async () => expect(await waiters()).toHaveLength(1));
    requests.push(second());
    await vi.waitFor(async () => {
      const rows = await waiters();
      expect(rows).toHaveLength(2);
      serialized = rows.some((row) => !row.direct);
    });
  });
  const responses = await Promise.all(requests);
  expect
    .soft(serialized, 'second request waited for the first transaction')
    .toBe(true);
  return responses;
}
