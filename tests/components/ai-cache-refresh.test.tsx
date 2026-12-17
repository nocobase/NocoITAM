import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

import { useSaveAgentSwitch } from '../../client/lib/itam/agents.js';
import { useSearchQuestion } from '../../client/lib/itam/ask.js';

const state = vi.hoisted(() => ({
  // The Agents plugin keeps its conversation lists in a client of its own.
  agentsInvalidated: [] as unknown[],
}));

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@nocobase/app-plugin-agents/client/chat', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@nocobase/app-plugin-agents/client/chat')
  >()),
  agentsQueryClient: () => ({
    invalidateQueries: (filters: unknown) => {
      state.agentsInvalidated.push(filters);
      return Promise.resolve();
    },
  }),
  useChatApi: () => ({ updateConversation: () => Promise.resolve() }),
}));
vi.mock('../../client/lib/itam/ai-chat.js', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../client/lib/itam/ai-chat.js')
  >()),
  useStartConversation: () => () => Promise.resolve('conv-1'),
}));
vi.mock('../../client/lib/itam/api.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../client/lib/itam/api.js')>()),
  useApi: () => ({ request: () => Promise.resolve({}) }),
}));

const wrapperFor =
  (client: QueryClient) =>
  ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );

// A question from the global search is kept like any conversation: the
// plugin's lists show it once it is asked.
it('refreshes the Agents plugin’s conversation lists after a search question', async () => {
  const { chatKeys } = await import('@nocobase/app-plugin-agents/client/chat');
  const { result } = renderHook(() => useSearchQuestion(), {
    wrapper: wrapperFor(new QueryClient()),
  });
  let id = '';
  await act(async () => {
    id = await result.current('Which laptops are out of warranty?');
  });
  expect(id).toBe('conv-1');
  expect(state.agentsInvalidated).toEqual([{ queryKey: chatKeys.lists }]);
});

// A switch on the Agents page decides what the AI status reports, which the
// pages keep for five minutes: it is fetched again at once.
it('refreshes the AI status after an agent switch is saved', async () => {
  const client = new QueryClient();
  client.setQueryData(['itam', 'itam/ai', 'status'], { available: true });
  const { result } = renderHook(() => useSaveAgentSwitch('formCapture'), {
    wrapper: wrapperFor(client),
  });
  await act(async () => {
    await result.current.mutateAsync({ enabled: false });
  });
  expect(
    client.getQueryState(['itam', 'itam/ai', 'status'])?.isInvalidated,
  ).toBe(true);
});
