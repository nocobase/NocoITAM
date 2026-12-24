import {
  useChatPanel,
  useConversationList,
} from '@nocobase/app-plugin-agents/client/chat';
import type { ConversationSummary } from '@nocobase/app-plugin-agents/shared/conversations';
import { useEffect } from 'react';

import { useDemoMode } from '@nocobase/app-plugin-demo-mode/client';

/**
 * The assistant's conversations as ITAM reads them. The panel's history and
 * the conversations page are the Agents plugin's since 2026-12-11.
 */

/** The conversations a list shows: every page's, the global search's included. */
function listedConversations(
  pages:
    readonly { readonly items: readonly ConversationSummary[] }[] | undefined,
): ConversationSummary[] {
  return (pages ?? []).flatMap((page) => page.items);
}

/**
 * On a Demo Mode deployment, the panel open on a conversation the account no
 * longer has (it was open before the demo's daily reset, or under another
 * account) moves to the latest one, the demo's first (2026-10-25), rather
 * than say it cannot be opened.
 */
export function useDemoConversationFallback(): void {
  const panel = useChatPanel();
  const demo = useDemoMode();
  const { available, open, conversationId, openChat } = panel;
  // The shell calls this on every page: the list is read only where the
  // answer is used, never for a reader the assistant is closed to.
  const checking = demo && available && open && conversationId !== null;
  const list = useConversationList({}, checking);
  const listed = listedConversations(list.data?.pages);
  const latest = listed[0]?.id ?? null;
  const gone =
    checking &&
    list.isSuccess &&
    // A list read before this conversation began does not have it yet.
    !list.isFetching &&
    !listed.some((conversation) => conversation.id === conversationId);
  useEffect(() => {
    if (gone && latest) openChat({ conversationId: latest, view: 'chat' });
  }, [gone, latest, openChat]);
}
