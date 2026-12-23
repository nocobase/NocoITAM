// @vitest-environment node
import { unrestricted } from '../../server/providers/itam/authz-filter.js';
import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';
import { describe, expect, it } from 'vitest';

import { registerLinkKinds } from '../../server/providers/itam-agents/context.js';

/**
 * What a conversation is tied to (2026-12-11): each of ITAM's record kinds
 * is a link kind of the Agents plugin, resolved for the conversation's
 * owner as its page context is — the record's number apart from its name,
 * its page as the application path, and nothing for someone who cannot read the collection.
 */
type Resolve = (
  conn: DatabaseConnection,
  userId: string,
  ids: readonly string[],
) => Promise<ReadonlyMap<string, unknown>>;

function registered(): Map<string, Resolve> {
  const kinds = new Map<string, Resolve>();
  const agents = {
    conversations: {
      links: {
        registerKind(kind: { key: string; resolve: Resolve }) {
          kinds.set(kind.key, kind.resolve);
          return () => kinds.delete(kind.key);
        },
      },
    },
  } as unknown as Agents;
  registerLinkKinds(agents, async (_, id, name) =>
    id === 'reader' && ['devices', 'purchaseOrders'].includes(name)
      ? unrestricted(name, 'read')
      : undefined,
  );
  return kinds;
}

/** A connection whose every query answers `rows`, recording the table it read. */
function connection(rows: Record<string, unknown>[]): {
  conn: DatabaseConnection;
  tables: string[];
} {
  const tables: string[] = [];
  const query = {
    selectFrom(table: string) {
      tables.push(table);
      return query;
    },
    select: () => query,
    where: () => query,
    execute: async () => rows,
  };
  return { conn: { query } as unknown as DatabaseConnection, tables };
}

describe('conversation link kinds', () => {
  it('registers every record kind a page context names', () => {
    const kinds = registered();
    expect([...kinds.keys()]).toEqual(
      expect.arrayContaining(['devices', 'people', 'purchaseOrders']),
    );
  });

  it('names a device by its name, its number apart, linking to its page', async () => {
    const { conn, tables } = connection([
      { id: 'd1', deviceNo: 'DE-000010', name: 'SH-LT-020' },
    ]);
    const views = await registered().get('devices')!(conn, 'reader', ['d1']);
    expect(tables).toEqual(['devices']);
    expect(views.get('d1')).toEqual({
      key: 'DE-000010',
      title: 'SH-LT-020',
      status: null,
      url: '/devices/d1',
    });
  });

  it('keeps the number as the title of a record that has no other name', async () => {
    const { conn } = connection([{ id: 'p1', orderNo: 'PO-000018' }]);
    const views = await registered().get('purchaseOrders')!(conn, 'reader', [
      'p1',
    ]);
    expect(views.get('p1')).toEqual({
      key: 'PO-000018',
      title: 'PO-000018',
      status: null,
      url: '/purchases/p1',
    });
  });

  it('resolves nothing for a collection the reader could not read', async () => {
    const { conn, tables } = connection([{ id: 'x1', name: 'Someone' }]);
    const kinds = registered();
    expect((await kinds.get('people')!(conn, 'reader', ['x1'])).size).toBe(0);
    expect((await kinds.get('devices')!(conn, 'stranger', ['x1'])).size).toBe(
      0,
    );
    expect(tables).toEqual([]);
  });
});
