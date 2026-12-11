import { useChatPanel } from '@nocobase/app-plugin-agents/client/chat';
import { useEffect, useRef } from 'react';

import { useCurrentUserId } from './permissions';

/**
 * Application change (ITAM, 2026-12-11): a reload keeps the chat panel open.
 *
 * The plugin keeps its panel state in `sessionStorage` so a reload reopens
 * it, but its layout (`IdentityChat`, Agents 2.0.0-beta.29) clears that state
 * whenever it mounts, a reload included, so that the next person to sign in
 * starts from nothing. ITAM keeps its own copy under the signed-in person's
 * id, in the same tab's `sessionStorage`, and reopens the panel from it once.
 * Drop this when the plugin keeps the state across a reload of the same
 * person.
 */
interface SavedPanel {
  readonly open: boolean;
  readonly mode: 'docked' | 'expanded';
  readonly view: 'chat' | 'history';
  readonly conversationId: string | null;
}

const keyOf = (userId: string) => `itam:chat-panel:${userId}`;

function read(key: string): SavedPanel | null {
  try {
    const value = JSON.parse(
      sessionStorage.getItem(key) ?? 'null',
    ) as Partial<SavedPanel> | null;
    if (!value || value.open !== true) return null;
    return {
      open: true,
      mode: value.mode === 'expanded' ? 'expanded' : 'docked',
      view: value.view === 'history' ? 'history' : 'chat',
      conversationId:
        typeof value.conversationId === 'string' && value.conversationId
          ? value.conversationId
          : null,
    };
  } catch {
    return null;
  }
}

function write(key: string, value: SavedPanel): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be unavailable (a private window, a full quota).
  }
}

export function useKeepPanelAcrossReload(): void {
  const panel = useChatPanel();
  const userId = useCurrentUserId();
  const restoredFor = useRef<string | null>(null);
  const { available, open, mode, view, conversationId, openChat, setMode } =
    panel;

  useEffect(() => {
    if (!available || !userId || restoredFor.current === userId) return;
    restoredFor.current = userId;
    const saved = read(keyOf(userId));
    if (!saved || open) return;
    openChat({
      view: saved.view,
      ...(saved.conversationId ? { conversationId: saved.conversationId } : {}),
    });
    if (saved.mode === 'expanded') setMode('expanded');
  }, [available, userId, open, openChat, setMode]);

  useEffect(() => {
    // Only after the copy has been read, or the closed state at mount would
    // overwrite it.
    if (!userId || restoredFor.current !== userId) return;
    write(keyOf(userId), { open, mode, view, conversationId });
  }, [userId, open, mode, view, conversationId]);
}
