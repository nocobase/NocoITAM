import {
  AIToolRendererProvider,
  ChatExtensionsContext,
} from '@nocobase/app-plugin-agents/client/chat';
import type { ReactElement, ReactNode } from 'react';

import { HistoryOpenPage } from '@/components/itam/ai/history-open-page';
import { useAssistantMessages } from '@/lib/itam/assistant-messages';
import { ITAM_CHAT_EXTENSIONS } from '@/lib/itam/chat-extensions';
import { useDemoConversationFallback } from '@/lib/itam/conversations';
import { useKeepPanelAcrossReload } from '@/lib/itam/panel-reload';
import {
  ITAM_TOOL_RENDERERS,
  useItamToolSteps,
} from '@/lib/itam/tool-renderers';

/**
 * Application change (ITAM): what ITAM adds to the Agents plugin's chat.
 * Since 2026-12-11 the panel, its ✦ button and the conversation pages are
 * the plugin's own (`agents()` in client/plugins.ts); until then they were
 * ITAM's copies of the UI Library's agent-chat block. The plugin draws the
 * panel as an aside of the layout, inside this shell (app-layout.tsx), so
 * it reads ITAM's plan cards among a conversation's messages
 * (`ITAM_CHAT_EXTENSIONS`), the web search's line (`ITAM_TOOL_RENDERERS`)
 * and the names of Asset Steward's tools among the process steps
 * (`useItamToolSteps`) from here. It also reopens the panel after a reload
 * (`useKeepPanelAcrossReload`) and adds 全屏打开 to its history's header
 * (`HistoryOpenPage`).
 */
export function AgentChatShell({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return (
    <ChatExtensionsContext.Provider value={ITAM_CHAT_EXTENSIONS}>
      <AIToolRendererProvider renderers={ITAM_TOOL_RENDERERS}>
        <ItamToolSteps />
        <AssistantMessages />
        <DemoConversationFallback />
        <KeepPanelAcrossReload />
        <HistoryOpenPage />
        {children}
      </AIToolRendererProvider>
    </ChatExtensionsContext.Provider>
  );
}

/** Names Asset Steward's tools in the plugin's process steps. */
function ItamToolSteps(): null {
  useItamToolSteps();
  return null;
}

/** Heads each reply with the assistant's name instead of its model's. */
function AssistantMessages(): null {
  useAssistantMessages();
  return null;
}

/** On a Demo Mode deployment, moves the panel off a conversation the reset removed. */
function DemoConversationFallback(): null {
  useDemoConversationFallback();
  return null;
}

/** Reopens the panel after a reload if it was open. */
function KeepPanelAcrossReload(): null {
  useKeepPanelAcrossReload();
  return null;
}
