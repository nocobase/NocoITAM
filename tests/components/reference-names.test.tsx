import { render, renderHook, screen, waitFor } from '@testing-library/react';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

import { masterDataPath, useApi } from '../../client/lib/itam/api.js';
import { ITAM_STALE_TIME } from '../../client/lib/itam/query-defaults.js';
import {
  TREE_QUERY,
  useReferenceNames,
} from '../../client/lib/itam/references.js';

const state = vi.hoisted(() => ({
  requests: [] as { path: string; query: Record<string, unknown> }[],
  /** Holds the answer back until it settles, when set. */
  wait: undefined as Promise<unknown> | undefined,
}));
vi.mock('../../client/lib/itam/api.js', async () => ({
  ...(await vi.importActual<Record<string, unknown>>(
    '../../client/lib/itam/api.js',
  )),
  useApi: () => ({
    request: async (request: {
      path: string;
      query: Record<string, unknown>;
    }) => {
      state.requests.push(request);
      await state.wait;
      return {
        data: [
          { id: 'loc-1', name: 'Shanghai office' },
          { id: 'loc-2', name: 'Shenzhen office' },
        ],
      };
    },
  }),
}));

const wrapper =
  (client: QueryClient) =>
  ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
const requests = [{ collection: 'locations', ids: ['loc-1'] }];

/**
 * A tree's names (2026-12-18): from the whole tree when the page already
 * has it, and otherwise by id — a location's name on a purchase order is
 * not worth reading the first 500 locations.
 */
it('names a tree node by id when the page has no tree', async () => {
  state.requests = [];
  const { result } = renderHook(() => useReferenceNames(requests), {
    wrapper: wrapper(new QueryClient()),
  });
  await waitFor(() =>
    expect(result.current.locations?.get('loc-1')).toBe('Shanghai office'),
  );
  expect(state.requests).toHaveLength(1);
  expect(state.requests[0]?.query).toMatchObject({ ids: 'loc-1' });
});

it('names a tree node from the tree the page holds, without asking', async () => {
  state.requests = [];
  const client = new QueryClient();
  // As the application sets it (`useItamQueryDefaults`).
  client.setQueryDefaults(['itam'], { staleTime: ITAM_STALE_TIME });
  client.setQueryData(
    ['itam', masterDataPath('locations'), 'list', TREE_QUERY],
    { data: [{ id: 'loc-1', name: 'Shanghai office' }] },
  );
  const { result } = renderHook(() => useReferenceNames(requests), {
    wrapper: wrapper(client),
  });
  await waitFor(() =>
    expect(result.current.locations?.get('loc-1')).toBe('Shanghai office'),
  );
  expect(state.requests).toEqual([]);
});

it('names nothing of a tree until the ids past its first page have loaded too', async () => {
  state.requests = [];
  const client = new QueryClient();
  client.setQueryDefaults(['itam'], { staleTime: ITAM_STALE_TIME });
  // The tree the page holds has loc-1 but not loc-2, which is past it.
  client.setQueryData(
    ['itam', masterDataPath('locations'), 'list', TREE_QUERY],
    { data: [{ id: 'loc-1', name: 'Shanghai office' }] },
  );
  let answer: (value: unknown) => void = () => undefined;
  const pending = new Promise((resolve) => {
    answer = resolve;
  });
  state.wait = pending;
  const { result } = renderHook(
    () =>
      useReferenceNames([{ collection: 'locations', ids: ['loc-1', 'loc-2'] }]),
    { wrapper: wrapper(client) },
  );
  await waitFor(() => expect(state.requests).toHaveLength(1));
  // loc-2 is on its way, not gone: no map yet rather than one without it.
  expect(result.current.locations).toBeUndefined();
  answer(undefined);
  await waitFor(() =>
    expect([...(result.current.locations?.keys() ?? [])].sort()).toEqual([
      'loc-1',
      'loc-2',
    ]),
  );
  state.wait = undefined;
});

it('asks once when a child reads the tree in the same commit as the names', async () => {
  state.requests = [];
  const client = new QueryClient();
  client.setQueryDefaults(['itam'], { staleTime: ITAM_STALE_TIME });
  // As `TreePath` reads it, beside the names on a detail page.
  function Tree() {
    const api = useApi();
    useQuery({
      queryKey: ['itam', masterDataPath('locations'), 'list', TREE_QUERY],
      queryFn: () =>
        api.request({ path: masterDataPath('locations'), query: {} }),
    });
    return null;
  }
  function Detail() {
    const names = useReferenceNames(requests);
    return (
      <>
        <Tree />
        <span>{names.locations?.get('loc-1') ?? '…'}</span>
      </>
    );
  }
  render(
    <QueryClientProvider client={client}>
      <Detail />
    </QueryClientProvider>,
  );
  await screen.findByText('Shanghai office');
  expect(state.requests).toHaveLength(1);
  expect(state.requests[0]?.query).not.toHaveProperty('ids');
});
