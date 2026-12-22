import {
  realtimeClientToken,
  useApiClient,
  useService,
} from '@nocobase/app-client';
import {
  fetchUnreadCount,
  subscribeToInboxInvalidations,
} from '@nocobase/app-plugin-notification-in-app/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useMatch } from 'react-router';
import { useWorkScope } from './work-scope.js';

import { useInboxCount } from './agents.js';
import { useWorkCards } from './my-work.js';

/**
 * The number beside the sidebar's 待办 (2026-10-17, asked for by the
 * product owner) and the one leading the browser tab's title. 待办: the
 * reader's own to-dos (我的, 2026-10-22; it followed the board's 全部 / 我的
 * until then), kept live with the board. `inbox`, for the tab's title (as
 * NocoCRM's `useInboxTitleCount`, 2026-12-22): the agents' runs waiting on
 * the reader in 待决定 and the unread notifications the header's bell
 * counts, which never overlap. 待决定's own count is its route's badge
 * (`decisions-badge.ts`), the same query.
 */
export function useNavigationCounts(): {
  readonly workbench: number;
  readonly inbox: number;
} {
  const api = useApiClient();
  const realtime = useService(realtimeClientToken);
  const queryClient = useQueryClient();
  // On the personal board, share its full query instead of asking twice.
  const onBoard = useMatch('/');
  const scope = useWorkScope();
  const cards = useWorkCards('mine', {
    countsOnly: !onBoard || scope !== 'mine',
  });
  const decisions = useInboxCount().data ?? 0;
  // The same query, and the same live refresh, as the header's bell.
  const unread = useQuery({
    queryKey: ['notifications', 'in-app', 'unread-count'],
    queryFn: ({ signal }) => fetchUnreadCount(api, signal),
  });
  useEffect(
    () =>
      subscribeToInboxInvalidations(realtime, window, () => {
        void queryClient.invalidateQueries({
          queryKey: ['notifications', 'in-app', 'unread-count'],
        });
      }),
    [realtime, queryClient],
  );
  return {
    workbench: cards.reduce((sum, card) => sum + card.count, 0),
    inbox: decisions + (unread.data ?? 0),
  };
}
