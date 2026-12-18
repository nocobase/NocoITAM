import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

import { masterDataPath } from '../../client/lib/itam/api.js';
import { ITAM_STALE_TIME } from '../../client/lib/itam/query-defaults.js';
import {
  TREE_QUERY,
  useReferenceNames,
} from '../../client/lib/itam/references.js';

const state = vi.hoisted(() => ({
  requests: [] as { path: string; query: Record<string, unknown> }[],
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
      return { data: [{ id: 'loc-1', name: 'Shanghai office' }] };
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
