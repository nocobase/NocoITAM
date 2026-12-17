import {
  globalSearchToken,
  type GlobalSearchReader,
} from '@nocobase/app-plugin-global-search/server/tokens';
import { databaseManagerToken } from '@nocobase/db';
import type { ServiceContainer } from '@nocobase/service-provider';

import { maybeDecide, type ItamContext } from '../../routes/itam/http.js';
import { scopeFor } from './ai-bridge.js';
import { createDomainAccess } from './domains.js';
import { nameOf, referenceNames } from './reference-names.js';

/**
 * What the global search looks through, in the order its groups read. A
 * group is one list page: stock items are three, one per kind, because each
 * kind is its own page and "show all" opens that page. The client's
 * `SEARCH_PAGES` (`client/lib/itam/search.ts`) keys the same groups to
 * their pages.
 */
export const SEARCH_GROUPS: readonly {
  readonly key: string;
  readonly collection: string;
  readonly filter?: Readonly<Record<string, string>>;
}[] = [
  { key: 'devices', collection: 'devices' },
  { key: 'people', collection: 'people' },
  {
    key: 'accessories',
    collection: 'stockItems',
    filter: { kind: 'accessory' },
  },
  {
    key: 'consumables',
    collection: 'stockItems',
    filter: { kind: 'consumable' },
  },
  {
    key: 'components',
    collection: 'stockItems',
    filter: { kind: 'component' },
  },
  { key: 'entitlements', collection: 'entitlements' },
  { key: 'purchaseOrders', collection: 'purchaseOrders' },
  { key: 'repairs', collection: 'repairs' },
  { key: 'disposals', collection: 'disposals' },
  { key: 'auditTasks', collection: 'auditTasks' },
  { key: 'models', collection: 'models' },
  { key: 'softwareProducts', collection: 'softwareProducts' },
  { key: 'vendors', collection: 'vendors' },
  { key: 'locations', collection: 'locations' },
  { key: 'departments', collection: 'departments' },
  { key: 'categories', collection: 'categories' },
  { key: 'manufacturers', collection: 'manufacturers' },
];

/**
 * What a result needs to name itself and say what it is: the fields the
 * pages label records with, and a couple that tell two of a name apart.
 * Anything the caller may not read is already gone from the row.
 */
const SEARCH_FIELDS = [
  'id',
  'deviceNo',
  'orderNo',
  'disposalNo',
  'repairNo',
  'faultDescription',
  'name',
  'serialNo',
  'status',
  'kind',
  'employeeNo',
  'email',
  'code',
  'appliesTo',
] as const;

/**
 * References a result reads by name beside its own fields: what a device or
 * a stock item is a model of, what an entitlement licenses. A search can
 * match through them (`searchByReference`), so the result says so.
 */
const NAMED_REFERENCES = {
  modelId: 'modelName',
  softwareProductId: 'productName',
} as const;

/**
 * Registers ITAM's lists with the global search plugin (2026-12-11; until
 * then `GET /itam/workbench/search`). Each group is read under the reader's
 * own `read` and left out when they hold none, so a reader is never refused
 * for a list they were not asking about — and never shown a record their
 * pages would not list. The search box decides through its request, as
 * every route does; without one, as `scopeFor` decides for Asset Steward's
 * tools, which reaches the same decision (`decideWith`).
 *
 * The plugin's own agent tool is turned off: Asset Steward's scope sets its
 * tool list, which would replace the plugin's anyway, and `itam_search`
 * finds by words too, and by fields, views and ids besides.
 *
 * Returns the function that removes them again, for the provider's
 * `shutdown()`.
 */
export function registerItamGlobalSearch(
  container: ServiceContainer,
): () => void {
  const registry = container.resolve(globalSearchToken);
  const database = container.resolve(databaseManagerToken);
  const domains = createDomainAccess(container);
  // One decision per collection and search, however many groups read it
  // (the three stock item kinds) and whatever a row names.
  const decisions = new WeakMap<
    GlobalSearchReader,
    Map<string, ReturnType<typeof maybeDecide>>
  >();
  const decide = (reader: GlobalSearchReader, collection: string) => {
    let byCollection = decisions.get(reader);
    if (!byCollection) {
      byCollection = new Map();
      decisions.set(reader, byCollection);
    }
    let decision = byCollection.get(collection);
    if (!decision) {
      decision = reader.request
        ? maybeDecide(reader.request as ItamContext, collection, 'read')
        : scopeFor(container, reader.userId)
            .may(collection, 'read')
            .then((conditions) => conditions ?? undefined);
      byCollection.set(collection, decision);
    }
    return decision;
  };
  registry.offerAgentTool(false);

  const releases = SEARCH_GROUPS.map((group) =>
    registry.register({
      key: group.key,
      search: async (reader, q, limit) => {
        const conditions = await decide(reader, group.collection);
        if (!conditions) return null;
        const result = await domains.list(
          group.collection,
          { q, serverFilter: group.filter, page: 1, pageSize: limit },
          conditions,
        );
        if (result.total === 0) return { total: 0, rows: [] };
        // Only the references, so only their names are looked up — and
        // only where the caller may read the collection they name.
        const referenced = result.data.map((row) =>
          Object.fromEntries(
            Object.keys(NAMED_REFERENCES)
              .filter((field) => row[field] !== undefined)
              .map((field) => [field, row[field]]),
          ),
        );
        const names = await referenceNames(database, referenced, {
          readable: async (collection) =>
            Boolean(await decide(reader, collection)),
        });
        return {
          total: result.total,
          rows: result.data.map((row, index) => ({
            ...Object.fromEntries(
              SEARCH_FIELDS.filter((field) => row[field] !== undefined).map(
                (field) => [field, row[field]],
              ),
            ),
            ...Object.fromEntries(
              Object.entries(NAMED_REFERENCES)
                .filter(([field]) => typeof row[field] === 'string')
                .map(([field, key]) => [
                  key,
                  nameOf(names, referenced[index] ?? {}, field),
                ]),
            ),
          })),
        };
      },
    }),
  );
  return () => {
    for (const release of releases) release();
    registry.offerAgentTool(true);
  };
}
