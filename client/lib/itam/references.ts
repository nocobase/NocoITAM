import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import {
  listQueryParams,
  masterDataPath,
  useApi,
  type ItamRecord,
  type ListResponse,
} from './api.js';
import { deviceLabel, text } from './format.js';
import { masterDataByName } from './master-data.js';

/** API path and display label for every collection ids may point at. */
const DOMAIN_PATHS: Readonly<Record<string, { path: string; route: string }>> =
  {
    devices: { path: 'itam/devices', route: 'devices' },
    stockItems: { path: 'itam/stock', route: 'accessories' },
    entitlements: { path: 'itam/entitlements', route: 'entitlements' },
    purchaseOrders: { path: 'itam/purchase-orders', route: 'purchases' },
    repairs: { path: 'itam/repairs', route: 'repairs' },
    auditTasks: { path: 'itam/audits', route: 'audits' },
    disposals: { path: 'itam/disposals', route: 'disposals' },
    // Users have a directory but no page of their own. Picking from it
    // offers the people in IT; a name lookup answers for anybody.
    users: { path: 'itam/users', route: '' },
    // Not a collection: the people who may approve a kind of request, which
    // a submitter picks from (`filter.subject` says which kind).
    approvers: { path: 'itam/users/approvers', route: '' },
    // Likewise: the people a repair may be made the responsibility of,
    // which is whoever may finish one.
    repairOwners: { path: 'itam/users/repair-owners', route: '' },
  };

export function referencePath(collection: string): string {
  return DOMAIN_PATHS[collection]?.path ?? masterDataPath(collection);
}

export function referenceRoute(collection: string): string {
  return (
    DOMAIN_PATHS[collection]?.route ??
    masterDataByName(collection)?.route ??
    collection
  );
}

export function referenceLabel(collection: string, row: ItamRecord): string {
  if (collection === 'devices') return deviceLabel(row);
  if (collection === 'purchaseOrders') return text(row.orderNo);
  if (collection === 'disposals') return text(row.disposalNo);
  if (collection === 'repairs') return text(row.faultDescription);
  const nameField = masterDataByName(collection)?.nameField ?? 'name';
  return text(row[nameField] ?? row.id);
}

/**
 * Resolves ids to display names for the ids currently on screen — never the
 * whole collection. Ids are fetched in batches per collection and cached.
 */
export type ReferenceNames = ReadonlyMap<string, string>;

const BATCH = 100;

export function useReferenceNames(
  requests: readonly {
    collection: string;
    ids: readonly (string | null | undefined)[];
  }[],
): Record<string, ReferenceNames> {
  const api = useApi();
  const wanted = useMemo(() => {
    const result = new Map<string, string[]>();
    for (const request of requests) {
      const ids = new Set(result.get(request.collection) ?? []);
      for (const id of request.ids) if (id) ids.add(id);
      result.set(request.collection, [...ids].sort());
    }
    return result;
  }, [requests]);

  // Application change (ITAM, 2026-12-18): a tree's names (categories,
  // departments, locations) come from the whole tree when the page has it,
  // loaded or on its way — the query a node's path reads (`TreePath`) — so
  // a page showing both asks once rather than for the tree and then again
  // for the ids on it. A page without it asks for the ids alone: a name or
  // two is not worth the first 500 of a tree.
  const queryClient = useQueryClient();
  const readTree = (collection: string) =>
    api.request<ListResponse<ItamRecord>>({
      path: masterDataPath(collection),
      query: listQueryParams(TREE_QUERY),
    });
  const treeAtHand = (collection: string): boolean => {
    const state = queryClient.getQueryState(treeKey(collection));
    return (
      state !== undefined &&
      (state.data !== undefined || state.fetchStatus === 'fetching')
    );
  };
  const trees = [...wanted.keys()].filter(
    (collection) =>
      masterDataByName(collection)?.tree === true &&
      (wanted.get(collection)?.length ?? 0) > 0 &&
      treeAtHand(collection),
  );
  const treeQueries = useQueries({
    queries: trees.map((collection) => ({
      queryKey: treeKey(collection),
      queryFn: () => readTree(collection),
    })),
  });
  const treeRows = new Map<string, readonly ItamRecord[]>();
  trees.forEach((collection, index) => {
    const data = treeQueries[index]?.data?.data;
    if (data) treeRows.set(collection, data);
  });

  const batches: { collection: string; ids: string[] }[] = [];
  for (const [collection, all] of wanted) {
    // A tree still loading names nothing yet; one larger than its first
    // page leaves the ids it did not hold to be asked for.
    if (trees.includes(collection) && !treeRows.has(collection)) continue;
    const inTree = new Set(
      (treeRows.get(collection) ?? []).map((row) => row.id),
    );
    const ids = all.filter((id) => !inTree.has(id));
    for (let index = 0; index < ids.length; index += BATCH)
      batches.push({ collection, ids: ids.slice(index, index + BATCH) });
  }

  const queries = useQueries({
    queries: batches.map((batch) => ({
      queryKey: ['itam', referencePath(batch.collection), 'names', batch.ids],
      queryFn: async (): Promise<ListResponse<ItamRecord>> => {
        const byId = (ids: readonly string[]) =>
          api.request<ListResponse<ItamRecord>>({
            path: referencePath(batch.collection),
            query: listQueryParams({ ids, pageSize: BATCH }),
          });
        // A tree a child reads (`TreePath` beside the names) had not
        // started when this hook rendered, but has by the time this
        // runs: take the names from that read rather than ask twice.
        if (
          masterDataByName(batch.collection)?.tree !== true ||
          !treeAtHand(batch.collection)
        )
          return byId(batch.ids);
        const tree: ListResponse<ItamRecord> =
          queryClient.getQueryData<ListResponse<ItamRecord>>(
            treeKey(batch.collection),
          ) ??
          (await queryClient.fetchQuery({
            queryKey: treeKey(batch.collection),
            queryFn: () => readTree(batch.collection),
          }));
        const wantedIds = new Set(batch.ids);
        const found = tree.data.filter((row) => wantedIds.has(row.id));
        const held = new Set(found.map((row) => row.id));
        const rest = batch.ids.filter((id) => !held.has(id));
        if (rest.length === 0)
          return { data: found, total: found.length, page: 1, pageSize: BATCH };
        const more = await byId(rest);
        return { ...more, data: [...found, ...more.data] };
      },
      staleTime: 60_000,
    })),
  });

  // A collection's map appears once all its names have loaded — the tree
  // and every batch beside it — so a missing key means the record is gone
  // rather than still on its way (2026-12-18: an id past a tree's first
  // page read as deleted until its batch came back).
  const waiting = new Set(
    batches
      .filter((_, index) => !queries[index]?.data)
      .map((batch) => batch.collection),
  );
  const result: Record<string, Map<string, string>> = {};
  for (const [collection, rows] of treeRows) {
    if (waiting.has(collection)) continue;
    const ids = new Set(wanted.get(collection));
    const map = (result[collection] ??= new Map());
    for (const row of rows)
      if (ids.has(row.id)) map.set(row.id, referenceLabel(collection, row));
  }
  batches.forEach((batch, index) => {
    const data = queries[index]?.data?.data;
    if (!data || waiting.has(batch.collection)) return;
    const map = (result[batch.collection] ??= new Map());
    for (const row of data) {
      map.set(row.id, referenceLabel(batch.collection, row));
    }
  });
  return result;
}

/** The query a whole tree is read with, here and by a node's path (`TreePath`). */
export const TREE_QUERY = { pageSize: 500 } as const;

function treeKey(collection: string): readonly unknown[] {
  return ['itam', masterDataPath(collection), 'list', TREE_QUERY];
}
