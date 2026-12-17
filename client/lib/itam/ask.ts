import { createUuid, useToaster } from '@nocobase/app-client';
import {
  agentsQueryClient,
  chatKeys,
  newConversationAgent,
  useChatAgents,
  useChatAttachments,
  useChatPanel,
  useChatApi,
  type ChatContextItem,
} from '@nocobase/app-plugin-agents/client/chat';
import {
  limitBytes,
  useFileUploadLimit,
} from '@nocobase/app-plugin-file/client';
import {
  CHAT_ATTACHMENTS_PER_MESSAGE_MAX,
  type ChatAgent,
  type MessageAttachment,
} from '@nocobase/app-plugin-agents/shared/conversations';
import type { ModelRef } from '@nocobase/app-plugin-agents/shared/models';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback, useMemo, useState } from 'react';

import { useAiStatus } from './ai.js';
import {
  contextOf,
  itamChatAgent,
  ITAM_SOURCE,
  useStartConversation,
} from './ai-chat.js';
import { useDemoMode } from '@nocobase/app-plugin-demo-mode/client';

/**
 * The source of a question asked from the global search (全局搜索,
 * `itam-agents/index.ts`), apart from those asked on a page (`ITAM_SOURCE`).
 */
export const SEARCH_SOURCE = 'itam-search';

/**
 * Asking the assistant from outside its panel (2026-10-16, after NocoCRM's
 * `agent-chat/ask.ts`): whether it can answer, the models a new conversation
 * may answer with, the files a question carries, asking at once (the ask box
 * at the bottom of pages) and opening a conversation about a record.
 */

export type AgentReadiness =
  | {
      readonly state: 'loading';
      readonly agent: null;
      readonly reason?: undefined;
    }
  | {
      readonly state: 'ready';
      readonly agent: ChatAgent;
      readonly reason?: undefined;
    }
  | {
      readonly state: 'unavailable';
      readonly agent: ChatAgent | null;
      readonly reason: string;
    };

/**
 * The Chat Agent ITAM's conversations go to (`itamChatAgent`), as Asset
 * Steward, and whether it can answer now: `/itam/ai/status` says
 * whether a usable model is there.
 */
export function useAgentReadiness(): AgentReadiness {
  const { t } = useTranslation();
  const panel = useChatPanel();
  const agents = useChatAgents(panel.available);
  const status = useAiStatus();
  const demo = useDemoMode();
  if (agents.isLoading || status.isLoading)
    return { state: 'loading', agent: null };
  const agent = itamChatAgent(agents.data);
  // A Demo Mode deployment refuses every write, a new conversation's too
  // (2026-10-25): the boxes say so rather than take a question they cannot
  // send. The conversations the demo comes with can still be read.
  if (demo)
    return { state: 'unavailable', agent, reason: t('ai.demoReadOnly') };
  if (!agent || status.data?.available !== true)
    return { state: 'unavailable', agent, reason: t('ai.unavailable') };
  return { state: 'ready', agent };
}

/**
 * A Chat Agent a question from a page may go to, named for the menu, with
 * the model it answers with: a new conversation names the model, and the
 * plugin files it under the Chat Agent of that model.
 */
export interface AskAgent {
  readonly id: string;
  readonly label: string;
  readonly model: ModelRef;
}

/**
 * The Chat Agents a question from a page may go to, as the panel's picker
 * offers them, and the one it goes to, by the plugin's own rule
 * (`newConversationAgent`): the one picked for this question, else the one
 * the reader's last new conversation went to, else their default, else the
 * team's (Asset Steward). A conversation ITAM starts remembers its agent
 * with the plugin (`useStartConversation`), so the box, the global search
 * and the panel start from the same agent; `reset` drops this question's
 * pick once it is sent.
 *
 * Since 2026-12-11. Until then the box offered the services' chat models,
 * the work model first, so a question went to whichever Chat Agent
 * answered with that model; for part of that day it remembered its own
 * choice apart from the panel's.
 */
export function useAskAgents(): {
  readonly agents: readonly AskAgent[];
  readonly agent: AskAgent | undefined;
  readonly select: (id: string) => void;
  readonly reset: () => void;
} {
  const panel = useChatPanel();
  const chatAgents = useChatAgents(panel.available);
  const [picked, setPicked] = useState<string | null>(null);
  const online = useMemo(
    () =>
      (chatAgents.data ?? []).filter(
        (item) => item.mode === 'online' && item.chatModel,
      ),
    [chatAgents.data],
  );
  const agents = useMemo(
    () =>
      online.map((item): AskAgent => ({
        id: item.id,
        label: item.name,
        model: {
          modelService: item.chatModel!.modelService,
          model: item.chatModel!.model,
        },
      })),
    [online],
  );
  const chosen = newConversationAgent(
    online,
    picked,
    panel.lastAgentId ?? null,
  );
  const reset = useCallback(() => setPicked(null), []);
  return {
    agents,
    agent: agents.find((item) => item.id === chosen?.id),
    select: setPicked,
    reset,
  };
}

/** A file a question carries: uploading, sent once done, or refused. */
export interface AskFile {
  readonly uid: string;
  readonly filename: string;
  readonly size: number;
  readonly mimeType: string;
  readonly status: 'uploading' | 'done' | 'error';
  readonly attachment?: MessageAttachment;
  readonly error?: string;
}

export interface AskFiles {
  readonly files: readonly AskFile[];
  readonly uploading: boolean;
  readonly ready: readonly MessageAttachment[];
  readonly upload: (files: readonly File[]) => void;
  readonly remove: (uid: string) => void;
  readonly clear: () => void;
}

/**
 * The files of a question, uploaded through the plugin as soon as they are
 * picked, within its limits (size, count).
 */
export function useAskFiles(): AskFiles {
  const { t } = useTranslation();
  const toaster = useToaster();
  const uploads = useChatAttachments();
  // The default disk's upload limit, which the chat's uploads are checked
  // against since Agents 2.0.0-beta.11 (Drive's per-disk limits).
  const sizeMax = limitBytes(useFileUploadLimit());
  const [files, setFiles] = useState<readonly AskFile[]>([]);
  const upload = useCallback(
    (picked: readonly File[]): void => {
      const room = CHAT_ATTACHMENTS_PER_MESSAGE_MAX - files.length;
      if (picked.length > room)
        toaster.show({
          type: 'error',
          title: t('ai.dock.tooManyFiles', {
            count: CHAT_ATTACHMENTS_PER_MESSAGE_MAX,
          }),
        });
      const accepted = picked.slice(0, Math.max(0, room)).filter((file) => {
        if (file.size <= sizeMax) return true;
        toaster.show({
          type: 'error',
          title: t('ai.dock.fileTooLarge', { name: file.name }),
        });
        return false;
      });
      const pending = accepted.map((file) => ({
        file,
        entry: {
          uid: createUuid(),
          filename: file.name || `pasted-${String(Date.now())}`,
          size: file.size,
          mimeType: file.type,
          status: 'uploading' as const,
        } satisfies AskFile,
      }));
      setFiles((current) => [...current, ...pending.map(({ entry }) => entry)]);
      const settle = (uid: string, change: Partial<AskFile>): void =>
        setFiles((list) =>
          list.map((item) =>
            item.uid === uid ? { ...item, ...change } : item,
          ),
        );
      for (const { file, entry } of pending)
        uploads.upload(file).then(
          (attachment) => settle(entry.uid, { status: 'done', attachment }),
          (error: unknown) => {
            settle(entry.uid, {
              status: 'error',
              ...(error instanceof Error ? { error: error.message } : {}),
            });
            toaster.show({
              type: 'error',
              title: t('ai.dock.uploadFailed', { name: entry.filename }),
            });
          },
        );
    },
    [files.length, sizeMax, t, toaster, uploads],
  );
  const remove = useCallback(
    (uid: string) => {
      const gone = files.find((item) => item.uid === uid);
      if (gone?.attachment) uploads.discard(gone.attachment);
      setFiles((current) => current.filter((item) => item.uid !== uid));
    },
    [files, uploads],
  );
  const clear = useCallback(() => setFiles([]), []);
  return {
    files,
    uploading: files.some((item) => item.status === 'uploading'),
    ready: files.flatMap((item) =>
      item.status === 'done' && item.attachment ? [item.attachment] : [],
    ),
    upload,
    remove,
    clear,
  };
}

/**
 * Asking the assistant at once from outside the panel: the conversation is
 * created with the question, then the panel opens on it. One not created
 * leaves the text with the caller (the promise rejects).
 */
export function useAskAgent(): (question: {
  readonly text: string;
  readonly items?: readonly ChatContextItem[];
  readonly attachments?: readonly MessageAttachment[];
  readonly model?: ModelRef;
  readonly agent: ChatAgent;
}) => Promise<void> {
  const start = useStartConversation();
  const panel = useChatPanel();
  return useCallback(
    async ({ text, items = [], attachments = [], model }) => {
      const context = contextOf(window.location.pathname, items);
      const conversationId = await start({
        content: text,
        source: ITAM_SOURCE,
        attachments,
        ...(context ? { context } : {}),
        ...(model ? { model } : {}),
      });
      panel.clearPinned();
      panel.openChat({ conversationId, view: 'chat' });
    },
    [start, panel],
  );
}

/**
 * A new conversation about the given records, sending nothing: the earlier
 * pins are dropped first, so a second call replaces them.
 */
export function useDiscuss(): (pins: readonly ChatContextItem[]) => void {
  const panel = useChatPanel();
  return useCallback(
    (pins) => {
      panel.clearPinned();
      panel.openChat({ conversationId: null, view: 'chat' });
      for (const pin of pins) panel.openChat({ pin });
      panel.focusComposer();
    },
    [panel],
  );
}

/**
 * A question from the global search, answered in its dialog (2026-10-16,
 * after NocoCRM's): the conversation is created and the question sent,
 * nothing opened; its id comes back for the dialog to follow. Since
 * 2026-12-11 it is kept like any conversation, titled by the question
 * rather than the prompt it was sent in, so it stays in the lists and the
 * search finds it again; until then it was deleted unless the reader went
 * on asking. Its source is the global search's (`SEARCH_SOURCE`), so the
 * history's source filter tells it from a question asked on a page.
 */
export function useSearchQuestion(): (question: string) => Promise<string> {
  const { t } = useTranslation();
  const startConversation = useStartConversation();
  const chatApi = useChatApi();
  return useCallback(
    async (question) => {
      const conversationId = await startConversation({
        content: t('ai.prompts.globalSearch', { text: question }),
        source: SEARCH_SOURCE,
      });
      await chatApi
        .updateConversation(conversationId, { title: question.slice(0, 200) })
        .catch(() => undefined);
      // The conversation lists live in the Agents plugin's own query
      // client, not the application's, so the new title shows there.
      void agentsQueryClient().invalidateQueries({ queryKey: chatKeys.lists });
      return conversationId;
    },
    [t, startConversation, chatApi],
  );
}
