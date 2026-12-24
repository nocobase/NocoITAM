import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useState } from 'react';
import { Link, MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import { useStartConversation } from '../../client/lib/itam/ai-chat.js';
import AgentsPage from '../../client/pages/itam/agents/index.js';

const state = vi.hoisted(() => ({
  available: false,
  status: undefined as { available: boolean; assistant?: boolean } | undefined,
  chatAgents: undefined as { id: string; mode: string }[] | undefined,
  models: vi.fn(),
  agents: vi.fn(),
}));
vi.mock('@nocobase/app-plugin-agents/client/chat', async (original) => ({
  ...(await original<object>()),
  useChatPanel: () => ({ available: state.available }),
  useChatController: () => ({}),
  useChatModels: (enabled?: boolean) => {
    state.models(enabled);
    return { data: undefined };
  },
  useChatAgents: (enabled?: boolean) => {
    state.agents(enabled);
    return { data: state.chatAgents };
  },
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../client/lib/itam/ai.js', async (original) => ({
  ...(await original<object>()),
  useAiStatus: () => ({ data: state.status }),
}));
vi.mock('../../client/pages/itam/agents/work-page.js', () => ({
  WorkPage: function Work({ work }: { work: string }) {
    const [error, setError] = useState('');
    return (
      <button type='button' onClick={() => setError('refused')}>
        {work} {error}
      </button>
    );
  },
}));

beforeEach(() => {
  state.models.mockClear();
  state.agents.mockClear();
});

it('asks for no models or agents where there is no chat', () => {
  state.available = false;
  state.status = { available: true };
  renderHook(() => useStartConversation());
  expect(state.models).toHaveBeenLastCalledWith(false);
  expect(state.agents).toHaveBeenLastCalledWith(false);
});

const chatAgent = { id: 'chat-1', mode: 'online' };
const usable = { available: true, assistant: true };
it.each([
  ['the status is still loading', undefined, [chatAgent], false],
  ['no model answers', { available: false }, [chatAgent], false],
  [
    'Asset Steward is off',
    { available: true, assistant: false },
    [chatAgent],
    false,
  ],
  ['the Chat Agents are still loading', usable, undefined, false],
  ['the reader’s role may use no Chat Agent', usable, [], false],
  [
    'only a runner agent is left',
    usable,
    [{ id: 'runner-1', mode: 'runner' }],
    false,
  ],
  ['it can answer', usable, [chatAgent], true],
])(
  'reads the model list only when usable: %s',
  (_name, status, chatAgents, asked) => {
    state.available = true;
    state.status = status;
    state.chatAgents = chatAgents;
    renderHook(() => useStartConversation());
    expect(state.models).toHaveBeenLastCalledWith(asked);
  },
);

it('does not carry one work agent’s error to the next one’s page', () => {
  render(
    <MemoryRouter initialEntries={['/agents/onboarding']}>
      <Link to='/agents/forms'>Next</Link>
      <AgentsPage />
    </MemoryRouter>,
  );
  const page = screen.getByRole('button');
  fireEvent.click(page);
  expect(screen.getByRole('button')).toHaveTextContent('refused');
  fireEvent.click(screen.getByRole('link', { name: 'Next' }));
  expect(screen.getByRole('button')).not.toHaveTextContent('refused');
});
