import agents from '@nocobase/app-plugin-agents/client';
import type { AIToolRendererMap } from '@nocobase/app-plugin-agents/client/chat';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect } from 'react';

import { ToolLineSlot } from '@/components/itam/ai/tool-line-slot';

/**
 * Asset Steward's tools as they show in a conversation. The names are the
 * server's (`ITAM_TOOLS`, `itam-agents/assistant.ts`).
 *
 * Since 2026-12-11 they are steps of the plugin's process: consecutive calls
 * share one group that shows each call while the reply runs and folds into
 * one line ("使用 3 个工具") once it is done, opening to the calls. Each is
 * named by its `ai.tools.*` text (`useItamToolSteps`). From 2026-10-20 until
 * then each call was a `ToolLine` of its own, and a tool with a card of its
 * own never folds, so the lines stayed above every answer.
 *
 * A proposed plan's card is not drawn here but among the messages, from the
 * conversation's plans (`chat-extensions.tsx`).
 */
const STEP_TOOLS = [
  'itam_context',
  'itam_search',
  'itam_record_get',
  'itam_stats',
  'itam_availability',
  'itam_model_match',
  'itam_onboarding_plan',
  'itam_device_sync_review',
  'itam_plan_ops',
  'itam_plan_create',
  'itam_read_skill',
] as const;

/**
 * The plugin's own web search (2026-12-10) stays a line with its queries:
 * the plugin keeps a web search out of the process groups whatever draws it.
 */
export const ITAM_TOOL_RENDERERS: AIToolRendererMap = {
  webSearch: ToolLineSlot,
};

/** What a call looked for, where its input says it in words. */
const DETAIL: Partial<Record<(typeof STEP_TOOLS)[number], string>> = {
  itam_search: 'q',
  itam_model_match: 'text',
};

function detailOf(field: string) {
  return (input: unknown): string | null => {
    const value = (input as Record<string, unknown> | null)?.[field];
    return typeof value === 'string' && value.trim() ? value : null;
  };
}

/**
 * Names Asset Steward's tools among the process steps in the reader's
 * language, with what a search looked for. A call with no such detail would
 * show its tool name beside the label; `client/styles.css` hides that. The
 * plugin's registry takes a plain label, so the labels are registered again
 * when the language changes.
 */
export function useItamToolSteps(): void {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  useEffect(() => {
    const removers = STEP_TOOLS.map((name) => {
      const field = DETAIL[name];
      return agents.toolRenderers.add({
        name,
        label: t(`ai.tools.${name}`),
        ...(field ? { summary: detailOf(field) } : {}),
      });
    });
    return () => {
      for (const remove of removers) remove();
    };
  }, [t, language]);
}
