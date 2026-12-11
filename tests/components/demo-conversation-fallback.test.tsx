import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { useDemoConversationFallback } from '../../client/lib/itam/conversations.js';

const state = vi.hoisted(() => ({
  demo: false,
  open: false,
  conversationId: null as string | null,
  openChat: vi.fn(),
}));
vi.mock('@nocobase/app-plugin-agents/client/chat', () => ({
  useChatPanel: () => ({
    open: state.open,
    conversationId: state.conversationId,
    closeChat: vi.fn(),
    openChat: state.openChat,
  }),
  useConversationList: () => ({
    isSuccess: true,
    data: { pages: [{ items: [{ id: 'leaver' }, { id: 'loans' }] }] },
  }),
}));
vi.mock('@nocobase/app-plugin-demo-mode/client', () => ({
  useDemoMode: () => state.demo,
}));

beforeEach(() => {
  state.demo = false;
  state.open = false;
  state.conversationId = null;
  state.openChat.mockClear();
});

it('moves the open panel off a conversation gone with the demo’s reset', () => {
  state.demo = true;
  state.open = true;
  state.conversationId = 'gone';
  renderHook(() => useDemoConversationFallback());
  expect(state.openChat).toHaveBeenCalledWith({
    conversationId: 'leaver',
    view: 'chat',
  });
  state.openChat.mockClear();
  state.demo = false;
  renderHook(() => useDemoConversationFallback());
  expect(state.openChat).not.toHaveBeenCalled();
});
