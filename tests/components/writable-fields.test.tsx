import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import {
  useCanWriteFields,
  useCollectionPermissions,
} from '../../client/lib/itam/permissions.js';

const state = vi.hoisted(() => ({
  request: vi.fn(),
}));
vi.mock('../../client/lib/itam/api.js', () => {
  const api = { request: state.request };
  return { useApi: () => api };
});

const ask = () => {
  const client = new QueryClient();
  return renderHook(
    () => ({
      held: useCollectionPermissions('entitlements', ['update', 'delete']),
      canWrite: useCanWriteFields('entitlements'),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
};
beforeEach(() => state.request.mockReset());

it('answers for fields in the request the page makes for its actions', async () => {
  state.request.mockResolvedValue({
    data: { update: true, delete: false },
    meta: { updateFields: ['name', 'unitPrice'] },
  });
  const { result } = ask();
  // Nothing is offered before the server has answered.
  expect(result.current.canWrite(['name'])).toBe(false);
  await waitFor(() => expect(result.current.canWrite(['name'])).toBe(true));
  expect(result.current.held).toEqual({ update: true, delete: false });
  expect(result.current.canWrite(['unitPrice'])).toBe(true);
  expect(result.current.canWrite(['unitPrice', 'currency'])).toBe(false);
  expect(state.request).toHaveBeenCalledTimes(1);
});

it.each([
  [
    'every field',
    { data: { update: true }, meta: { updateFields: '*' } },
    true,
  ],
  ['no update at all', { data: { update: false } }, false],
])('reads %s', async (_what, answer, expected) => {
  state.request.mockResolvedValue(answer);
  const { result } = ask();
  await waitFor(() => expect(result.current.held).toHaveProperty('delete'));
  expect(result.current.canWrite(['unitPrice', 'currency'])).toBe(expected);
});
