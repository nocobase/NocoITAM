import {
  GuestAuthentication,
  RequiredAuthentication,
} from '@nocobase/app-plugin-authentication/client';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { Suspense, useMemo, type ReactElement } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';

import { ChunkBoundary } from '#components/chunk-boundary';
import { Loading } from '#components/loading';
import { lazyChunk } from '#lib/chunk-reload';
import { RouteTreeProvider } from './route-context.js';
import { withSettingsShell } from './settings-shell.js';
import { filterRouteTree, matchRouteTree } from './route-navigation.js';
import { renderRouteTree } from './route-tree.js';
import { StandalonePageLayout } from './standalone-page-layout.js';
import { SessionPreparation } from './session-preparation.js';
import { SettingsRedirect } from './settings-redirect.js';
import { SETTINGS_REDIRECTS } from '#lib/settings-redirects';
import { useShellConfig } from '#lib/shell-config';

// Application change (ITAM, 2026-12-18): the signed-in shell — sidebar,
// header, search, the assistant's dock and chat extensions — is a chunk of its
// own, so the sign-in, sign-up and password pages, and every first load before
// the session is known, no longer download it with the main bundle.
const AppLayout = lazyChunk(() =>
  import('../layouts/app-layout.js').then((module) => ({
    default: module.AppLayout,
  })),
);

function LazyAppLayout({
  routes,
}: {
  readonly routes: readonly AppClientRegisteredRoute[];
}): ReactElement {
  return (
    <ChunkBoundary variant='fullscreen'>
      <Suspense fallback={<Loading fullscreen />}>
        <AppLayout routes={routes} />
      </Suspense>
    </ChunkBoundary>
  );
}

export interface AppRouterProps {
  readonly clientRoutes: readonly AppClientRegisteredRoute[];
}

function hasStandaloneRoutes(
  routes: readonly AppClientRegisteredRoute[],
): boolean {
  return routes.some(
    (route) =>
      route.layout === 'none' ||
      (route.children && hasStandaloneRoutes(route.children)),
  );
}

function RequiredPageLayout({
  routes,
}: {
  readonly routes: readonly AppClientRegisteredRoute[];
}): ReactElement {
  const { pathname } = useLocation();
  // Select the layout from the same route tree that renders the pages, preserving match priority across layouts.
  const standalone = matchRouteTree(routes, pathname)?.some(
    ({ route }) => route.componentLoader && route.layout === 'none',
  );
  // Pages without the application layout still know the route tree, so a child page can find its parent (`BackButton`).
  return standalone ? (
    <RouteTreeProvider routes={routes}>
      <StandalonePageLayout />
    </RouteTreeProvider>
  ) : (
    <LazyAppLayout routes={routes} />
  );
}

export function AppRouter({ clientRoutes }: AppRouterProps): ReactElement {
  // `client.systemSettings.enabled: false` mounts no System settings page, so `/settings` is not found.
  const settingsEnabled = useShellConfig().systemSettings.enabled;
  const routeGroups = useMemo(() => {
    // Settings pages render in the same shell, under the application's own Settings group.
    const mounted = settingsEnabled
      ? clientRoutes
      : clientRoutes.filter((route) => route.surface !== 'systemSettings');
    const routes = withSettingsShell(mounted);
    const required = filterRouteTree(
      routes,
      (route) => route.auth === 'required',
    );
    return {
      guest: routes.filter((route) => route.auth === 'guest'),
      optional: routes.filter((route) => route.auth === 'optional'),
      required,
      hasStandalone: hasStandaloneRoutes(required),
      hasSystemSettings: mounted.some(
        (route) => route.surface === 'systemSettings',
      ),
    };
  }, [clientRoutes, settingsEnabled]);

  return (
    <Routes>
      <Route
        element={
          <RequiredAuthentication>
            <SessionPreparation>
              <Outlet />
            </SessionPreparation>
          </RequiredAuthentication>
        }
      >
        <Route
          element={
            routeGroups.hasStandalone ? (
              <RequiredPageLayout routes={routeGroups.required} />
            ) : (
              <LazyAppLayout routes={routeGroups.required} />
            )
          }
        >
          {renderRouteTree(routeGroups.required)}
        </Route>
      </Route>

      <Route
        element={
          <GuestAuthentication>
            <Outlet />
          </GuestAuthentication>
        }
      >
        <Route element={<StandalonePageLayout />}>
          {renderRouteTree(routeGroups.guest)}
        </Route>
      </Route>

      <Route element={<StandalonePageLayout />}>
        {renderRouteTree(routeGroups.optional)}
      </Route>

      {/* Settings pages moved under `/settings` keep their former URLs (`#lib/settings-redirects`). */}
      {routeGroups.hasSystemSettings &&
        SETTINGS_REDIRECTS.map(([from]) => (
          // `/users/*` also matches `/users` itself.
          <Route key={from} path={`${from}/*`} element={<SettingsRedirect />} />
        ))}

      <Route path='*' element={<Navigate to='/' replace />} />
    </Routes>
  );
}
