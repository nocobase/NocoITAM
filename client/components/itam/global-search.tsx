import {
  GLOBAL_SEARCH_SHORTCUT,
  GlobalSearchDialog as SearchDialog,
  useGlobalSearch,
  type GlobalSearchAsk,
  type GlobalSearchRecordGroup,
  type GlobalSearchSource,
} from '@nocobase/app-plugin-global-search/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Search } from 'lucide-react';
import { useMemo, type ReactElement } from 'react';
import { useNavigate } from 'react-router';

import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { SearchAnswer } from '@/components/itam/ai/search-answer';
import { useItamAi } from '@/lib/itam/ai-chat';
import type { ItamRecord } from '@/lib/itam/api';
import { useSearchQuestion } from '@/lib/itam/ask';
import { useOpenRecord } from '@/lib/itam/record-drawer';
import {
  SEARCH_PAGES,
  searchRowDetail,
  searchRowTitle,
} from '@/lib/itam/search';
import {
  useCommandSource,
  useConversationSource,
  usePageSource,
  useRouteIcons,
} from '@/lib/itam/search-sources';

// The search's state lives in the global search plugin's provider, around
// the whole shell, so the box keeps what was typed while it is closed.
export { GlobalSearchProvider } from '@nocobase/app-plugin-global-search/client';

const SHORTCUT = GLOBAL_SEARCH_SHORTCUT;

/**
 * The search the sidebar opens (2026-10-05, after InvGate's; the global
 * search plugin's dialog since 2026-12-11): one box over every list the
 * reader may read, the pages they may open and the records they may create
 * (after Clarify's), and their conversations.
 *
 * - **Search** answers as it is typed, without a model: matches grouped by
 *   the list they belong to, the first few each, opening in the record
 *   drawer; a group's last row opens its list searched for the same words.
 *   The server's groups are `server/providers/itam/global-search.ts`.
 * - **Ask AI** asks Asset Steward, answered in the dialog
 *   (`SearchAnswer`), on one of ITAM's conversations titled by the
 *   question.
 *
 * Mounted inside the record drawer's provider, so a result opens in the
 * drawer over the page the reader is on.
 */
export function GlobalSearchDialog(): ReactElement | null {
  const { t } = useTranslation();
  const search = useGlobalSearch();
  const navigate = useNavigate();
  const openRecord = useOpenRecord();
  const icons = useRouteIcons();
  const ai = useItamAi();
  const askQuestion = useSearchQuestion();
  const pages = usePageSource();
  const commands = useCommandSource(search?.open ?? false);
  const conversations = useConversationSource(Boolean(ai.available));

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
  const sources: GlobalSearchSource[] = [
    ...(conversations ? [conversations] : []),
    pages,
    commands,
  ];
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
      sources={sources}
      ask={ask}
      placeholder={t('search.placeholder')}
    />
  );
}

// Application change (ITAM, 2026-10-14): 搜索 is not a page but the dialog,
// so it is drawn in the sidebar rather than declared as a route. It sits
// beside the brand, as NocoCRM has it (AppSidebar's `action`), with its
// shortcut on hover; in the phone's sheet it closes the sheet first, which
// would cover the dialog.
export function SearchHeaderButton(): ReactElement | null {
  const { t } = useTranslation();
  const search = useGlobalSearch();
  const { isMobile, setOpenMobile } = useSidebar();
  if (!search) return null;
  const label = t('navigation.search');
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            // The menu's own colour, in a box larger than the icon for the
            // hover's ground, pulled back by its margin.
            className='-m-1 size-7 rounded-md p-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
            onClick={() => {
              if (isMobile) setOpenMobile(false);
              search.setOpen(true);
            }}
            size='icon-sm'
            variant='ghost'
          />
        }
      >
        <Search />
      </TooltipTrigger>
      <TooltipContent side='bottom'>
        {isMobile ? label : `${label} · ${SHORTCUT}`}
      </TooltipContent>
    </Tooltip>
  );
}

// The collapsed sidebar has no room beside its mark, so there the search is
// an entry of the menu under the workbench (NavigationMenu's `after`), with
// the same tooltip as the pages around it.
export function SearchNavButton(): ReactElement | null {
  const { t } = useTranslation();
  const search = useGlobalSearch();
  const { isMobile, state } = useSidebar();
  if (!search || isMobile || state !== 'collapsed') return null;
  const label = t('navigation.search');
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={`${label} (${SHORTCUT})`}
        onClick={() => search.setOpen(true)}
      >
        <Search />
        <span>{label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
