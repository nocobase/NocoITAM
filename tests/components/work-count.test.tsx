import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import { useWorkCards } from '../../client/lib/itam/my-work.js';
import { useNavigationCounts } from '../../client/lib/itam/navigation-counts.js';
import { setWorkScope } from '../../client/lib/itam/work-scope.js';
import {
  WORKBENCH_PATH,
  type MyWorkItem,
} from '../../client/lib/itam/workbench.js';

const state = vi.hoisted(() => ({
  requests: [] as string[],
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
vi.mock('@nocobase/app-client', () => ({
  useOverlayBackDismiss: () => ({}),
  realtimeClientToken: Symbol('realtime'),
  useApiClient: () => ({}),
  useService: () => ({}),
}));
vi.mock('@nocobase/app-plugin-notification-in-app/client', () => ({
  fetchUnreadCount: async () => 0,
  subscribeToInboxInvalidations: () => () => undefined,
}));
vi.mock('../../client/lib/itam/agents.js', () => ({
  useInboxCount: () => ({ data: 0 }),
}));
vi.mock('../../client/lib/itam/api.js', async () => ({
  ...(await vi.importActual<Record<string, unknown>>(
    '../../client/lib/itam/api.js',
  )),
  useApi: () => ({
    request: async ({ query }: { query: Record<string, string> }) => {
      state.requests.push(new URLSearchParams(query).toString());
      const items: MyWorkItem[] = [
        {
          key: 'activeRepairs',
          count: 3,
          url: '/repairs',
          // Rows only when asked for them, as the server answers.
          records:
            query.countsOnly === 'true'
              ? []
              : [{ id: 'r1', title: 'R-1', date: null, url: '/repairs/r1' }],
        },
      ];
      return { data: items };
    },
  }),
}));

function Sidebar() {
  return (
    <output aria-label='to-do count'>{useNavigationCounts().workbench}</output>
  );
}

function Board() {
  const cards = useWorkCards('mine');
  return <p>{cards.map((card) => card.records.length).join(',')} rows</p>;
}

const refresh = (client: QueryClient) =>
  act(() => client.invalidateQueries({ queryKey: ['itam', WORKBENCH_PATH] }));

beforeEach(() => {
  state.requests = [];
  setWorkScope('mine');
});

/**
 * The sidebar's number beside the personal board (2026-12-18, the review
 * of PR #193): a live refresh asks the server once, for the board's cards,
 * and the number is counted from them — not once for the cards and again
 * for the counts, each working the to-dos out anew.
 */
it('counts from the personal board on screen, so a refresh is one request', async () => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <Sidebar />
        <Board />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('1 rows');
  expect(screen.getByRole('status', { name: 'to-do count' })).toHaveTextContent(
    '3',
  );
  expect(state.requests).toEqual(['scope=mine']);

  state.requests = [];
  await refresh(client);
  await waitFor(() => expect(state.requests).toHaveLength(1));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(state.requests).toEqual(['scope=mine']);
});

it('asks for the counts alone away from the board', async () => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/devices']}>
        <Sidebar />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole('status', { name: 'to-do count' }),
    ).toHaveTextContent('3'),
  );
  expect(state.requests).toEqual(['scope=mine&countsOnly=true']);

  state.requests = [];
  await refresh(client);
  await waitFor(() => expect(state.requests).toHaveLength(1));
  expect(state.requests).toEqual(['scope=mine&countsOnly=true']);
});
