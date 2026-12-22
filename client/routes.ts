import { demoSettingsRoutes } from './lib/itam/demo-routes.js';
import { useDecisionsBadge } from './lib/itam/decisions-badge.js';
import { useDeviceSyncBadge } from './lib/itam/device-sync-badge.js';
import databaseExplorerRoutes from './pages/settings/database-explorer/routes.js';
import personalSettingsRoutes from './pages/me/routes.js';
import settingsShellRoutes from './pages/settings/shell-routes.js';
import {
  defineAppRoutes,
  defineSystemSettingsRoutes,
  type AppClientRouteComponentLoader,
  type AppClientRouteContribution,
  type AppClientRouteDefinition,
  type AppClientRouteIcon,
  SYSTEM_SETTINGS_CATEGORIES,
} from '@nocobase/app-client/plugins';
import {
  AppWindow,
  Bot,
  BarChart3,
  Briefcase,
  Building2,
  ClipboardCheck,
  Cpu,
  Database,
  FolderTree,
  Factory,
  KeyRound,
  LayoutDashboard,
  Laptop,
  Map,
  MapPin,
  MonitorCheck,
  MonitorSmartphone,
  Mouse,
  Package,
  Printer,
  Recycle,
  ScrollText,
  ShoppingCart,
  Sparkles,
  Store,
  Users,
  Wrench,
} from 'lucide-react';

import { LANDING_PATH } from './routing/landing.js';

const DEVICE_TABS = ['history', 'related', 'attachments', 'documents'] as const;

const deviceTabLoaders: Readonly<
  Record<(typeof DEVICE_TABS)[number], AppClientRouteComponentLoader>
> = {
  history: () => import('./pages/itam/devices/tab-history.js'),
  related: () => import('./pages/itam/devices/tab-related.js'),
  documents: () => import('./pages/itam/devices/tab-documents.js'),
  attachments: () => import('./pages/itam/devices/tab-attachments.js'),
};

interface MasterRoute {
  readonly file: string;
  readonly title: string;
  readonly icon: AppClientRouteIcon;
  readonly list: AppClientRouteComponentLoader;
  readonly detail: AppClientRouteComponentLoader;
  /** Extra detail tabs (child routes) before History. */
  readonly tabs?: readonly {
    readonly path: string;
    readonly loader: AppClientRouteComponentLoader;
  }[];
  /** The tab the record opens on, when not History (its `defaultTab`). */
  readonly landing?: string;
}

const historyTab: AppClientRouteComponentLoader = () =>
  import('./pages/itam/record-history-tab.js');

/**
 * The tab a record opens on, at the record's own address (2026-10-23), so
 * opening a record no longer redirects to `…/history`; the tab keeps its own
 * path too, for links that name it. The route registry takes no index
 * routes and refuses a child at its parent's path, so this one is
 * registered under `LANDING_PATH` and `renderRouteTree` renders it as the
 * index route.
 */
const landingRoute = (
  name: string,
  loader: AppClientRouteComponentLoader | undefined,
): readonly AppClientRouteDefinition[] =>
  loader
    ? [{ name: `${name}-landing`, path: LANDING_PATH, componentLoader: loader }]
    : [];

// Explicit loaders keep every page its own lazy chunk; a templated import
// would bundle the whole directory together.
const master = ({
  file,
  title,
  icon,
  list,
  detail,
  tabs = [],
  landing,
}: MasterRoute): AppClientRouteDefinition => ({
  name: file,
  path: `/${file}`,
  auth: 'required',
  navigation: { title, icon },
  componentLoader: list,
  children: [
    {
      name: `${file}-detail`,
      path: ':id',
      componentLoader: detail,
      children: [
        ...landingRoute(
          file,
          landing
            ? tabs.find((tab) => tab.path === landing)?.loader
            : historyTab,
        ),
        ...tabs.map((tab) => ({
          name: `${file}-${tab.path}`,
          path: tab.path,
          componentLoader: tab.loader,
        })),
        {
          name: `${file}-history`,
          path: 'history',
          componentLoader: historyTab,
        },
      ],
    },
  ],
});

const movedToPurchases: AppClientRouteComponentLoader = () =>
  import('./pages/itam/procurement/moved.js');

interface DomainRouteLoaders {
  readonly list: AppClientRouteComponentLoader;
  readonly detail: AppClientRouteComponentLoader;
  readonly tabs: Readonly<Record<string, AppClientRouteComponentLoader>>;
  /** The tab the record opens on, when not History. */
  readonly landing?: string;
}

/**
 * A business collection: list page, detail page as child, tabs as
 * grandchildren. `path` is the address when it is not the name, which is
 * also the page id stored grants name (purchase orders moved to /purchases
 * on 2026-10-30 and kept the page `procurement`).
 */
const domainRoute = (
  name: string,
  title: string,
  icon: AppClientRouteIcon,
  loaders: DomainRouteLoaders,
  path: string = name,
): AppClientRouteDefinition => ({
  name,
  path: `/${path}`,
  auth: 'required',
  navigation: { title, icon },
  componentLoader: loaders.list,
  children: [
    {
      name: `${name}-detail`,
      path: ':id',
      componentLoader: loaders.detail,
      children: [
        ...landingRoute(name, loaders.tabs[loaders.landing ?? 'history']),
        ...Object.entries(loaders.tabs).map(([tab, loader]) => ({
          name: `${name}-${tab}`,
          path: tab,
          componentLoader: loader,
        })),
      ],
    },
  ],
});

/**
 * Page authorization arrived with template beta.43: an App page with no rule
 * of its own checks a page grant named after its route. Every page this
 * application puts in a menu takes that rule, because which pages a role
 * reaches is part of what the role *is*: IT support has no 报表, so signing
 * in as IT support shows no entry for it rather than a page of refusals
 * (2026-09-27; the permission sets have carried these grants since they
 * were written, and until then nothing checked them).
 *
 * What is not a menu entry is skipped: a detail page and its tabs are
 * reached through the list that already checked, the sign-in pages are
 * public, and the record drawer mounts a detail page of its own. Endpoints
 * keep enforcing their own authorization either way — a page grant decides
 * what is offered, never what is allowed. A page with a rule of its own
 * keeps it, as the ITAM settings page does.
 */
const withPageGrants = (
  routes: readonly AppClientRouteDefinition[],
): AppClientRouteDefinition[] =>
  routes.map((route) => ({
    ...route,
    ...(route.componentLoader && route.authz === undefined
      ? {
          authz: route.navigation
            ? ({
                resource: { type: 'page', id: route.name },
                action: 'access',
              } as const)
            : ('skip' as const),
        }
      : {}),
    ...(route.children ? { children: withPageGrants(route.children) } : {}),
  }));

/**
 * The application's page routes, also read by the record drawer, which
 * mounts a record's own detail page (and its tabs) inside the drawer. Detail
 * pages are children of their list page so they inherit its access check;
 * their tabs are child routes of the detail page.
 */
export const appRouteDefinitions: readonly AppClientRouteDefinition[] =
  withPageGrants([
    {
      auth: 'guest',
      componentLoader: () => import('./pages/auth/login.js'),
      name: 'login',
      path: '/login',
    },
    {
      auth: 'guest',
      componentLoader: () => import('./pages/auth/register.js'),
      name: 'register',
      path: '/register',
    },
    {
      auth: 'guest',
      componentLoader: () => import('./pages/auth/forgot-password.js'),
      name: 'forgot-password',
      path: '/forgot-password',
    },
    {
      auth: 'guest',
      componentLoader: () => import('./pages/auth/reset-password.js'),
      name: 'reset-password',
      path: '/reset-password',
    },
    {
      // Where a command line's sign-in sends the person to approve it
      // (`pages/auth/device.tsx`). Optional rather than required so it
      // renders outside the shell, like the sign-in pages; the page sends a
      // guest to sign in and back.
      auth: 'optional',
      authz: 'skip',
      componentLoader: () => import('./pages/auth/device.js'),
      name: 'device',
      path: '/device',
    },
    {
      name: 'workbench',
      path: '/',
      auth: 'required',
      authz: {
        resource: { type: 'page', id: 'workbench' },
        action: 'access',
      },
      navigation: { title: 'navigation.workbench', icon: LayoutDashboard },
      componentLoader: () => import('./pages/itam/workbench.js'),
    },
    // 待决定 (2026-12-22, as NocoCRM's): what the work agents leave for the
    // reader to decide, under 待办 with its count. Everyone has one and it
    // shows only the reader's own, so it checks no page grant.
    {
      name: 'decisions',
      path: '/decisions',
      auth: 'required',
      authz: 'skip',
      layout: 'fullWidth',
      navigation: {
        title: 'navigation.decisions',
        icon: Sparkles,
        badge: useDecisionsBadge,
      },
      componentLoader: () => import('./pages/itam/decisions.js'),
    },
    // 站内信 (2026-12-22): the in-app plugin's inbox page, opened from its
    // bell in the header and not in the menu; ITAM's route rather than the
    // plugin's, to leave out the empty 待处理 tab (pages/itam/inbox.tsx).
    // Without `navigation` the page checks no page grant
    // (`withPageGrants`), like a detail page. `/notifications`, where the
    // bell led before, opens it.
    {
      name: 'inbox',
      path: '/inbox',
      auth: 'required',
      authz: 'skip',
      layout: 'fullWidth',
      breadcrumb: { title: 'navigation.inbox' },
      componentLoader: () => import('./pages/itam/inbox.js'),
    },
    // 待办 is the workbench's board rather than a page of its own.
    // A conversation's own page is the Agents plugin's (`/agent-chat`,
    // `chatPath` in client/plugins.ts, 2026-12-11).
    {
      name: 'notifications',
      path: '/notifications',
      auth: 'required',
      // It opens the inbox's own notices, the reader's alone.
      authz: 'skip',
      componentLoader: () => import('./pages/itam/notifications.js'),
    },
    {
      name: 'devices-group',
      navigation: { title: 'navigation.assetsGroup', icon: Laptop },
      children: [
        {
          name: 'devices',
          path: '/devices',
          auth: 'required',
          navigation: { title: 'navigation.devices', icon: MonitorSmartphone },
          componentLoader: () => import('./pages/itam/devices/devices-list.js'),
          children: [
            {
              name: 'devices-detail',
              path: ':id',
              componentLoader: () =>
                import('./pages/itam/devices/device-detail.js'),
              children: [
                ...landingRoute('devices', deviceTabLoaders.history),
                ...DEVICE_TABS.map((tab) => ({
                  name: `devices-${tab}`,
                  path: tab,
                  componentLoader: deviceTabLoaders[tab],
                })),
              ],
            },
          ],
        },
        // MDM 核对 (2026-12-22): its own menu entry, which the layout hangs
        // under 设备 (`NESTED_ENTRIES`, app-layout.tsx) and opens by default
        // (navigation-menu.tsx), with what waits there; as a button in the
        // device list's header it was easy to miss. Only the menu nests it:
        // the address and the page grant are its own.
        {
          name: 'device-sync',
          path: '/device-sync',
          auth: 'required',
          navigation: {
            title: 'deviceSync.review.title',
            icon: MonitorCheck,
            badge: useDeviceSyncBadge,
          },
          componentLoader: () => import('./pages/itam/device-sync.js'),
        },
        domainRoute('accessories', 'navigation.accessories', Mouse, {
          list: () => import('./pages/itam/stock/accessories.js'),
          detail: () => import('./pages/itam/stock/accessories-detail.js'),
          tabs: {
            holders: () => import('./pages/itam/stock/accessories-holders.js'),
            purchases: () => import('./pages/itam/stock/tab-purchases.js'),
            attachments: () => import('./pages/itam/stock/tab-attachments.js'),
            history: () => import('./pages/itam/stock/tab-history.js'),
          },
        }),
        domainRoute('consumables', 'navigation.consumables', Printer, {
          list: () => import('./pages/itam/stock/consumables.js'),
          detail: () => import('./pages/itam/stock/consumables-detail.js'),
          tabs: {
            holders: () => import('./pages/itam/stock/consumables-holders.js'),
            purchases: () => import('./pages/itam/stock/tab-purchases.js'),
            attachments: () => import('./pages/itam/stock/tab-attachments.js'),
            history: () => import('./pages/itam/stock/tab-history.js'),
          },
        }),
        domainRoute('components', 'navigation.components', Cpu, {
          list: () => import('./pages/itam/stock/components.js'),
          detail: () => import('./pages/itam/stock/components-detail.js'),
          tabs: {
            holders: () => import('./pages/itam/stock/components-holders.js'),
            purchases: () => import('./pages/itam/stock/tab-purchases.js'),
            attachments: () => import('./pages/itam/stock/tab-attachments.js'),
            history: () => import('./pages/itam/stock/tab-history.js'),
          },
        }),
        // Software is the fifth device type; its entitlements (both kinds in
        // one table) sit with the other device kinds.
        domainRoute('entitlements', 'navigation.entitlements', KeyRound, {
          list: () => import('./pages/itam/entitlements/entitlements.js'),
          detail: () =>
            import('./pages/itam/entitlements/entitlements-detail.js'),
          tabs: {
            seats: () => import('./pages/itam/entitlements/tab-seats.js'),
            purchases: () =>
              import('./pages/itam/entitlements/tab-purchases.js'),
            attachments: () =>
              import('./pages/itam/entitlements/tab-attachments.js'),
            history: () => import('./pages/itam/entitlements/tab-history.js'),
          },
        }),
      ],
    },
    // The work that moves a record through its steps, and the reports read
    // over it: a heading of its own, so these pages do not read as part of
    // the asset group above them now that groups no longer fold.
    {
      name: 'operations-group',
      navigation: { title: 'navigation.operationsGroup', icon: Briefcase },
      children: [
        domainRoute(
          'procurement',
          'navigation.procurement',
          ShoppingCart,
          {
            list: () => import('./pages/itam/procurement/procurement.js'),
            detail: () =>
              import('./pages/itam/procurement/procurement-detail.js'),
            tabs: {
              generated: () =>
                import('./pages/itam/procurement/tab-generated.js'),
              attachments: () =>
                import('./pages/itam/procurement/tab-attachments.js'),
              history: () => import('./pages/itam/procurement/tab-history.js'),
            },
          },
          'purchases',
        ),
        // The address purchase orders had until 2026-10-30, kept for the
        // links notifications, comments and bookmarks already hold.
        {
          name: 'procurement-moved',
          path: '/procurement',
          componentLoader: movedToPurchases,
          children: [
            {
              name: 'procurement-moved-record',
              path: ':id',
              componentLoader: movedToPurchases,
              children: [
                {
                  name: 'procurement-moved-tab',
                  path: ':tab',
                  componentLoader: movedToPurchases,
                },
              ],
            },
          ],
        },
        domainRoute('repairs', 'navigation.repairs', Wrench, {
          list: () => import('./pages/itam/repairs/repairs.js'),
          detail: () => import('./pages/itam/repairs/repairs-detail.js'),
          tabs: {
            attachments: () =>
              import('./pages/itam/repairs/tab-attachments.js'),
            history: () => import('./pages/itam/repairs/tab-history.js'),
          },
        }),
        domainRoute('disposals', 'navigation.disposals', Recycle, {
          list: () => import('./pages/itam/disposals/disposals.js'),
          detail: () => import('./pages/itam/disposals/disposals-detail.js'),
          tabs: {
            attachments: () =>
              import('./pages/itam/disposals/tab-attachments.js'),
            history: () => import('./pages/itam/disposals/tab-history.js'),
          },
        }),
        domainRoute('audits', 'navigation.audits', ClipboardCheck, {
          list: () => import('./pages/itam/audits/audits.js'),
          detail: () => import('./pages/itam/audits/audits-detail.js'),
          tabs: {
            items: () => import('./pages/itam/audits/tab-items.js'),
            attachments: () => import('./pages/itam/audits/tab-attachments.js'),
            history: () => import('./pages/itam/audits/tab-history.js'),
          },
          // A stocktake opens on its items (`defaultTab` in audit-domain).
          landing: 'items',
        }),
        {
          name: 'reports',
          path: '/reports',
          auth: 'required',
          navigation: { title: 'navigation.reports', icon: BarChart3 },
          componentLoader: () => import('./pages/itam/reports/reports.js'),
        },
      ],
    },
    {
      name: 'master-data',
      navigation: { title: 'navigation.masterData', icon: Database },
      children: [
        {
          name: 'master-data-overview',
          path: '/master-data',
          auth: 'required',
          navigation: { title: 'navigation.masterDataOverview', icon: Map },
          componentLoader: () => import('./pages/itam/master/overview.js'),
        },
        master({
          file: 'categories',
          title: 'navigation.categories',
          icon: FolderTree,
          list: () => import('./pages/itam/master/categories.js'),
          detail: () => import('./pages/itam/master/categories-detail.js'),
          tabs: [
            {
              path: 'models',
              loader: () =>
                import('./pages/itam/master/categories-models-tab.js'),
            },
            {
              path: 'softwareProducts',
              loader: () =>
                import('./pages/itam/master/categories-software-products-tab.js'),
            },
            {
              path: 'children',
              loader: () =>
                import('./pages/itam/master/categories-children-tab.js'),
            },
          ],
        }),
        master({
          file: 'models',
          title: 'navigation.models',
          icon: Package,
          list: () => import('./pages/itam/master/models.js'),
          detail: () => import('./pages/itam/master/models-detail.js'),
          tabs: [
            {
              path: 'devices',
              loader: () => import('./pages/itam/master/models-assets-tab.js'),
            },
            {
              path: 'stock',
              loader: () => import('./pages/itam/master/models-assets-tab.js'),
            },
          ],
        }),
        master({
          file: 'software-products',
          title: 'navigation.softwareProducts',
          icon: AppWindow,
          list: () => import('./pages/itam/master/software-products.js'),
          detail: () =>
            import('./pages/itam/master/software-products-detail.js'),
          tabs: [
            {
              path: 'entitlements',
              loader: () =>
                import('./pages/itam/master/software-products-entitlements-tab.js'),
            },
          ],
        }),
        master({
          file: 'manufacturers',
          title: 'navigation.manufacturers',
          icon: Factory,
          list: () => import('./pages/itam/master/manufacturers.js'),
          detail: () => import('./pages/itam/master/manufacturers-detail.js'),
          tabs: [
            {
              path: 'softwareProducts',
              loader: () =>
                import('./pages/itam/master/manufacturers-software-tab.js'),
            },
            {
              path: 'models',
              loader: () =>
                import('./pages/itam/master/manufacturers-models-tab.js'),
            },
          ],
        }),
        master({
          file: 'vendors',
          title: 'navigation.vendors',
          icon: Store,
          list: () => import('./pages/itam/master/vendors.js'),
          detail: () => import('./pages/itam/master/vendors-detail.js'),
          tabs: [
            {
              path: 'purchaseOrders',
              loader: () =>
                import('./pages/itam/master/vendors-purchase-orders-tab.js'),
            },
            {
              path: 'repairs',
              loader: () =>
                import('./pages/itam/master/vendors-repairs-tab.js'),
            },
            {
              path: 'disposals',
              loader: () =>
                import('./pages/itam/master/vendors-disposals-tab.js'),
            },
          ],
        }),
        master({
          file: 'locations',
          title: 'navigation.locations',
          icon: MapPin,
          list: () => import('./pages/itam/master/locations.js'),
          detail: () => import('./pages/itam/master/locations-detail.js'),
          tabs: [
            {
              path: 'stock',
              loader: () =>
                import('./pages/itam/master/locations-stock-tab.js'),
            },
            {
              path: 'people',
              loader: () =>
                import('./pages/itam/master/locations-people-tab.js'),
            },
            {
              path: 'devices',
              loader: () => import('./pages/itam/locations/devices-tab.js'),
            },
            {
              path: 'children',
              loader: () =>
                import('./pages/itam/master/locations-children-tab.js'),
            },
          ],
        }),
        master({
          file: 'departments',
          title: 'navigation.departments',
          icon: Building2,
          list: () => import('./pages/itam/master/departments.js'),
          detail: () => import('./pages/itam/master/departments-detail.js'),
          tabs: [
            {
              path: 'people',
              loader: () =>
                import('./pages/itam/master/departments-people-tab.js'),
            },
            {
              path: 'devices',
              loader: () =>
                import('./pages/itam/locations/department-devices-tab.js'),
            },
            {
              path: 'children',
              loader: () =>
                import('./pages/itam/master/departments-children-tab.js'),
            },
            // 入职配置 (2026-10-06): the department's default kit and its
            // positions; it had a page of its own under 主数据 before.
            {
              path: 'onboarding',
              loader: () =>
                import('./pages/itam/master/departments-onboarding-tab.js'),
            },
          ],
        }),
        master({
          file: 'people',
          title: 'navigation.people',
          icon: Users,
          // A person opens on what they hold (`defaultTab`).
          landing: 'holdings',
          list: () => import('./pages/itam/master/people.js'),
          detail: () => import('./pages/itam/master/people-detail.js'),
          tabs: [
            {
              path: 'holdings',
              loader: () => import('./pages/itam/people/holdings-tab.js'),
            },
          ],
        }),
      ],
    },
    // AI: what ITAM's own agents do and what they work from. The Agents
    // plugin's pages (skills, model services, usage), routed here from
    // template 1.0.0-beta.64, are its System settings › AI pages since
    // template 2.0 (drawn in ITAM's look by route-overrides.ts).
    {
      name: 'ai-group',
      navigation: { title: 'navigation.aiGroup', icon: Bot },
      children: [
        // Agents (2026-12-11, after NocoCRM's): every AI of ITAM on one
        // page, a card each, and each its own page at /agents/<slug>,
        // which the page reads (the child draws nothing). It took the place of 智能体工作 (/agent-work,
        // 2026-10-16), 业务说明 (/ai-guidance) and 设置 → 按送货单入库, none
        // of whose addresses lead here. The route keeps the name
        // `agent-work`, the page grant both IT roles hold.
        {
          name: 'agent-work',
          path: '/agents',
          auth: 'required',
          navigation: { title: 'navigation.agents', icon: Bot },
          breadcrumb: { title: 'agentsPage.title' },
          componentLoader: () => import('./pages/itam/agents/index.js'),
          children: [
            {
              name: 'agent-work-tab',
              path: ':agent',
              componentLoader: () => import('./pages/itam/agents/tab.js'),
            },
          ],
        },
      ],
    },
  ]);

const appRoutes: AppClientRouteContribution =
  defineAppRoutes(appRouteDefinitions);

const ITAM_SETTINGS_GRANT = {
  resource: { type: 'page', id: 'itam-settings' },
  action: 'access',
} as const;

/**
 * 系统设置 (template 1.0.0-beta.92; on `defineSystemSettingsRoutes` since
 * template 2.0): ITAM's settings pages, each mounted under /settings and
 * placed in a category of the settings menu by `parent`. Each keeps its route
 * name, its /settings/... address and its grant, so stored grants, links and
 * bookmarks are unchanged. Application change: ITAM's own category, 业务配置
 * (`settingsBusiness`), comes first, before the built-in 账号与权限 (100), as
 * NocoCRM's does; ITAM's configuration pages are one module, their tabs
 * (`SettingsModulePage`), and the demo data sits beside them. Users, Roles
 * and permissions, API keys, Notifications and Schedules are the plugins' own
 * pages since this upgrade, in the built-in categories.
 */
const settingsRoutes: AppClientRouteContribution = defineSystemSettingsRoutes([
  {
    name: 'settingsBusiness',
    category: true,
    navigation: { title: 'settings.categories.business', order: 50 },
    children: [],
  },
  {
    parent: 'settingsBusiness',
    kind: 'module',
    name: 'itamSettings',
    navigation: {
      title: 'settings.itamModule.title',
      description: 'settings.itamModule.description',
      icon: Briefcase,
    },
    breadcrumb: { title: 'settings.itamModule.title' },
    children: [
      {
        name: 'itam-settings',
        path: '/itam',
        auth: 'required',
        authz: ITAM_SETTINGS_GRANT,
        navigation: { title: 'settings.general.title' },
        breadcrumb: { title: 'settings.general.title' },
        componentLoader: () => import('./pages/itam/settings/itam-settings.js'),
      },
      {
        name: 'itam-settings-reminders',
        path: '/reminders',
        auth: 'required',
        authz: ITAM_SETTINGS_GRANT,
        navigation: { title: 'settings.thresholds.title' },
        breadcrumb: { title: 'settings.thresholds.title' },
        componentLoader: () => import('./pages/itam/settings/reminders.js'),
      },
      {
        name: 'itam-settings-numbering',
        path: '/numbering',
        auth: 'required',
        authz: ITAM_SETTINGS_GRANT,
        navigation: { title: 'settings.numbering.title' },
        breadcrumb: { title: 'settings.numbering.title' },
        componentLoader: () => import('./pages/itam/settings/numbering.js'),
      },
      {
        name: 'itam-settings-mdm',
        path: '/mdm',
        auth: 'required',
        authz: ITAM_SETTINGS_GRANT,
        navigation: { title: 'settings.deviceSync.title' },
        breadcrumb: { title: 'settings.deviceSync.title' },
        componentLoader: () => import('./pages/itam/settings/mdm.js'),
      },
      {
        // The record lifecycles and their approvers (2026-10-19).
        name: 'itam-settings-flows',
        path: '/flows',
        auth: 'required',
        authz: ITAM_SETTINGS_GRANT,
        navigation: { title: 'settings.flows.title' },
        breadcrumb: { title: 'settings.flows.title' },
        componentLoader: () => import('./pages/itam/settings/flows.js'),
      },
    ],
  },
  {
    // 业务指导, among the Agents plugin's pages of what the agents share;
    // under the Agents page until 2026-12-22, its former address gone.
    parent: SYSTEM_SETTINGS_CATEGORIES.ai,
    name: 'itam-settings-guidance',
    path: '/guidance',
    auth: 'required',
    authz: ITAM_SETTINGS_GRANT,
    navigation: {
      title: 'guidance.title',
      description: 'guidance.description',
      icon: ScrollText,
      // After Skills (400), before MCP (450).
      order: 420,
    },
    breadcrumb: { title: 'guidance.title' },
    componentLoader: () => import('./pages/itam/guidance.js'),
  },
  // Last: a demo deployment's, registered only there.
  ...demoSettingsRoutes,
]);

/**
 * The application's routes: its pages, the System settings shell and ITAM's
 * pages in it, personal settings at /me (from the account menu) and the
 * template's Database Explorer. The plugins add their own settings pages.
 */
export function createApplicationRoutes(): readonly AppClientRouteContribution[] {
  return [
    appRoutes,
    settingsShellRoutes,
    settingsRoutes,
    personalSettingsRoutes,
    databaseExplorerRoutes,
  ];
}

const routes: readonly AppClientRouteContribution[] = createApplicationRoutes();

export default routes;
