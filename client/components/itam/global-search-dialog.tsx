import {
  GlobalSearchDialog as SearchDialog,
  useGlobalSearch,
  type GlobalSearchAsk,
  type GlobalSearchRecordGroup,
  type GlobalSearchSource,
} from '@nocobase/app-plugin-global-search/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useQueries } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useMemo, type ReactElement } from 'react';
import { useNavigate } from 'react-router';

import { SearchAnswer } from '@/components/itam/ai/search-answer';
import { useItamAi } from '@/lib/itam/ai-chat';
import { useApi, type ItamRecord } from '@/lib/itam/api';
import { useSearchQuestion } from '@/lib/itam/ask';
import { useOpenRecord } from '@/lib/itam/record-drawer';
import {
  SEARCH_PAGES,
  searchRowDetail,
  searchRowTitle,
  useRouteIcons,
} from '@/lib/itam/search';

/**
 * The records people create most, each opening its list's create form
 * (`?new=1`): listed before anything is typed, only to a reader who may
 * create one.
 */
const CREATE_COMMANDS: readonly {
  readonly collection: string;
  readonly route: string;
  /** What it creates, under the 新建 heading: the list's menu name. */
  readonly label: string;
}[] = [
  { collection: 'devices', route: 'devices', label: 'navigation.devices' },
  {
    collection: 'stockItems',
    route: 'accessories',
    label: 'navigation.accessories',
  },
  {
    collection: 'stockItems',
    route: 'consumables',
    label: 'navigation.consumables',
  },
  {
    collection: 'stockItems',
    route: 'components',
    label: 'navigation.components',
  },
  {
    collection: 'entitlements',
    route: 'entitlements',
    label: 'navigation.entitlements',
  },
  {
    collection: 'purchaseOrders',
    route: 'purchases',
    label: 'navigation.procurement',
  },
  { collection: 'repairs', route: 'repairs', label: 'navigation.repairs' },
  {
    collection: 'disposals',
    route: 'disposals',
    label: 'navigation.disposals',
  },
  { collection: 'auditTasks', route: 'audits', label: 'navigation.audits' },
];

/** 新建: quick ways to create a record; asks who may create only while the search is open. */
function useCommandSource(open: boolean): GlobalSearchSource {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const api = useApi();
  // The same query `useCollectionPermissions` caches, so a list page opened
  // afterwards knows already.
  const collections = [
    ...new Set(CREATE_COMMANDS.map((command) => command.collection)),
  ];
  const permissions = useQueries({
    queries: collections.map((collection) => ({
      queryKey: ['itam', 'permissions', collection, ['create']],
      queryFn: async () =>
        (
          await api.request<{ data: Record<string, boolean> }>({
            path: 'itam/settings/permissions',
            query: { collection, actions: 'create' },
          })
        ).data,
      enabled: open,
      staleTime: 60_000,
    })),
  });
  const allowed = CREATE_COMMANDS.filter(
    (command) =>
      permissions[collections.indexOf(command.collection)]?.data?.create,
  );
  return {
    key: 'commands',
    label: t('search.commands'),
    kind: 'navigation',
    // A line of buttons under the records opened lately.
    layout: 'row',
    // Only before anything is typed: words search records.
    items: (term) =>
      term
        ? []
        : allowed.map((command) => ({
            id: command.route,
            title: t(command.label),
            icon: <Plus className='text-muted-foreground' />,
            onSelect: () => void navigate(`/${command.route}?new=1`),
          })),
  };
}

/**
 * The search the sidebar opens (2026-10-05, after InvGate's; the global
 * search plugin's dialog since 2026-12-11): one box over every list the
 * reader may read, and nothing else — no pages, commands or conversations
 * (tried after Clarify's on 2026-12-11 and dropped the same day: the
 * sidebar already lists the pages, a list's own button creates, and the
 * chat lists its conversations).
 *
 * - **Search** answers as it is typed, without a model: matches grouped by
 *   the list they belong to, the first few each, opening in the record
 *   drawer; a group's last row opens its list searched for the same words.
 *   The server's groups are `server/providers/itam/global-search.ts`.
 * - **Ask AI** asks Asset Steward, answered in the dialog
 *   (`SearchAnswer`), on one of ITAM's conversations titled by the
 *   question.
 *
 * Rendered by `GlobalSearchDialog` (global-search.tsx) once the box first
 * opens, inside the record drawer's provider, so a result opens in the
 * drawer over the page the reader is on.
 */
export default function GlobalSearchDialogBody(): ReactElement | null {
  const { t } = useTranslation();
  const search = useGlobalSearch();
  const navigate = useNavigate();
  const openRecord = useOpenRecord();
  const icons = useRouteIcons();
  const ai = useItamAi();
  const askQuestion = useSearchQuestion();
  const commands = useCommandSource(search?.open ?? false);

  const groups = useMemo(
    (): GlobalSearchRecordGroup[] =>
      Object.entries(SEARCH_PAGES).map(([key, page]) => ({
        key,
        label: t(page.title),
        icon: icons.get(`/${page.route}`),
        title: (row) => searchRowTitle(key, row as ItamRecord),
        detail: (row) =>
          searchRowDetail(key, row as ItamRecord, t) || undefined,
        open: (row) => openRecord(`/${page.route}/${String(row.id)}`),
        showAll: (term) =>
          void navigate(
            `/${page.route}?${new URLSearchParams({ q: term }).toString()}`,
          ),
      })),
    [t, icons, openRecord, navigate],
  );
  const ask: GlobalSearchAsk | undefined = ai.available
    ? {
        start: askQuestion,
        Answer: SearchAnswer,
        placeholder: t('search.askPlaceholder'),
        hint: t('search.askHint'),
      }
    : undefined;
  if (!search) return null;
  return (
    <SearchDialog
      groups={groups}
      sources={[commands]}
      ask={ask}
      placeholder={t('search.placeholder')}
      hint={t('search.hint')}
    />
  );
}
