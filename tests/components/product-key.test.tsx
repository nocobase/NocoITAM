import { ApiClientError } from '@nocobase/app-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import { FieldActions } from '../../client/components/itam/field-actions.js';
import { ProductKeyValue } from '../../client/pages/itam/entitlements/product-key.js';

const state = vi.hoisted(() => ({
  requests: [] as { path: string; json?: unknown }[],
  /** Holds an entitlement's answer until the test lets it go. */
  gates: {} as Record<string, Promise<void> | undefined>,
}));
vi.mock('@nocobase/app-client', async (original) => ({
  ...(await original<object>()),
  copyText: async () => true,
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../client/lib/itam/permissions.js', () => ({
  useCollectionPermissions: () => ({ viewKey: true }),
}));
vi.mock('../../client/lib/itam/api.js', async (original) => ({
  ...(await original<object>()),
  useApi: () => ({
    request: async (request: { path: string; json?: unknown }) => {
      state.requests.push(request);
      const id = /entitlements\/([^/]+)\//.exec(request.path)?.[1] ?? '';
      if (id === 'unavailable')
        throw new ApiClientError('Unavailable', {
          status: 422,
          payload: { rule: 'entitlements.productKeyUnavailable' },
        });
      if (id === 'offline') throw new Error('Offline');
      await state.gates[id];
      const { seatId } = (request.json ?? {}) as { seatId?: string };
      return {
        data: {
          productKey:
            id === 'e1' && !seatId ? 'ABCD-1234' : `KEY-${seatId ?? id}`,
        },
      };
    },
  }),
}));

const wrap = (children: ReactNode) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
);

beforeEach(() => {
  state.requests = [];
  state.gates = {};
});

it("puts a key's controls among the field's hover icons, at its end", async () => {
  const { container } = render(
    wrap(
      <FieldActions onEdit={() => undefined} copy={false}>
        <ProductKeyValue entitlementId='e1' hasKey />
      </FieldActions>,
    ),
  );
  const reveal = await screen.findByRole('button', {
    name: 'entitlements.revealKey',
  });
  // Beside 编辑 in the floating icons, not inline after the mask.
  const icons = container.querySelector('.absolute');
  expect(icons?.contains(reveal)).toBe(true);
  expect(
    icons?.contains(screen.getByRole('button', { name: 'actions.copy' })),
  ).toBe(true);
  expect(
    icons?.contains(screen.getByRole('button', { name: 'actions.edit' })),
  ).toBe(true);
  fireEvent.click(reveal);
  await waitFor(() => expect(screen.getByText('ABCD-1234')).toBeTruthy());
});

it('keeps the controls beside the key outside a field', () => {
  const { container } = render(
    wrap(<ProductKeyValue entitlementId='e1' hasKey />),
  );
  expect(container.querySelector('.absolute')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'entitlements.revealKey' }),
  ).toBeTruthy();
});

// The detail page keeps the same component from one record to the next.
it("never shows one entitlement's key on another, and asks again to show it", async () => {
  const { rerender } = render(
    wrap(<ProductKeyValue entitlementId='e1' hasKey />),
  );
  const reveal = () =>
    fireEvent.click(
      screen.getByRole('button', { name: 'entitlements.revealKey' }),
    );
  reveal();
  expect(await screen.findByText('ABCD-1234')).toBeVisible();
  rerender(wrap(<ProductKeyValue entitlementId='e2' hasKey />));
  expect(screen.queryByText('ABCD-1234')).toBeNull();
  // Each look is a request of its own, which is what the server audits.
  reveal();
  expect(await screen.findByText('KEY-e2')).toBeVisible();
  rerender(wrap(<ProductKeyValue entitlementId='e1' hasKey />));
  expect(screen.queryByText('KEY-e2')).toBeNull();
  reveal();
  expect(await screen.findByText('ABCD-1234')).toBeVisible();
  expect(state.requests.map((request) => request.path)).toEqual([
    'itam/entitlements/e1/reveal-key',
    'itam/entitlements/e2/reveal-key',
    'itam/entitlements/e1/reveal-key',
  ]);
});

it("drops a seat's key when another seat takes its place", async () => {
  const { rerender } = render(
    wrap(<ProductKeyValue entitlementId='e1' seatId='s1' hasKey />),
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'entitlements.revealKey' }),
  );
  expect(await screen.findByText('KEY-s1')).toBeVisible();
  rerender(wrap(<ProductKeyValue entitlementId='e1' seatId='s2' hasKey />));
  expect(screen.queryByText('KEY-s1')).toBeNull();
});

it("does not show or mark as copied an answer that arrives on another entitlement's page", async () => {
  let release = (): void => undefined;
  state.gates.e1 = new Promise((resolve) => {
    release = resolve;
  });
  const { rerender } = render(
    wrap(<ProductKeyValue entitlementId='e1' hasKey />),
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'entitlements.revealKey' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'actions.copy' }));
  await waitFor(() => expect(state.requests).toHaveLength(2));
  rerender(wrap(<ProductKeyValue entitlementId='e2' hasKey />));
  // The other one's own controls are free meanwhile.
  expect(
    screen.getByRole('button', { name: 'entitlements.revealKey' }),
  ).toBeEnabled();
  await act(async () => {
    release();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(screen.queryByText('ABCD-1234')).toBeNull();
  expect(screen.getByRole('button', { name: 'actions.copy' })).toBeEnabled();
  expect(
    screen.queryByRole('button', { name: 'entitlements.keyCopied' }),
  ).toBeNull();
});

it.each(['entitlements.revealKey', 'actions.copy'])(
  'distinguishes a master key problem from other failures for %s',
  async (name) => {
    const { rerender } = render(
      wrap(<ProductKeyValue entitlementId='unavailable' hasKey />),
    );
    fireEvent.click(screen.getByRole('button', { name }));
    expect(
      await screen.findByText('entitlements.checkMasterKey'),
    ).toBeVisible();
    rerender(wrap(<ProductKeyValue entitlementId='offline' hasKey />));
    fireEvent.click(screen.getByRole('button', { name }));
    expect(await screen.findByText('entitlements.revealFailed')).toBeVisible();
  },
);
