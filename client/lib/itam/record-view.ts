import { masterDataPath } from './api.js';

/**
 * Which links point at a record the drawer can open, and what it needs to
 * name that record: the collection, the API path to load it from and the
 * translation prefix of its kind. The drawer then mounts the record's own
 * detail page (see `record-pages.ts`), so nothing about its fields is
 * registered here. Every collection with a detail page has an entry, keyed
 * by its route segment.
 *
 * Written out rather than read from the domains' modules (2026-12-19): the
 * shell resolves every link through this file, and importing those modules
 * for their paths and routes put their field definitions into every signed-in
 * page's download. `tests/logic/record-view.test.ts` checks the table
 * against them.
 */
interface RecordView {
  readonly collection: string;
  /** API path under /api, e.g. `itam/devices`. */
  readonly path: string;
  /** Route segment, e.g. `devices`. */
  readonly route: string;
  /** Translation prefix: `${i18n}.object` names the kind of record. */
  readonly i18n: string;
}

export interface RecordTarget extends RecordView {
  readonly id: string;
  /** The link as written, for the full page. */
  readonly to: string;
}

export const DOMAIN_VIEWS: readonly RecordView[] = [
  {
    collection: 'devices',
    path: 'itam/devices',
    route: 'devices',
    i18n: 'devices',
  },
  // Stock items share one API but route by kind, so each kind is a view.
  ...['accessories', 'consumables', 'components'].map((route) => ({
    collection: 'stockItems',
    path: 'itam/stock',
    route,
    i18n: route,
  })),
  {
    collection: 'entitlements',
    path: 'itam/entitlements',
    route: 'entitlements',
    i18n: 'entitlements',
  },
  {
    collection: 'purchaseOrders',
    path: 'itam/purchase-orders',
    route: 'purchases',
    i18n: 'procurement',
  },
  {
    collection: 'auditTasks',
    path: 'itam/audits',
    route: 'audits',
    i18n: 'audits',
  },
  {
    collection: 'disposals',
    path: 'itam/disposals',
    route: 'disposals',
    i18n: 'disposals',
  },
  {
    collection: 'repairs',
    path: 'itam/repairs',
    route: 'repairs',
    i18n: 'repairs',
  },
];

/** Master data's collections with a detail page, as `MASTER_DATA` lists them. */
export const MASTER_VIEWS: readonly Omit<RecordView, 'path'>[] = [
  {
    collection: 'manufacturers',
    route: 'manufacturers',
    i18n: 'manufacturers',
  },
  { collection: 'vendors', route: 'vendors', i18n: 'vendors' },
  { collection: 'categories', route: 'categories', i18n: 'categories' },
  { collection: 'models', route: 'models', i18n: 'models' },
  {
    collection: 'softwareProducts',
    route: 'software-products',
    i18n: 'softwareProducts',
  },
  { collection: 'locations', route: 'locations', i18n: 'locations' },
  { collection: 'departments', route: 'departments', i18n: 'departments' },
  {
    collection: 'onboardingKits',
    route: 'onboarding-kits',
    i18n: 'onboardingKits',
  },
  { collection: 'people', route: 'people', i18n: 'people' },
];

/** The view behind a route segment (`devices`, `procurement`, `models`, …). */
function recordViewByRoute(route: string): RecordView | undefined {
  const domain = DOMAIN_VIEWS.find((view) => view.route === route);
  if (domain) return domain;
  const master = MASTER_VIEWS.find((view) => view.route === route);
  return master
    ? { ...master, path: masterDataPath(master.collection) }
    : undefined;
}

/**
 * Resolves a record link (`/devices/abc`, with or without a query string)
 * to the record it points at. Anything else — a list, a tab, a page of
 * tools — is not a record and returns nothing, so the caller navigates.
 */
export function recordTarget(to: string): RecordTarget | undefined {
  const pathname = to.split(/[?#]/, 1)[0] ?? '';
  const [route, id, ...rest] = pathname.split('/').filter(Boolean);
  if (!route || !id || rest.length > 0) return undefined;
  const view = recordViewByRoute(route);
  return view ? { ...view, id, to } : undefined;
}

/**
 * The record a link opens, its tab named or not (`/people/1/holdings`, or a
 * notification's `/audits/1/history?focus=…`): the drawer shows the record
 * on that tab (2026-10-22 for links; a tab link navigated until then).
 */
export function recordOrTabTarget(to: string): RecordTarget | undefined {
  return (
    recordTarget(to) ??
    recordTarget(to.replace(/^(\/[^/?#]+\/[^/?#]+)\/[^/?#]+/, '$1'))
  );
}
