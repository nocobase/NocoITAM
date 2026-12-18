import {
  Activity,
  Suspense,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from 'react';
import { useLocation } from 'react-router';

import { ChunkBoundary } from '#components/chunk-boundary';
import { lazyChunk } from '#lib/chunk-reload';

const AssistantDockBody = lazyChunk(() => import('./assistant-dock.js'));

/**
 * Pages the dock is not shown on: the workbench, a board filling the window
 * whose columns end where it would sit; a conversation's own page, which has
 * a composer of its own; and 设置, whose tables and save buttons it would
 * cover.
 */
function hiddenOn(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/agent-chat' ||
    pathname.startsWith('/agent-chat/') ||
    pathname === '/settings' ||
    pathname.startsWith('/settings/')
  );
}

/** The width below which `useIsMobile` calls the screen a phone's. */
const PHONE = '(max-width: 767px)';

/**
 * Whether the screen is a phone's, known on the first render. `useIsMobile`
 * (the shadcn hook) answers false until its effect has run, which on a
 * phone's first page would start downloading the dock it then hides.
 */
function usePhone(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = phoneQuery();
      query?.addEventListener('change', changed);
      return () => query?.removeEventListener('change', changed);
    },
    () => phoneQuery()?.matches ?? false,
    () => false,
  );
}

function phoneQuery(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia(PHONE)
    : undefined;
}

/**
 * The assistant's dock at the bottom of the main column (assistant-dock.tsx).
 *
 * Application change (ITAM, 2026-12-18): a page it is never shown on, and a
 * phone, decide before the dock is downloaded, so signing in on one of them
 * neither loads it nor asks for the assistant's status, its agents and
 * models, or the settings that would only hide it. Once shown it stays
 * mounted, hidden through `Activity` on such pages: what was typed and
 * attached is still there on the way back, as it was when the dock hid
 * itself, while a hidden `Activity` runs no effects, so its queries neither
 * refetch nor keep room at the page's foot. Signing out leaves the layout
 * and takes the draft with it.
 */
export function AssistantDock(): ReactElement | null {
  const { pathname } = useLocation();
  const isMobile = usePhone();
  const hidden = isMobile || hiddenOn(pathname);
  const [loaded, setLoaded] = useState(!hidden);
  if (!hidden && !loaded) setLoaded(true);
  if (!loaded) return null;
  return (
    <Activity mode={hidden ? 'hidden' : 'visible'}>
      {/* A dock that cannot load is left out; the page works without it. */}
      <ChunkBoundary variant='quiet'>
        <Suspense fallback={null}>
          <AssistantDockBody />
        </Suspense>
      </ChunkBoundary>
    </Activity>
  );
}
