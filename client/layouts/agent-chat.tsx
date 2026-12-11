import {
  AIToolRendererProvider,
  ChatExtensionsContext,
} from '@nocobase/app-plugin-agents/client/chat';
import type { ReactElement, ReactNode } from 'react';

import { ITAM_CHAT_EXTENSIONS } from '@/lib/itam/chat-extensions';
import { useDemoConversationFallback } from '@/lib/itam/conversations';
import { ITAM_TOOL_RENDERERS } from '@/lib/itam/tool-renderers';

/**
 * Application change (ITAM): what ITAM adds to the Agents plugin's chat.
 * Since 2026-12-11 the panel, its ✦ button and the conversation pages are
 * the plugin's own (`agents()` in client/plugins.ts); until then they were
 * ITAM's copies of the UI Library's agent-chat block. The plugin draws the
 * panel as an aside of the layout, inside this shell (app-layout.tsx), so
 * it reads ITAM's plan cards among a conversation's messages
 * (`ITAM_CHAT_EXTENSIONS`) and Asset Steward's tool calls drawn as one line
 * each (`ITAM_TOOL_RENDERERS`) from here.
 */
export function AgentChatShell({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return (
    <ChatExtensionsContext.Provider value={ITAM_CHAT_EXTENSIONS}>
      <AIToolRendererProvider renderers={ITAM_TOOL_RENDERERS}>
        <DemoConversationFallback />
        {children}
      </AIToolRendererProvider>
    </ChatExtensionsContext.Provider>
  );
}

/** On a Demo Mode deployment, moves the panel off a conversation the reset removed. */
function DemoConversationFallback(): null {
  useDemoConversationFallback();
  return null;
}
