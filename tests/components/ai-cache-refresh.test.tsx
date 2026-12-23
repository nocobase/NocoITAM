import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

import {
  useDecideReview,
  useSaveAgentSwitch,
  type ApprovalReviewRun,
} from '../../client/lib/itam/agents.js';
import { useSearchQuestion } from '../../client/lib/itam/ask.js';

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@nocobase/app-plugin-agents/client/chat', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@nocobase/app-plugin-agents/client/chat')
  >()),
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
// plugin's lists, which live in its own query client, show it once it is
// asked; the application's client holds no list to refresh.
it('refreshes the Agents plugin’s conversation lists after a search question', async () => {
  const { agentsQueryClient, chatKeys } =
    await import('@nocobase/app-plugin-agents/client/chat');
  const app = new QueryClient();
  const list = chatKeys.list({ archived: false });
  for (const client of [app, agentsQueryClient()])
    client.setQueryData(list, { pages: [], pageParams: [] });
  const { result } = renderHook(() => useSearchQuestion(), {
    wrapper: wrapperFor(app),
  });
  let id = '';
  await act(async () => {
    id = await result.current('Which laptops are out of warranty?');
  });
  expect(id).toBe('conv-1');
  expect(agentsQueryClient().getQueryState(list)?.isInvalidated).toBe(true);
  expect(app.getQueryState(list)?.isInvalidated).toBe(false);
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

// Deciding on a review settles the request it was about: everything that
// lists what waits for the reader is read again, wherever it stands.
it('refreshes the workbench, the approvals and the order after a review is decided', async () => {
  const client = new QueryClient();
  const stale = [
    ['itam', 'workbench'],
    ['itam', 'workbench', 'queue'],
    ['itam', 'approvals', 'purchaseOrders', 'po1'],
    ['itam', 'itam/purchase-orders', 'po1'],
  ];
  for (const key of stale) client.setQueryData(key, {});
  const { result } = renderHook(() => useDecideReview(), {
    wrapper: wrapperFor(client),
  });
  await act(async () => {
    await result.current.mutateAsync({
      run: { id: 'run1', subjectType: 'purchaseOrders' } as ApprovalReviewRun,
      decision: 'approved',
      comment: '',
    });
  });
  for (const key of stale)
    expect(client.getQueryState(key)?.isInvalidated, key.join('/')).toBe(true);
});
