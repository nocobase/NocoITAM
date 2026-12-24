import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { useDemoConversationFallback } from '../../client/lib/itam/conversations.js';

const state = vi.hoisted(() => ({
  demo: false,
  open: false,
  conversationId: null as string | null,
  available: true,
  fetching: false,
  openChat: vi.fn(),
  listed: vi.fn((_query: unknown, _enabled?: boolean) => undefined),
}));
vi.mock('@nocobase/app-plugin-agents/client/chat', () => ({
  useChatPanel: () => ({
    available: state.available,
    open: state.open,
    conversationId: state.conversationId,
    closeChat: vi.fn(),
    openChat: state.openChat,
  }),
  useConversationList: (query: unknown, enabled?: boolean) => {
    state.listed(query, enabled);
    return {
      isSuccess: true,
      isFetching: state.fetching,
      data: { pages: [{ items: [{ id: 'leaver' }, { id: 'loans' }] }] },
    };
  },
}));
vi.mock('@nocobase/app-plugin-demo-mode/client', () => ({
  useDemoMode: () => state.demo,
}));

beforeEach(() => {
  state.demo = false;
  state.open = false;
  state.conversationId = null;
  state.available = true;
  state.fetching = false;
  state.openChat.mockClear();
  state.listed.mockClear();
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

it('asks for the conversations only where the panel is open on one in the demo', () => {
  const enabled = () => {
    state.listed.mockClear();
    renderHook(() => useDemoConversationFallback());
    return state.listed.mock.calls.at(-1)?.[1];
  };
  expect(enabled()).toBe(false);
  state.demo = true;
  expect(enabled()).toBe(false);
  state.open = true;
  // A new conversation is not one the account could have lost.
  expect(enabled()).toBe(false);
  state.conversationId = 'loans';
  expect(enabled()).toBe(true);
  // A reader without the assistant is refused the list.
  state.available = false;
  expect(enabled()).toBe(false);
});

it('waits for the list being read before calling a conversation gone', () => {
  state.demo = true;
  state.open = true;
  state.conversationId = 'just-created';
  state.fetching = true;
  renderHook(() => useDemoConversationFallback());
  expect(state.openChat).not.toHaveBeenCalled();
});
