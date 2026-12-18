import { lazy, Suspense, type ReactElement } from 'react';
import { useLocation } from 'react-router';

import { useIsMobile } from '#hooks/use-mobile';

const AssistantDockBody = lazy(() => import('./assistant-dock.js'));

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

/**
 * The assistant's dock at the bottom of the main column (assistant-dock.tsx).
 *
 * Application change (ITAM, 2026-12-18): the pages it is never shown on, and
 * a phone, decide before the dock mounts, so they neither download it nor
 * ask for the assistant's status, its agents and models, or the settings
 * that would only hide it.
 */
export function AssistantDock(): ReactElement | null {
  const { pathname } = useLocation();
  const isMobile = useIsMobile();
  if (isMobile || hiddenOn(pathname)) return null;
  return (
    <Suspense fallback={null}>
      <AssistantDockBody />
    </Suspense>
  );
}
