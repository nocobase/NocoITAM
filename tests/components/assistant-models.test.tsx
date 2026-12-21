import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import { useAssistantModels } from '../../client/lib/itam/assistant-models.js';

interface Call {
  readonly path: string;
  readonly method?: string;
  readonly json?: unknown;
}
const agent = (model: string, status: string) => ({
  id: `chat-${model}`,
  name: `Ollama · ${model}`,
  status,
  revision: 3,
  chat: { modelService: 'ollama', model },
});
// The plugin's routes, answering from `state`.
const state = vi.hoisted(() => ({
  agents: [] as ReturnType<typeof agent>[],
  defaultAgentId: null as string | null,
  writes: [] as unknown[],
  request: undefined as unknown,
}));
vi.mock('@nocobase/app-plugin-agents/client/chat', () => ({
  agentsQueryClient: () => ({ invalidateQueries: () => Promise.resolve() }),
  useSetting: () => true,
}));
vi.mock('../../client/lib/itam/api.js', () => ({
  useApi: () => ({ request: state.request }),
}));

const request = ({ path, method = 'GET', json }: Call): Promise<unknown> => {
  const answer = (data: unknown) => Promise.resolve({ data });
  if (method !== 'GET') state.writes.push([method, path, json]);
  if (path === 'settings/agents') return answer(state.agents);
  if (path === 'settings/agents/chatSettings')
    return answer({ defaultAgentId: state.defaultAgentId });
  if (path === 'settings/agents/models')
    return answer([
      {
        name: 'ollama',
        title: 'Ollama',
        models: ['flash', 'pro', 'max'].map((value) => ({
          kind: 'chat',
          value,
          label: value,
        })),
      },
    ]);
  if (path === 'agents/chatAgents') {
    const made = agent('max', 'enabled');
    state.agents = [...state.agents, made];
    return answer([made]);
  }
  if (path === 'agents/chatSettings') {
    state.defaultAgentId = (
      json as { defaultAgentId: string | null }
    ).defaultAgentId;
    return answer({});
  }
  const { enabled } = json as { enabled: boolean };
  state.agents = state.agents.map((item) =>
    `agents/${item.id}` === path
      ? { ...item, status: enabled ? 'enabled' : 'disabled' }
      : item,
  );
  return answer({});
};

const render = async () => {
  const client = new QueryClient();
  const view = renderHook(() => useAssistantModels(true), {
    wrapper: ({ children }: { children: ReactNode }): ReactElement => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() => expect(view.result.current.data).toBeDefined());
  return view.result;
};

beforeEach(() => {
  state.agents = [agent('flash', 'enabled'), agent('pro', 'disabled')];
  state.defaultAgentId = 'chat-flash';
  state.writes = [];
  state.request = request;
});

it('offers every model of the enabled services, the enabled Chat Agents picked', async () => {
  const result = await render();
  expect(result.current.data).toMatchObject({
    choices: [
      { key: 'ollama/flash' },
      { key: 'ollama/pro' },
      { key: 'ollama/max' },
    ],
    picked: ['ollama/flash'],
    start: 'ollama/flash',
  });
});

it('adds or enables those picked, then sets the default, then disables those let go', async () => {
  const result = await render();
  await act(() =>
    result.current.save(['ollama/pro', 'ollama/max'], 'ollama/max'),
  );
  expect(state.writes).toEqual([
    ['PATCH', 'agents/chat-pro', { expectedRevision: 3, enabled: true }],
    [
      'POST',
      'agents/chatAgents',
      {
        modelService: 'ollama',
        agents: [expect.objectContaining({ model: 'max', enabled: true })],
      },
    ],
    ['PATCH', 'agents/chatSettings', { defaultAgentId: 'chat-max' }],
    ['PATCH', 'agents/chat-flash', { expectedRevision: 3, enabled: false }],
  ]);
  await waitFor(() =>
    expect(result.current.data).toMatchObject({
      picked: ['ollama/pro', 'ollama/max'],
      start: 'ollama/max',
    }),
  );
});
