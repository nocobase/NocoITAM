import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import type { ConversationSummary } from '@nocobase/app-plugin-agents/shared/conversations';
import {
  matchesSearch,
  type GlobalSearchIcon,
  type GlobalSearchSource,
} from '@nocobase/app-plugin-global-search/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useQueries } from '@tanstack/react-query';
import { MessageSquare, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';

import { useChatPanel } from '@nocobase/app-plugin-agents/client/chat';
import {
  buildRouteNavigation,
  buildSettingsNavigation,
  type RouteNavigationItem,
} from '../../routing/route-navigation.js';
import { useRouteAccess, useRouteTree } from '../../routing/route-context.js';
import { ITAM_SOURCE } from './ai-chat.js';
import { useApi } from './api.js';

/**
 * What the global search finds on the client (2026-12-11, after Clarify's
 * command palette): the pages the reader may open, quick ways to create the
 * records people create most, and their conversations with Asset Steward.
 */

/** Every route of the tree, children included. */
function flatten(
  routes: readonly AppClientRegisteredRoute[],
): AppClientRegisteredRoute[] {
  return routes.flatMap((route) => [route, ...flatten(route.children ?? [])]);
}

/** A page's menu icon by its path, for the search's groups of records. */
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

interface PageEntry {
  readonly route: AppClientRegisteredRoute;
  /** The heading it sits under in its menu, if any. */
  readonly parent?: AppClientRegisteredRoute;
}

/** The pages a menu opens: its entries that are pages, under their heading. */
function pagesOf(
  items: readonly RouteNavigationItem[],
  parent?: AppClientRegisteredRoute,
): PageEntry[] {
  return items.flatMap((item) => [
    ...(item.route.componentLoader && item.route.navigation?.title
      ? [{ route: item.route, parent }]
      : []),
    ...pagesOf(
      item.children,
      item.route.navigation?.title ? item.route : parent,
    ),
  ]);
}

/**
 * The pages of the menu and of system settings the reader may open, each
 * under its heading: listed before anything is typed, as a way to get
 * anywhere from the keyboard, and matched by name once something is.
 */
export function usePageSource(): GlobalSearchSource {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const routes = useRouteTree();
  const { denied, loading } = useRouteAccess();
  const pages = useMemo(() => {
    if (loading) return [];
    const seen = new Set<string>();
    return [
      ...pagesOf(buildRouteNavigation(routes, denied)),
      ...pagesOf(buildSettingsNavigation(routes, denied)),
    ].filter(({ route }) => {
      // The settings home and its first page can be the same entry twice.
      if (seen.has(route.path)) return false;
      seen.add(route.path);
      return true;
    });
  }, [routes, denied, loading]);
  const label = (route: AppClientRegisteredRoute) => {
    const title = route.navigation?.title ?? '';
    return t(title, { ns: route.packageName, defaultValue: title });
  };
  return {
    key: 'pages',
    label: t('search.pages'),
    kind: 'navigation',
    items: (term) =>
      pages
        .map(({ route, parent }) => ({
          route,
          title: label(route),
          detail: parent ? label(parent) : undefined,
        }))
        .filter(({ title, detail }) =>
          matchesSearch(`${title} ${detail ?? ''}`, term),
        )
        .map(({ route, title, detail }) => {
          const Icon = route.navigation?.icon as GlobalSearchIcon | undefined;
          return {
            id: route.path,
            title,
            detail,
            icon: Icon ? <Icon className='text-muted-foreground' /> : undefined,
            onSelect: () => void navigate(route.path),
          };
        }),
  };
}

/**
 * The records people create most, each opening its list's create form
 * (`?new=1`): shown only to a reader who may create one.
 */
const CREATE_COMMANDS: readonly {
  readonly collection: string;
  readonly route: string;
  readonly label: string;
}[] = [
  { collection: 'devices', route: 'devices', label: 'devices.new' },
  {
    collection: 'purchaseOrders',
    route: 'purchases',
    label: 'procurement.new',
  },
  { collection: 'people', route: 'people', label: 'people.new' },
  {
    collection: 'entitlements',
    route: 'entitlements',
    label: 'entitlements.new',
  },
  { collection: 'repairs', route: 'repairs', label: 'repairs.new' },
];

/** Quick ways to create a record; asks who may create only while the search is open. */
export function useCommandSource(open: boolean): GlobalSearchSource {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const api = useApi();
  // The same query `useCollectionPermissions` caches, so a list page opened
  // afterwards knows already.
  const permissions = useQueries({
    queries: CREATE_COMMANDS.map((command) => ({
      queryKey: ['itam', 'permissions', command.collection, ['create']],
      queryFn: async () =>
        (
          await api.request<{ data: Record<string, boolean> }>({
            path: 'itam/settings/permissions',
            query: { collection: command.collection, actions: 'create' },
          })
        ).data,
      enabled: open,
      staleTime: 60_000,
    })),
  });
  const allowed = CREATE_COMMANDS.filter(
    (_command, index) => permissions[index]?.data?.create,
  );
  return {
    key: 'commands',
    label: t('search.commands'),
    kind: 'navigation',
    items: (term) =>
      allowed
        .map((command) => ({ command, title: t(command.label) }))
        .filter(({ title }) => matchesSearch(title, term))
        .map(({ command, title }) => ({
          id: command.collection,
          title,
          icon: <Plus className='text-muted-foreground' />,
          onSelect: () => void navigate(`/${command.route}?new=1`),
        })),
  };
}

/** The reader's conversations with Asset Steward whose title or messages match. */
export function useConversationSource(
  available: boolean,
): GlobalSearchSource | undefined {
  const { t } = useTranslation();
  const api = useApi();
  const panel = useChatPanel();
  if (!available) return undefined;
  return {
    key: 'conversations',
    label: t('search.conversations'),
    icon: MessageSquare,
    load: async (term, signal) =>
      (
        await api.request<{ data: ConversationSummary[] }>({
          path: 'agents/conversations',
          query: { q: term, source: ITAM_SOURCE, pageSize: '5' },
          signal,
        })
      ).data.map((conversation) => ({
        id: conversation.id,
        title: conversation.title || t('ai.conversations.untitled'),
        onSelect: () =>
          panel.openChat({ conversationId: conversation.id, view: 'chat' }),
      })),
  };
}
