import type { AppClientBadge } from '@nocobase/app-client';

import { useInboxCount } from './agents.js';

/**
 * The count beside 待决定 in the sidebar (2026-12-22, as NocoCRM's
 * `useDecisionsBadge`): the agents' runs waiting on the reader's decision.
 */
export function useDecisionsBadge(): AppClientBadge | undefined {
  const count = useInboxCount().data ?? 0;
  return count > 0 ? { count } : undefined;
}
