import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { useAgentReadiness } from '../../client/lib/itam/ask.js';

// The catalog as Agents plugin 2.0 answers it: each Chat Agent under an id
// of its own with `mode: 'online'`, beside any Coding Agent.
const chatAgent = (id: string, extra: object = {}) => ({
  id,
  mode: 'online',
  isMyDefault: false,
  isSystemDefault: false,
  ...extra,
});
const state = vi.hoisted(() => ({
  demo: false,
  available: true,
  agents: [] as object[],
}));
vi.mock('@nocobase/app-plugin-agents/client/chat', () => ({
  chatKeys: {},
  useChatPanel: () => ({ available: true }),
  useChatAgents: () => ({ isLoading: false, data: state.agents }),
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../client/lib/itam/ai.js', () => ({
  AI_PATH: '/ai',
  useAiStatus: () => ({
    isLoading: false,
    data: { available: state.available },
  }),
}));
vi.mock('@nocobase/app-plugin-demo-mode/client', () => ({
  useDemoMode: () => state.demo,
}));

beforeEach(() => {
  state.demo = false;
  state.available = true;
  state.agents = [
    { id: 'codex', mode: 'runner' },
    chatAgent('chat-1'),
    chatAgent('chat-2', { isSystemDefault: true }),
  ];
});

it('is ready with a model, outside Demo Mode, through the team default Chat Agent', () => {
  expect(renderHook(() => useAgentReadiness()).result.current).toMatchObject({
    state: 'ready',
    agent: { id: 'chat-2' },
  });
});

it("takes the reader's own default Chat Agent first", () => {
  state.agents = [...state.agents, chatAgent('chat-3', { isMyDefault: true })];
  expect(
    renderHook(() => useAgentReadiness()).result.current.agent,
  ).toMatchObject({ id: 'chat-3' });
});

// Before 2026-12-11 the hook looked for an agent whose id was `online`,
// which the plugin's catalog no longer lists, and every AI entry point hid.
it('is unavailable with only a Coding Agent, and says why', () => {
  state.agents = [{ id: 'codex', mode: 'runner' }];
  expect(renderHook(() => useAgentReadiness()).result.current).toMatchObject({
    state: 'unavailable',
    agent: null,
    reason: 'ai.unavailable',
  });
});

// Demo Mode refuses a new conversation's writes (2026-10-25): the boxes say
// so rather than take a question they cannot send.
it('cannot take a question in Demo Mode, and says why', () => {
  state.demo = true;
  expect(renderHook(() => useAgentReadiness()).result.current).toMatchObject({
    state: 'unavailable',
    reason: 'ai.demoReadOnly',
  });
});
