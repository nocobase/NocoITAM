import type { ModelRef } from '@nocobase/app-plugin-agents/shared/models';
import { useSyncExternalStore } from 'react';

/**
 * The model picked in the chat panel for a new conversation (2026-12-11),
 * held here rather than in the panel's own state so ITAM's other ways of
 * asking (the global search's 问 AI, a page's ask box, AI shortcuts) answer
 * with the same model as the panel would. It lasts as the panel's choice
 * did: until the page reloads, after which both fall back to the Chat
 * Agent's model.
 */
let chosen: ModelRef | null = null;
const listeners = new Set<() => void>();

export function chooseChatModel(model: ModelRef | null): void {
  chosen = model;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useChosenChatModel(): ModelRef | null {
  return useSyncExternalStore(
    subscribe,
    () => chosen,
    () => chosen,
  );
}
