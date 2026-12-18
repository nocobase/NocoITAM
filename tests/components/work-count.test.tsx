import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';

import { useWorkCards, useWorkCount } from '../../client/lib/itam/my-work.js';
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
            query.records === 'false'
              ? []
              : [{ id: 'r1', title: 'R-1', date: null, url: '/repairs/r1' }],
        },
      ];
      return { data: items };
    },
  }),
}));

function Sidebar() {
  return <output aria-label='to-do count'>{useWorkCount('mine')}</output>;
}

function Board() {
  const cards = useWorkCards('mine');
  return <p>{cards.map((card) => card.records.length).join(',')} rows</p>;
}

function Shell({ board }: { readonly board: boolean }) {
  return (
    <>
      <Sidebar />
      {board ? <Board /> : null}
    </>
  );
}

const refresh = (client: QueryClient) =>
  act(() => client.invalidateQueries({ queryKey: ['itam', WORKBENCH_PATH] }));

/**
 * The sidebar's number and a board of the same scope's cards (2026-12-18):
 * with the board on screen the number comes from its cards, so a refresh
 * asks the server once rather than once for the cards and again for the
 * counts.
 */
it('counts from the board on screen, so a refresh is one request', async () => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <Shell board />
    </QueryClientProvider>,
  );
  await screen.findByText('1 rows');
  expect(screen.getByRole('status', { name: 'to-do count' })).toHaveTextContent(
    '3',
  );

  state.requests = [];
  await refresh(client);
  await waitFor(() => expect(state.requests).toHaveLength(1));
  // Nothing more arrives once the refresh has settled.
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(state.requests).toEqual(['scope=mine']);
});

it('asks for the counts alone when no board shows the cards', async () => {
  state.requests = [];
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <Shell board={false} />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole('status', { name: 'to-do count' }),
    ).toHaveTextContent('3'),
  );
  expect(state.requests).toEqual(['scope=mine&records=false']);

  state.requests = [];
  await refresh(client);
  await waitFor(() => expect(state.requests).toHaveLength(1));
  expect(state.requests).toEqual(['scope=mine&records=false']);
});
