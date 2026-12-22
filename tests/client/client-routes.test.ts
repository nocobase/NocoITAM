import {
  authorizationPages,
  registeredPluginRoutes,
} from '../helpers/plugin-routes.js';
import {
  resolveAppClientContributions,
  type AppClientRegisteredRoute,
  type AppClientRouteComponentLoader,
} from '@nocobase/app-client/plugins';
import { describe, expect, it } from 'vitest';

import applicationRoutes from '../../client/routes.ts';

describe('app client routes', () => {
  it('keeps the landing page and the authentication pages', () => {
    // The authentication plugin and this application have to agree on these paths: it sends an unknown visitor to
    // /login, sends a signed-in user who opens a guest page back to /, and mails a reset link to /reset-password,
    // while the sign-in form links to /register and /forgot-password. Only their presence is asserted, so a page the
    // application adds is not a defect. Whether these four are guest pages is not checked here either: app-client
    // refuses any route that claims one of those paths without `auth: 'guest'`.
    expect(pagePaths(resolveRoutes().routes)).toEqual(
      expect.arrayContaining([
        '/',
        '/login',
        '/register',
        '/forgot-password',
        '/reset-password',
      ]),
    );
  });

  it('loads every page component', async () => {
    const resolved = resolveRoutes();
    const loaders = componentLoadersIn(resolved.routes);
    // The trees above are filtered by loader, so an empty list would make the loop below pass without loading
    // anything at all.
    expect(loaders).not.toHaveLength(0);

    for (const componentLoader of loaders) {
      // The registered loader is already the wrapped one, so awaiting it holds every page to the contract that its
      // module default-exports a component. A page that moved or lost its default export fails here.
      await expect(componentLoader()).resolves.toMatchObject({
        default: expect.any(Function),
      });
    }
  });

  it('pins the page authorization of every signed-in page', () => {
    // A stored page grant records the page's `authz` resource id (`authorizedAs`), not its route `name`: changing an
    // id is a data change that has to migrate the grants that reference it, not a refactor — so changing this list
    // deliberately is the point. A new page that requires sign-in adds an entry here, because a page that checks
    // access is a new grant somebody has to be given.
    const resolved = resolveRoutes();

    // Every menu entry checks a page grant named after its route, and the
    // permission sets decide which a role holds; a detail page or tab is
    // reached through the list that already checked, so it skips. This list
    // is the one the seeds' IT_PAGES are written against.
    const pages = pageAuthorizations(resolved.routes);
    expect(
      pages
        .filter((page) => page.authorizedAs !== null)
        .map((page) => page.authorizedAs),
    ).toEqual([
      'workbench',
      'devices',
      // MDM 核对, under 设备 in the menu (2026-12-22).
      'device-sync',
      'accessories',
      'consumables',
      'components',
      'entitlements',
      'procurement',
      'repairs',
      'disposals',
      'audits',
      'reports',
      'master-data-overview',
      'categories',
      'models',
      'software-products',
      'manufacturers',
      'vendors',
      'locations',
      'departments',
      'people',
      // AI: the Agents page (2026-12-11, 智能体工作 until then), ITAM's own,
      // at /agents. 收件箱, first in the menu,
      // checks no grant: everyone has one, showing only their own. The
      // Agents plugin's pages are in System settings › AI since template
      // 2.0.0-beta.13, registered by the plugin, not here.
      'agent-work',
      // 系统设置 (template 2.0.0-beta.13): the home checks nothing, opening
      // the first page its viewer may open. 业务配置 first (ITAM's order,
      // 2026-11-10): ITAM's five tabs, the grant its settings always had.
      // 报废流程 (2026-10-18) is one of them. The demo data has a page on a
      // Demo Mode deployment only (2026-12-09), behind the plugin's grant.
      'itam-settings',
      'itam-settings',
      'itam-settings',
      'itam-settings',
      'itam-settings',
      // 账号与权限: the Users plugin's own list since template
      // 3.0.0-beta.11, then the Authorization plugin's pages. A page grant
      // opens the list and the detail; creating asks for the operation.
      'settings.users',
      'resource:users',
      'settings.users',
      'settings.users',
      'settings.roles',
      'resource:authorization.roles',
      'settings.roles',
      'settings.defaultAccess',
      'resource:authorization.defaultAccess',
      'settings.defaultAccess',
      'settings.sharingRules',
      'settings.restrictionRules',
      // Reading anyone's permissions, for an unrestricted role.
      'unrestricted',
      // AI: 业务指导, ITAM's own (2026-12-22).
      'itam-settings',
      // 系统: the template's Database Explorer.
      'settings.databaseExplorer',
    ]);
    // A detail page is not a menu entry and carries no grant of its own.
    expect(
      pages.find((page) => page.name === 'devices-detail')?.authorizedAs,
    ).toBeNull();
  });
});

/** This application's own contribution, registered the way the client runtime registers it. */
function resolveRoutes() {
  return resolveAppClientContributions([
    {
      packageName: 'itam',
      routes: applicationRoutes,
      source: 'application',
    },
    registeredPluginRoutes('@nocobase/app-plugin-users'),
    ...authorizationPages(),
  ]);
}

/**
 * The paths of the pages a route tree registers. A menu group names no component, so it carries no path of its own
 * and inherits its parent's — filtering on `componentLoader` is what keeps that inherited path out of the list.
 */
function pagePaths(routes: readonly AppClientRegisteredRoute[]): string[] {
  return routes.flatMap((route) => [
    ...(route.componentLoader ? [route.path] : []),
    ...pagePaths(route.children ?? []),
  ]);
}

/** Every page loader in a tree, at any depth. */
function componentLoadersIn(
  routes: readonly AppClientRegisteredRoute[],
): AppClientRouteComponentLoader[] {
  return routes.flatMap((route) => [
    ...(route.componentLoader ? [route.componentLoader] : []),
    ...componentLoadersIn(route.children ?? []),
  ]);
}

/** Page authorization comes directly from the registered tree. */
function pageAuthorizations(
  routes: readonly AppClientRegisteredRoute[],
): { name: string; authorizedAs: string | null }[] {
  return routes.flatMap((route) => [
    ...(route.componentLoader && route.auth === 'required'
      ? [
          {
            name: route.name,
            authorizedAs:
              route.authz === 'skip'
                ? null
                : route.authz === 'unrestricted'
                  ? 'unrestricted'
                  : !('resource' in route.authz)
                    ? JSON.stringify(route.authz)
                    : route.authz.resource.type === 'page'
                      ? route.authz.resource.id
                      : `${route.authz.resource.type}:${route.authz.resource.id}`,
          },
        ]
      : []),
    ...pageAuthorizations(route.children ?? []),
  ]);
}
