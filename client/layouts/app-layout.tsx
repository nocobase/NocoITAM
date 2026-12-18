import { useSyncServerLocale } from '@nocobase/app-plugin-i18n/client';
import {
  Fragment,
  useMemo,
  type CSSProperties,
  type ReactElement,
} from 'react';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import { Outlet, useLocation } from 'react-router';

import { BrandWatermark } from '#components/brand-watermark';
import { Breadcrumbs } from '#components/breadcrumbs';

import {
  GlobalSearchDialog,
  GlobalSearchProvider,
  SearchHeaderButton,
  SearchNavButton,
} from '@/components/itam/global-search';
import { RecordDrawerProvider } from '@/components/itam/record-drawer';
import { ConversationRecordLinks } from '@/lib/itam/conversation-links';
import { useNavigationCounts } from '@/lib/itam/navigation-counts';
import { useLiveWork } from '@/lib/itam/live-work';
import { useItamQueryDefaults } from '@/lib/itam/query-defaults';
import { titleBadgeText, useDocumentTitleBadge } from '@/lib/itam/title-badge';

import { PersonalSettingsDialog } from '../routing/personal-settings-dialog.js';
import { RouteTreeProvider } from '../routing/route-context.js';
import { RouteLeaveBoundary } from '../routing/route-leave-boundary.js';

import {
  AppAsideOutlet,
  AppLayoutProviders,
  PageBreadcrumbProvider,
  PersonalSettingsBackground,
} from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';

import { AssistantDock } from '@/components/itam/ai/assistant-dock-slot';
import { AgentChatShell } from './agent-chat.js';
import { LayoutHeader } from './components/layout-header.js';
import {
  AppSidebar,
  AppSidebarProvider,
  AppSidebarToggle,
} from './components/app-sidebar.js';
import { NavigationMenu } from './components/navigation-menu.js';
import { AppBrand } from './components/app-brand.js';
import { HeaderActions } from './components/header-actions.js';
import { AppSidebarFooter } from './components/sidebar-footer.js';
import { SettingsBack } from './components/settings-back.js';
import { PersonalSettingsIdentity } from './components/personal-settings-identity.js';
import {
  buildPersonalSettingsNavigation,
  buildSettingsNavigation,
  matchRouteTree,
  useRouteNavigation,
  selectedNavigationId,
} from '../routing/route-navigation.js';
import { SETTINGS_HOME } from '#lib/navigation-transform';
import {
  isPersonalSettingsPath,
  isSettingsPath,
  useRememberSettingsReturn,
  withSettingsShell,
} from '../routing/settings-shell.js';

// The width the shell gives its pages, published to them so a child page layer keeps the same width. Outside the
// shell the variable is unset, so a layer in a standalone page (`layout: 'none'`) spans the width that page gives it.
const CONTENT_WIDTH = {
  '--app-layout-content-width': 'var(--app-content-max-width)',
} as CSSProperties;
const FULL_WIDTH = { '--app-layout-content-width': 'none' } as CSSProperties;

export interface AppLayoutProps {
  readonly routes: readonly AppClientRegisteredRoute[];
}

export function AppLayout({
  routes: registered,
}: AppLayoutProps): ReactElement {
  // The browser decides what it renders; this tells the server the same language so its messages match.
  useSyncServerLocale();
  // Application change (ITAM, 2026-10-23): a request the server refused as
  // wrong (a missing record) is not asked again three times; see
  // `client/lib/itam/query-defaults.ts`.
  useItamQueryDefaults();
  // Application change (ITAM): to-dos stay current while a page is open.
  useLiveWork();
  // Application change (ITAM): the numbers beside 待办 and 收件箱.
  const counts = useNavigationCounts();
  // Application change (ITAM, 2026-10-25): 收件箱's number also leads the
  // browser tab's title, as NocoCRM's does.
  useDocumentTitleBadge(titleBadgeText(counts.inbox));

  const { t } = useTranslation();
  const { pathname } = useLocation();
  // The router already gathers settings pages under the Settings group; a layout given the registered routes does too.
  const routes = useMemo(() => withSettingsShell(registered), [registered]);
  const { items, denied, loading } = useRouteNavigation(routes);
  const access = useMemo(() => ({ denied, loading }), [denied, loading]);
  // System and personal settings pages replace the application's menu with their own, the way back first; elsewhere
  // the single System settings entry stands apart at the bottom of the menu, and personal settings open from the
  // account menu.
  const hasPersonalSettings = routes.some(
    (route) => route.surface === 'personalSettings',
  );
  const Background = hasPersonalSettings
    ? PersonalSettingsBackground
    : Fragment;
  const inPersonalSettings =
    hasPersonalSettings && isPersonalSettingsPath(pathname);
  const inSettings =
    (routes.some((route) => route.surface === 'systemSettings') &&
      isSettingsPath(pathname)) ||
    inPersonalSettings;
  const settingsItems = useMemo(
    () =>
      !inSettings || loading
        ? []
        : inPersonalSettings
          ? buildPersonalSettingsNavigation(routes, denied)
          : buildSettingsNavigation(routes, denied),
    [inSettings, inPersonalSettings, loading, routes, denied],
  );
  const settingsEntry = items.filter(
    (item) => item.route.name === SETTINGS_HOME,
  );
  const menuItems = inSettings
    ? settingsItems
    : items.filter((item) => item.route.name !== SETTINGS_HOME);
  const selectedKey = selectedNavigationId(
    routes,
    pathname,
    denied,
    inSettings ? settingsItems : undefined,
  );
  // A page within the theme's maximum content width unless its route spans the whole column (`layout: 'fullWidth'`).
  const fullWidth = useMemo(
    () =>
      matchRouteTree(routes, pathname)?.some(
        ({ route }) => route.layout === 'fullWidth',
      ) ?? false,
    [routes, pathname],
  );
  // Application change (ITAM, 2026-10-16): the brand tint and watermark on
  // the workbench alone, as NocoCRM has them on its overview.
  const brandSurface = pathname === '/';
  const navigationLabel = inPersonalSettings
    ? t('settings.personal.navigation')
    : inSettings
      ? t('settings.navigation', { defaultValue: 'Settings navigation' })
      : t('navigation.label', { defaultValue: 'Application navigation' });

  return (
    // The shell owns the business route tree used by its pages and navigation; the plugins' layout providers (such as
    // the Agents plugin's chat state) wrap all of it, so the header, the pages and the asides share them.
    <AppLayoutProviders>
      <RouteTreeProvider routes={routes} access={access}>
        <PageBreadcrumbProvider>
          {/* Application change (ITAM): Asset Steward's panel and what ITAM
              adds to the Agents plugin's chat, inside the chat state the
              plugin holds around the layout (agent-chat.tsx). */}
          <AgentChatShell>
            {/* Application change (ITAM): the search the sidebar opens keeps
                its state above the shell, so closing the dialog loses nothing
                (global-search.tsx). */}
            <GlobalSearchProvider>
              <AppSidebarProvider>
                <AppSidebar
                  action={inSettings ? undefined : <SearchHeaderButton />}
                  label={navigationLabel}
                  footer={
                    <>
                      {/* The System settings entry stays in view at the bottom of the sidebar, outside the scrolling menu. */}
                      {!inSettings && settingsEntry.length ? (
                        <div className='shrink-0 border-t border-sidebar-border'>
                          <NavigationMenu
                            items={settingsEntry}
                            label={t('settings.title')}
                            selectedKey={undefined}
                          />
                        </div>
                      ) : null}
                      <AppSidebarFooter />
                    </>
                  }
                >
                  {inSettings ? <SettingsBack /> : null}
                  {inPersonalSettings ? <PersonalSettingsIdentity /> : null}
                  {/* Application change (ITAM): in the business menu, the
                      groups read as headings with their pages always listed
                      (`sections`), 搜索 sits under 收件箱, and 待办 counts the
                      board's to-dos, 收件箱 the decisions and unread notices
                      waiting on the reader (navigation-counts.ts). */}
                  <NavigationMenu
                    items={menuItems}
                    label={navigationLabel}
                    selectedKey={selectedKey}
                    badges={
                      inSettings
                        ? undefined
                        : { workbench: counts.workbench, inbox: counts.inbox }
                    }
                    sections
                    after={
                      inSettings ? undefined : { inbox: <SearchNavButton /> }
                    }
                  />
                </AppSidebar>
                <div className='flex min-w-0 flex-1 flex-col'>
                  <LayoutHeader className='sticky top-0 z-40 justify-between gap-2'>
                    {/* Application change (ITAM, 2026-11-03, as NocoCRM's): on
                        a phone the brand sits closer to the sidebar's toggle,
                        the toggle's own padding being gap enough. */}
                    <div className='flex min-w-0 items-center gap-1.5 sm:gap-3'>
                      <AppSidebarToggle />
                      {/* Application change (ITAM): the full logo until the
                          sidebar shows it at `md`, a size smaller below `sm`
                          and smaller still where even that has no room
                          (app-brand.tsx), as NocoCRM's. */}
                      <div className='min-w-0 md:hidden'>
                        <AppBrand small />
                      </div>
                      {/* Application change (ITAM, 2026-11-03, as NocoCRM's):
                          no page name on a phone-width pane, where Demo Mode's
                          chip and the header's buttons left it no room. */}
                      <div className='hidden h-5 w-px shrink-0 bg-border sm:block' />
                      {/* The current page's trail: the route tree's, or the one the page declares (`usePageBreadcrumb`). */}
                      <Breadcrumbs
                        denied={denied}
                        className='hidden sm:block'
                      />
                    </div>
                    <HeaderActions />
                  </LayoutHeader>
                  {/* The content row: the page, and beside it the asides plugins register, which take the width they
                      need while the page narrows. */}
                  <div className='relative flex min-h-0 flex-1'>
                    {/* Application change (ITAM, 2026-10-16, as NocoCRM
                        does): the brand tint and watermark on the workbench
                        alone; every other page has the plain light grey. */}
                    <main
                      className={
                        brandSurface
                          ? 'app-brand-surface relative isolate min-h-0 min-w-0 flex-1 overflow-hidden'
                          : 'relative min-h-0 min-w-0 flex-1 overflow-hidden'
                      }
                    >
                      {brandSurface ? (
                        <BrandWatermark className='-z-10' />
                      ) : null}
                      {/* main only positions; the page scrolls in here, so a child page layer laid over main is neither
                          moved by the page's scrolling nor stretched by its height. */}
                      <div className='h-full overflow-y-auto'>
                        <Background>
                          <RememberSettingsReturn inSettings={inSettings} />
                          {/* Application change (ITAM): related-record links
                              open in the drawer this mounts. */}
                          <RecordDrawerProvider>
                            {/* Every page, a plugin's included, renders here: this is where it takes the theme's
                                maximum content width (`--app-content-max-width`), or the whole column on a
                                full-width route. The child page layers inside it re-apply the same width. It stays
                                unpositioned, so those layers keep anchoring to main, and full height, so a page can
                                fill it. */}
                            <div
                              className='mx-auto h-full w-full max-w-(--app-layout-content-width)'
                              data-slot='app-content'
                              style={fullWidth ? FULL_WIDTH : CONTENT_WIDTH}
                            >
                              <RouteLeaveBoundary hidden={loading}>
                                <Outlet />
                              </RouteLeaveBoundary>
                            </div>
                            {/* Inside the drawer's provider: a result opens in
                                the drawer over the page the reader is on. */}
                            <GlobalSearchDialog />
                            {/* Application change (ITAM): what a conversation
                                is tied to, opened in the drawer. */}
                            <ConversationRecordLinks />
                          </RecordDrawerProvider>
                        </Background>
                      </div>
                      {/* Application change (ITAM): the ask box floating at
                          the bottom of the main column (after NocoCRM's). */}
                      <AssistantDock />
                    </main>
                    <AppAsideOutlet />
                  </div>
                </div>
                {hasPersonalSettings && <PersonalSettingsDialog />}
              </AppSidebarProvider>
            </GlobalSearchProvider>
          </AgentChatShell>
        </PageBreadcrumbProvider>
      </RouteTreeProvider>
    </AppLayoutProviders>
  );
}

function RememberSettingsReturn({
  inSettings,
}: {
  readonly inSettings: boolean;
}): null {
  // The layout's own answer for this location, so a page the application owns under a disabled surface is remembered.
  useRememberSettingsReturn(() => inSettings);
  return null;
}
