import { createUuid, useToaster } from '@nocobase/app-client';
import {
  buildPageContext,
  useChatAgents,
  useChatContextSource,
  useChatController,
  useChatModels,
  useChatPanel,
  type ChatContextItem,
} from '@nocobase/app-plugin-agents/client/chat';
import type {
  ChatAgent,
  ConversationSource,
  MessageAttachment,
  PageContext,
} from '@nocobase/app-plugin-agents/shared/conversations';
import type { ModelRef } from '@nocobase/app-plugin-agents/shared/models';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback, useMemo } from 'react';

import {
  AI_PATH,
  useAiStatus,
  type AiReading,
  type AiReadingTask,
} from './ai.js';
import { useApi } from './api.js';

/**
 * The assistant as the pages see it (template 1.0.0-beta.64): Asset Steward on the
 * Agents plugin, in its chat panel (`client/layouts/agent-chat.tsx`).
 * Whether a model is there to answer, asking a question with the page's
 * record pinned, and opening a conversation. Without a model the page
 * shortcuts hide and the pages keep their plain forms.
 */
export interface ItamAi {
  readonly available: boolean;
  /**
   * Opens the panel on a new conversation about `pins` (records the page
   * shows) and sends the prompt; `autoSend: false` drafts it in the
   * composer instead, for a request the person completes.
   */
  readonly ask: (
    prompt: string,
    options?: {
      readonly autoSend?: boolean;
      readonly pins?: readonly ChatContextItem[];
    },
  ) => void;
  /** Opens the panel on a conversation that already exists. */
  readonly openConversation: (conversationId: string) => void;
}

/** Where ITAM's conversations come from (`itam-agents/index.ts`). */
export const ITAM_SOURCE = 'itam';

/**
 * The agent ITAM's conversations go to: the plugin's native online agent,
 * which Asset Steward is (Agents plugin 1.0, 2026-10-20,
 * `itam-agents/assistant.ts`). A runner agent cannot take ITAM's tools, so
 * ITAM's own ways of asking never go to one.
 */
export const ITAM_AGENT = 'online';

/**
 * The Chat Agent a new ITAM conversation answers through, from the plugin's
 * catalog: the reader's default, else the team's, else the first. Since
 * Agents plugin 2.0 (template 2.0.0-beta.13) the catalog lists each Chat
 * Agent under an id of its own (`chat-…`) with `mode: 'online'`;
 * `ITAM_AGENT` is only the id a conversation is created with. Looking it
 * up by that id found nothing, which hid every AI entry point that asks
 * through `useItamAi` or `useAgentReadiness` until 2026-12-11.
 */
export function itamChatAgent(
  agents: readonly ChatAgent[] | undefined,
): ChatAgent | null {
  const chat = agents?.filter((agent) => agent.mode === 'online') ?? [];
  return (
    chat.find((agent) => agent.isMyDefault) ??
    chat.find((agent) => agent.isSystemDefault) ??
    chat[0] ??
    null
  );
}

/** A model's key as Asset Steward's models list it, `service/model`. */
function modelKey(model: ModelRef): string {
  return `${model.modelService}/${model.model}`;
}

/**
 * The model a new ITAM conversation starts on (2026-12-11): the first of
 * `preferred` that Asset Steward may answer with, else its default.
 * `steward` holds the keys of its models, the default first; undefined
 * when it has none.
 */
export function stewardModel(
  steward: readonly string[],
  preferred: readonly (ModelRef | null | undefined)[],
): ModelRef | undefined {
  const choice = preferred.find(
    (model): model is ModelRef =>
      Boolean(model) && steward.includes(modelKey(model as ModelRef)),
  );
  if (choice) return choice;
  const [first] = steward;
  // Split at the first slash: a service name has none, a model may.
  const slash = first?.indexOf('/') ?? -1;
  return first && slash > 0
    ? { modelService: first.slice(0, slash), model: first.slice(slash + 1) }
    : undefined;
}

/**
 * Whether a new conversation answering with `model` may search the web
 * (2026-12-10): the plugin can search with the model and its Chat Agent
 * may (its setting on 系统设置 → AI → Agent). Asset Steward's scope gives
 * its models, so the plugin does not apply the Chat Agent's setting itself:
 * the conversation is created with `webSearch` as its own panel does.
 */
export function useWebSearchFor(
  enabled = true,
): (model: ModelRef | null | undefined) => boolean {
  const catalog = useChatModels(enabled, { chatAgents: true });
  return useCallback(
    (model) => {
      if (!model) return false;
      const option = catalog.data
        ?.find((service) => service.name === model.modelService)
        ?.models.find(
          (item) => item.kind === 'chat' && item.value === model.model,
        );
      return Boolean(
        option?.capabilities?.webSearch && option.agent?.webSearch !== false,
      );
    },
    [catalog.data],
  );
}

/** The page context a question is sent with: the given records only. */
export function contextOf(
  route: string,
  items: readonly ChatContextItem[],
): PageContext | undefined {
  return buildPageContext({
    route,
    pinned: items,
    sources: [],
    filter: null,
    selection: null,
    removed: new Set(),
  });
}

/**
 * Starts a conversation with Asset Steward and sends its first message,
 * through the plugin's chat controller, which holds the request whatever
 * view is open (plugin 1.0: messages go through its stream, not a request of
 * their own). Resolves with the conversation's id once it is created;
 * rejects when it was not.
 */
export function useStartConversation(): (input: {
  readonly content: string;
  readonly source: ConversationSource;
  readonly context?: PageContext;
  readonly attachments?: readonly MessageAttachment[];
  readonly model?: ModelRef;
}) => Promise<string> {
  const controller = useChatController();
  // The model a new conversation starts on when none is given: the reader's
  // own choice on the panel (the Chat Agent picked, last used or their
  // default), while Asset Steward may answer with it; else Asset Steward's
  // default from the Agents page (2026-12-11; until then the team's default
  // Chat Agent, and a model outside Asset Steward's was refused by the
  // plugin); else, with no catalog to say, the default chat model.
  const panel = useChatPanel();
  const agents = useChatAgents(panel.available);
  const status = useAiStatus().data;
  const chatAgents = agents.data?.filter((agent) => agent.mode === 'online');
  const find = (id: string | null | undefined) =>
    id ? chatAgents?.find((agent) => agent.id === id) : undefined;
  const fallback =
    stewardModel(status?.models ?? [], [
      find(panel.newAgentId)?.chatModel,
      find(panel.lastAgentId)?.chatModel,
      chatAgents?.find((agent) => agent.isMyDefault)?.chatModel,
    ]) ??
    status?.model ??
    undefined;
  const searchFor = useWebSearchFor();
  const { rememberAgent } = panel;
  return useCallback(
    ({ content, source, context, attachments = [], model: given }) =>
      new Promise<string>((resolve, reject) => {
        const submissions = controller.submissions;
        const model = given ?? fallback;
        // The Chat Agent the plugin files it under, by its model: remembered
        // once it is created, as the plugin's panel remembers a new
        // conversation's agent, so the next one anywhere starts with it
        // (2026-12-11).
        const agentId = model
          ? chatAgents?.find(
              (agent) =>
                agent.chatModel?.modelService === model.modelService &&
                agent.chatModel.model === model.model,
            )?.id
          : undefined;
        const confirm = (id: string) => {
          if (agentId) rememberAgent?.(agentId);
          resolve(id);
        };
        // The submission's id, known once it is submitted below.
        const sent: { clientId: string | undefined } = { clientId: undefined };
        const done = (outcome: () => void) => {
          off();
          stop();
          outcome();
        };
        const off = submissions.onUpdated((detail, record, created) => {
          if (created && record.clientId === sent.clientId)
            done(() => confirm(detail.id));
        });
        const stop = submissions.subscribe(() => {
          const record = submissions
            .snapshot()
            .find((item) => item.clientId === sent.clientId);
          if (!record) return;
          if (record.conversationId && record.status === 'confirmed')
            done(() => confirm(record.conversationId as string));
          else if (
            ['creationUnknown', 'notSubmitted', 'rejected'].includes(
              record.status,
            )
          )
            done(() =>
              reject(
                record.error instanceof Error
                  ? record.error
                  : new Error(record.status),
              ),
            );
        });
        const submitted = submissions.submit({
          content,
          context,
          attachments,
          conversationId: null,
          editorKey: `itam:${source}:${createUuid()}`,
          create: {
            agentId: ITAM_AGENT,
            source,
            ...(model
              ? {
                  selectedModel: {
                    modelService: model.modelService,
                    model: model.model,
                  },
                  ...(searchFor(model) ? { config: { webSearch: true } } : {}),
                }
              : {}),
          },
        });
        if (!submitted) {
          done(() => reject(new Error('notSubmitted')));
          return;
        }
        sent.clientId = submissions.snapshot().at(-1)?.clientId;
      }),
    [controller, fallback, searchFor, chatAgents, rememberAgent],
  );
}

export function useItamAi(): ItamAi {
  const status = useAiStatus();
  const panel = useChatPanel();
  const agents = useChatAgents(panel.available);
  const start = useStartConversation();
  const toaster = useToaster();
  const { t } = useTranslation();
  const agent = itamChatAgent(agents.data);
  // Switched off on the Agents page (2026-12-11), no AI shortcut shows.
  const available = Boolean(
    panel.available &&
    status.data?.available &&
    status.data.assistant !== false &&
    agent,
  );

  const ask = useCallback<ItamAi['ask']>(
    (prompt, options = {}) => {
      if (!agent) return;
      const pins = options.pins ?? [];
      if (options.autoSend === false) {
        panel.clearPinned();
        panel.openChat({
          conversationId: null,
          agentId: ITAM_AGENT,
          view: 'chat',
          draft: prompt,
        });
        for (const pin of pins) panel.openChat({ pin });
        panel.focusComposer();
        return;
      }
      const context = contextOf(window.location.pathname, pins);
      panel.clearPinned();
      start({
        content: prompt,
        source: ITAM_SOURCE,
        ...(context ? { context } : {}),
      }).then(
        (conversationId) => panel.openChat({ conversationId, view: 'chat' }),
        () => {
          toaster.show({ type: 'error', title: t('ai.sendFailed') });
          panel.openChat({
            conversationId: null,
            agentId: ITAM_AGENT,
            view: 'chat',
            draft: prompt,
          });
          for (const pin of pins) panel.openChat({ pin });
        },
      );
    },
    [agent, panel, start, t, toaster],
  );

  return useMemo(
    () => ({
      available,
      ask,
      openConversation: (conversationId: string) =>
        panel.openChat({ conversationId, view: 'chat' }),
    }),
    [available, ask, panel],
  );
}

/**
 * A record the page shows, as context for the chat: its chip sits above the
 * composer while the page is open, and `ask` opens a new conversation with
 * it pinned. The server resolves the id under the reader's own grants
 * (`itam-agents/context.ts`), and the assistant reads it with its commands.
 */
export function useAiPageContext(
  item: {
    readonly kind: string;
    readonly id: string;
    readonly label: string;
  } | null,
): {
  readonly available: boolean;
  readonly ask: (
    prompt: string,
    options?: { readonly autoSend?: boolean },
  ) => void;
} {
  const ai = useItamAi();
  const kind = item?.kind;
  const id = item?.id;
  const label = item?.label;
  const pin = useMemo<ChatContextItem | null>(
    () => (kind && id ? { kind, id, label: label ?? id } : null),
    [kind, id, label],
  );
  useChatContextSource(pin);
  return {
    available: ai.available,
    ask: (prompt, options) =>
      ai.ask(prompt, { ...options, pins: pin ? [pin] : [] }),
  };
}

/**
 * Whether a form offers AI 整理 (2026-12-11): a model answers, the reader
 * may use the AI, and 表单整理 fills that form (its switch and the form's
 * group on the Agents page). Asset Steward's switch does not reach it: the
 * forms are a work of their own.
 */
export function useFormAi(task: AiReadingTask): {
  readonly available: boolean;
} {
  const status = useAiStatus();
  const panel = useChatPanel();
  return {
    available: Boolean(
      panel.available &&
      status.data?.available &&
      status.data.forms?.[task] !== false,
    ),
  };
}

/**
 * A form filled from material (AI 整理, a delivery document): one call to
 * the model on the server, answered in the shape the form's handler takes.
 */
export function useAiReading(): (input: {
  readonly task: AiReadingTask;
  readonly material: string;
  readonly context: Readonly<Record<string, unknown>>;
  readonly instruction?: string;
}) => Promise<AiReading> {
  const api = useApi();
  const { i18n } = useTranslation();
  return useCallback(
    async (input) =>
      (
        await api.request<{ data: AiReading }>({
          path: `${AI_PATH}/read`,
          method: 'POST',
          json: { ...input, language: i18n.language || 'en-US' },
        })
      ).data,
    [api, i18n.language],
  );
}
