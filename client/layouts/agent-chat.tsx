import {
  AIToolRendererProvider,
  CHAT_PANEL_ID,
  ChatExtensionsContext,
  useChatPanel,
} from '@nocobase/app-plugin-agents/client/chat';
import { useTranslation } from '@nocobase/i18n/client';
import { Sparkles } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { useAiStatus } from '@/lib/itam/ai';
import { ITAM_CHAT_EXTENSIONS } from '@/lib/itam/chat-extensions';
import { ITAM_TOOL_RENDERERS } from '@/lib/itam/tool-renderers';
import {
  useDemoConversationFallback,
  useToggleAssistant,
} from '@/lib/itam/conversations';
import { ChatPanel } from '#extensions/nocobase-agent-chat/chat-panel';
import { useDemoChatInput } from '#components/itam/ai/demo-chat';
import { Button } from '#components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

/**
 * Application change (ITAM, template 1.0.0-beta.64): the assistant is the
 * Agents plugin's chat. Its state is the plugin's, which it holds around the
 * layout since template 2.0 (`agents()` in client/plugins.ts, `chatPath`
 * `/agent-chat`), so the panel keeps its conversation across pages, a page
 * can say what it shows (`useChatContextSource`) and ⌘J opens it; a
 * conversation's own page is `/agent-chat/:conversationId`. A chat state of
 * ITAM's own here would leave the header button and the panel on two
 * different ones (as NocoCRM found, 2026-12-02). The panel itself (`ChatPanel`, the UI
 * Library's agent-chat block) is drawn here, fixed at the window's right
 * edge over the whole height as NocoCRM's is (2026-10-16), the page making
 * room for it from 1280px (`itam-page-main`, styles.css). ITAM adds its plan
 * cards among a conversation's messages (`ITAM_CHAT_EXTENSIONS`), and draws
 * Asset Steward's tool calls as one line each (`ITAM_TOOL_RENDERERS`).
 */
export function AgentChatShell({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return (
    <ChatExtensionsContext.Provider value={ITAM_CHAT_EXTENSIONS}>
      <AIToolRendererProvider renderers={ITAM_TOOL_RENDERERS}>
        {children}
        <ItamChatPanel />
        {/* Application change (ITAM, 2026-11-03): no floating button
            below `md`; the header's ✨ button opens the panel on every
            width, and the button sat over the page's corner. */}
      </AIToolRendererProvider>
    </ChatExtensionsContext.Provider>
  );
}

/** The panel, its composer closed on a Demo Mode deployment (`useDemoChatInput`). */
function ItamChatPanel(): ReactElement {
  useDemoConversationFallback();
  return <ChatPanel inputAvailability={useDemoChatInput()} />;
}

/**
 * The header's entry to the assistant (2026-10-16, after NocoCRM's ✨
 * button): first of the header's actions, in the frame the theme button
 * wears with the sparkle in the primary colour, on every page. It toggles
 * the panel as ⌘J does, back where it was left — on the latest
 * conversation when it holds none (`useToggleAssistant`). While the assistant cannot
 * answer (no usable model, Asset Steward switched off) it stays, disabled, and says
 * why.
 */
export function AgentChatButton(): ReactElement | null {
  const { t } = useTranslation();
  const panel = useChatPanel();
  const toggle = useToggleAssistant();
  const status = useAiStatus();
  if (!panel.available || status.isLoading) return null;
  const ready = status.data?.available === true;
  const label = ready ? t('ai.ask') : t('ai.unavailable');
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          // A disabled button takes no pointer events, so the tooltip that
          // says why hangs on a wrapper.
          <span className='inline-flex' />
        }
      >
        <Button
          size='icon'
          variant='outline'
          className='size-10 rounded-xl border-border bg-background/60 hover:bg-accent/50'
          aria-label={label}
          aria-expanded={panel.open}
          aria-controls={CHAT_PANEL_ID}
          aria-keyshortcuts='Meta+J Control+J'
          disabled={!ready}
          onClick={toggle}
        >
          <Sparkles className='size-5 text-primary' aria-hidden='true' />
        </Button>
      </TooltipTrigger>
      <TooltipContent side='bottom'>{label}</TooltipContent>
    </Tooltip>
  );
}
