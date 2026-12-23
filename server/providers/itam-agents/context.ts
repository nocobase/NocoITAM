import {
  createAppAuthorization,
  authorizationToken,
} from '@nocobase/app-plugin-authorization/server';
import { databaseManagerToken } from '@nocobase/db';
import type { ServiceContainer } from '@nocobase/service-provider';
import { authorizationConfig } from '../../config/authorization.js';
import { registerItamResources, decideWith } from '../itam/authz-resources.js';
import { matchRows } from '../itam/matching.js';
import type { ReadDecision } from '../itam/read-visibility.js';
import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';

/**
 * What a message's page context may name on ITAM (the plugin keeps only ids;
 * each kind's owner says what they are): a record of each collection with a
 * page, by its number or name, linking to that page.
 */

interface Kind {
  readonly table: string;
  /** The columns that name a record, joined by a space. */
  readonly title: readonly string[];
  /** The number a person calls it by, when it has one. */
  readonly key?: string;
  /** The application path of its page. */
  readonly path: (row: Record<string, unknown>) => string;
}

const STOCK_ROUTES: Readonly<Record<string, string>> = {
  accessory: 'accessories',
  consumable: 'consumables',
  component: 'components',
};

const page =
  (route: string) =>
  (row: Record<string, unknown>): string =>
    `/${route}/${String(row.id)}`;

export const CONTEXT_KINDS: Readonly<Record<string, Kind>> = {
  devices: {
    table: 'devices',
    title: ['deviceNo', 'name'],
    key: 'deviceNo',
    path: page('devices'),
  },
  stockItems: {
    table: 'stockItems',
    title: ['name'],
    path: (row) =>
      `/${STOCK_ROUTES[String(row.kind)] ?? 'accessories'}/${String(row.id)}`,
  },
  entitlements: {
    table: 'entitlements',
    title: ['name'],
    path: page('entitlements'),
  },
  purchaseOrders: {
    table: 'purchaseOrders',
    title: ['orderNo'],
    key: 'orderNo',
    path: page('purchases'),
  },
  auditTasks: {
    table: 'auditTasks',
    title: ['name'],
    path: page('audits'),
  },
  disposals: {
    table: 'disposals',
    title: ['disposalNo'],
    key: 'disposalNo',
    path: page('disposals'),
  },
  repairs: {
    table: 'repairs',
    title: ['repairNo'],
    key: 'repairNo',
    path: page('repairs'),
  },
  people: { table: 'people', title: ['name'], path: page('people') },
  models: { table: 'models', title: ['name'], path: page('models') },
  softwareProducts: {
    table: 'softwareProducts',
    title: ['name'],
    path: page('software-products'),
  },
  categories: {
    table: 'categories',
    title: ['name'],
    path: page('categories'),
  },
  manufacturers: {
    table: 'manufacturers',
    title: ['name'],
    path: page('manufacturers'),
  },
  vendors: { table: 'vendors', title: ['name'], path: page('vendors') },
  locations: { table: 'locations', title: ['name'], path: page('locations') },
  departments: {
    table: 'departments',
    title: ['name'],
    path: page('departments'),
  },
};

type ContextRead = (
  conn: DatabaseConnection,
  userId: string,
  kind: string,
) => ReturnType<ReadDecision>;

// SQLite cannot open a second read while the Agents plugin saves a message.
// Give the standard authorization engine the same transaction, with fresh
// plugin instances (their stores bind to a connection during setup).
export function contextRead(container: ServiceContainer): ContextRead {
  return async (connection, id, collection) => {
    const database = container.resolve(databaseManagerToken);
    const current = container.resolve(authorizationToken);
    const authz = createAppAuthorization({
      connection,
      database,
      config: authorizationConfig(),
    });
    registerItamResources(authz, database);
    const principal = { type: 'user', id };
    const user = current.subjects.get('user');
    if (user) {
      if (!(await user.filterActive([id], connection)).includes(id)) return;
      authz.subjects.add('user', user);
    }
    const scope = authz.for({
      principal,
      subjects: [
        { type: 'authenticated', id: '*' },
        ...(await current.subjects.resolveFor(principal)),
      ],
    });
    return decideWith(scope.authorize.bind(scope), collection, 'read');
  };
}

interface ResolvedRecord {
  readonly title: string;
  /** The title without its number, which a link shows apart; the title when that leaves nothing. */
  readonly name: string;
  readonly key: string | null;
  /** The application path of its page, without the base path. */
  readonly path: string;
}

/** The records of `kind` among `ids` the person may read, as they are named. */
export async function resolveRecords(
  conn: DatabaseConnection,
  read: ContextRead,
  userId: string,
  kind: string,
  ids: readonly string[],
): Promise<Map<string, ResolvedRecord>> {
  const resolved = new Map<string, ResolvedRecord>();
  const definition = CONTEXT_KINDS[kind];
  if (!definition || !ids.length) return resolved;
  const rows = await matchRows<Record<string, unknown>>(
    conn,
    (collection) => read(conn, userId, collection),
    definition.table,
    kind === 'stockItems' ? ['kind'] : [],
    definition.title,
    true,
    ids,
  );
  for (const row of rows) {
    const join = (columns: readonly string[]) =>
      columns
        .map((column) => row[column])
        .filter((value) => value != null && value !== '')
        .map(String)
        .join(' ');
    const title = join(definition.title) || String(row.id);
    resolved.set(String(row.id), {
      title,
      name:
        join(definition.title.filter((column) => column !== definition.key)) ||
        title,
      key:
        definition.key && row[definition.key] != null
          ? String(row[definition.key])
          : null,
      path: definition.path(row),
    });
  }
  return resolved;
}

export function registerContextKinds(
  agents: Agents,
  read: ContextRead,
  basePath: string,
): (() => void)[] {
  return Object.keys(CONTEXT_KINDS).map((kind) =>
    agents.conversations.contextKinds.register(
      kind,
      async (conn: DatabaseConnection, userId: string, ids) => {
        const records = await resolveRecords(conn, read, userId, kind, ids);
        return new Map(
          [...records].map(([id, record]) => [
            id,
            {
              title: record.title,
              key: record.key,
              url: `${basePath}${record.path}`,
            },
          ]),
        );
      },
    ),
  );
}

/**
 * The same records as what a conversation is tied to (2026-12-11): its
 * details list them, and a conversation started from a record's page is
 * tied to that record (`client/lib/itam/conversation-links.tsx`). The owner
 * may tie only what they may read; a link's address is the application
 * path, which the plugin resolves against the base path itself.
 */
export function registerLinkKinds(
  agents: Agents,
  read: ContextRead,
): (() => void)[] {
  return Object.keys(CONTEXT_KINDS).map((kind) =>
    agents.conversations.links.registerKind({
      key: kind,
      async resolve(conn, userId, ids) {
        const records = await resolveRecords(conn, read, userId, kind, ids);
        return new Map(
          [...records].map(([id, record]) => [
            id,
            {
              key: record.key,
              title: record.name,
              status: null,
              url: record.path,
            },
          ]),
        );
      },
    }),
  );
}
