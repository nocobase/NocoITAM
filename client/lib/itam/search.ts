import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import {
  useGlobalSearch,
  type GlobalSearchIcon,
} from '@nocobase/app-plugin-global-search/client';
import { useEffect, useMemo } from 'react';

import { useRouteTree } from '../../routing/route-context.js';
import { useItamRecord, type ItamRecord } from './api.js';
import { text } from './format.js';
import { recordOrTabTarget } from './record-view.js';
import { referenceLabel } from './references.js';

/**
 * The list page each search group belongs to: its collection, its route,
 * the navigation title that names it, and the enum its status reads
 * through, if any. The server's `SEARCH_GROUPS`
 * (`server/providers/itam/global-search.ts`) lists the same keys in the
 * order they read.
 */
export const SEARCH_PAGES: Readonly<
  Record<
    string,
    {
      readonly collection: string;
      readonly route: string;
      readonly title: string;
      readonly status?: string;
    }
  >
> = {
  devices: {
    collection: 'devices',
    route: 'devices',
    title: 'navigation.devices',
    status: 'deviceStatus',
  },
  people: { collection: 'people', route: 'people', title: 'navigation.people' },
  accessories: {
    collection: 'stockItems',
    route: 'accessories',
    title: 'navigation.accessories',
  },
  consumables: {
    collection: 'stockItems',
    route: 'consumables',
    title: 'navigation.consumables',
  },
  components: {
    collection: 'stockItems',
    route: 'components',
    title: 'navigation.components',
  },
  entitlements: {
    collection: 'entitlements',
    route: 'entitlements',
    title: 'navigation.entitlements',
  },
  purchaseOrders: {
    collection: 'purchaseOrders',
    route: 'purchases',
    title: 'navigation.procurement',
    status: 'poStatus',
  },
  repairs: {
    collection: 'repairs',
    route: 'repairs',
    title: 'navigation.repairs',
  },
  disposals: {
    collection: 'disposals',
    route: 'disposals',
    title: 'navigation.disposals',
    status: 'disposalStatus',
  },
  auditTasks: {
    collection: 'auditTasks',
    route: 'audits',
    title: 'navigation.audits',
    status: 'auditStatus',
  },
  models: { collection: 'models', route: 'models', title: 'navigation.models' },
  softwareProducts: {
    collection: 'softwareProducts',
    route: 'software-products',
    title: 'navigation.softwareProducts',
  },
  vendors: {
    collection: 'vendors',
    route: 'vendors',
    title: 'navigation.vendors',
  },
  locations: {
    collection: 'locations',
    route: 'locations',
    title: 'navigation.locations',
  },
  departments: {
    collection: 'departments',
    route: 'departments',
    title: 'navigation.departments',
  },
  categories: {
    collection: 'categories',
    route: 'categories',
    title: 'navigation.categories',
  },
  manufacturers: {
    collection: 'manufacturers',
    route: 'manufacturers',
    title: 'navigation.manufacturers',
  },
};

/**
 * The URL parameters a list reads "the records Asset Steward found" from: their ids
 * and the one line saying what they are. A list given `ids` shows those
 * records only, as a table, under a strip that names them and clears them.
 */
export const FOUND_IDS = 'ids';
export const FOUND_TITLE = 'found';

/** The ids a list was handed, or none. */
export function foundIds(params: URLSearchParams): string[] | undefined {
  const ids = params.get(FOUND_IDS)?.split(',').filter(Boolean);
  return ids && ids.length > 0 ? ids : undefined;
}

/**
 * The second line of a result: what tells two of a name apart. A status
 * reads through its enum.
 */
const DETAIL_FIELDS: Readonly<Record<string, readonly string[]>> = {
  // The model first: "MacBook" finds a device through it (the server's
  // `searchByReference`), and the row should say why it matched.
  devices: ['modelName', 'serialNo', 'status'],
  stockItems: ['modelName'],
  entitlements: ['productName'],
  people: ['employeeNo', 'email'],
  purchaseOrders: ['status'],
  repairs: ['faultDescription'],
  disposals: ['status'],
  auditTasks: ['status'],
  models: ['code'],
  departments: ['code'],
  vendors: ['email'],
};

/** How a result of search group `key` is headed. */
export function searchRowTitle(key: string, row: ItamRecord): string {
  const collection = SEARCH_PAGES[key]?.collection ?? key;
  // A repair is named by its fault elsewhere; here its number heads it,
  // and the fault is the line under it.
  return collection === 'repairs' && row.repairNo
    ? text(row.repairNo)
    : referenceLabel(collection, row);
}

/** The line beside a result's heading, or an empty string. */
export function searchRowDetail(
  key: string,
  row: ItamRecord,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  const page = SEARCH_PAGES[key];
  return (DETAIL_FIELDS[page?.collection ?? ''] ?? [])
    .map((field) => {
      const raw = text(row[field]);
      if (!raw) return '';
      return field === 'status' && page?.status
        ? t(`enums.${page.status}.${raw}`, { defaultValue: raw })
        : raw;
    })
    .filter(Boolean)
    .join(' · ');
}

/** Every route of the tree, children included. */
function flatten(
  routes: readonly AppClientRegisteredRoute[],
): AppClientRegisteredRoute[] {
  return routes.flatMap((route) => [route, ...flatten(route.children ?? [])]);
}

/** A page's menu icon by its path, so a search group shows its list's icon. */
export function useRouteIcons(): ReadonlyMap<string, GlobalSearchIcon> {
  const routes = useRouteTree();
  return useMemo(
    () =>
      new Map(
        flatten(routes).flatMap((route) =>
          route.navigation?.icon
            ? [[route.path, route.navigation.icon as GlobalSearchIcon] as const]
            : [],
        ),
      ),
    [routes],
  );
}

/** The search group a record route belongs to, such as `devices`. */
function searchGroupOf(route: string): string | undefined {
  return Object.entries(SEARCH_PAGES).find(
    ([, page]) => page.route === route,
  )?.[0];
}

/**
 * Notes the record shown at `to` — a detail page's address, in the page or
 * the record drawer — as one the global search lists as opened lately. The
 * record is the query its page loads, so this asks for nothing more.
 */
export function useRememberRecord(to: string | undefined): void {
  const remember = useGlobalSearch()?.remember;
  const target = to ? recordOrTabTarget(to) : undefined;
  const group = target ? searchGroupOf(target.route) : undefined;
  const record = useItamRecord<ItamRecord>(
    target?.path ?? '',
    group ? target?.id : undefined,
  );
  const id = target?.id;
  const title =
    group && record.data ? searchRowTitle(group, record.data) : undefined;
  useEffect(() => {
    if (remember && group && id && title) remember({ group, id, title });
  }, [remember, group, id, title]);
}
