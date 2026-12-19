import {
  GLOBAL_SEARCH_SHORTCUT,
  GlobalSearchProvider as SearchProvider,
  useGlobalSearch,
} from '@nocobase/app-plugin-global-search/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Search } from 'lucide-react';
import {
  Suspense,
  useState,
  type PropsWithChildren,
  type ReactElement,
} from 'react';
import { useLocation } from 'react-router';

import { ChunkBoundary } from '#components/chunk-boundary';
import { lazyChunk } from '#lib/chunk-reload';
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
import { useCurrentUserId } from '@/lib/itam/permissions';
import { recordOrTabTarget } from '@/lib/itam/record-view';

/**
 * The search's state, in the global search plugin's provider around the
 * whole shell, so the box keeps what was typed while it is closed. The
 * records each person opened lately are kept in this browser under their
 * own key.
 */
export function GlobalSearchProvider({
  children,
}: PropsWithChildren): ReactElement {
  const userId = useCurrentUserId();
  return (
    <SearchProvider
      recentKey={userId ? `itam.search.recent.${userId}` : undefined}
    >
      {children}
    </SearchProvider>
  );
}

const SHORTCUT = GLOBAL_SEARCH_SHORTCUT;

const SearchDialogBody = lazyChunk(() => import('./global-search-dialog.js'));
const RememberRecord = lazyChunk(() => import('./remember-record.js'));

/**
 * The search the sidebar opens; the dialog itself is
 * `global-search-dialog.tsx`. Mounted once for every page, inside the
 * record drawer's provider, so a result opens in the drawer over the page
 * the reader is on.
 *
 * Application change (ITAM, 2026-12-18): the dialog, its command list and
 * the AI answer's Markdown load the first time the box opens rather than
 * with every page; what the reader opens is still remembered on every page.
 */
export function GlobalSearchDialog(): ReactElement | null {
  const search = useGlobalSearch();
  const { pathname } = useLocation();
  const [opened, setOpened] = useState(false);
  if (search?.open && !opened) setOpened(true);
  // A record's detail page counts as opening it, as the drawer does
  // (record-drawer.tsx); only a record's page loads what that takes
  // (2026-12-19).
  const remember =
    search && recordOrTabTarget(pathname) ? (
      <ChunkBoundary variant='quiet'>
        <Suspense fallback={null}>
          <RememberRecord to={pathname} />
        </Suspense>
      </ChunkBoundary>
    ) : null;
  if (!search || !opened) return remember;
  return (
    <>
      {remember}
      <ChunkBoundary
        variant={search.open ? 'floating' : 'quiet'}
        onClose={() => search.setOpen(false)}
      >
        <Suspense fallback={null}>
          <SearchDialogBody />
        </Suspense>
      </ChunkBoundary>
    </>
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
