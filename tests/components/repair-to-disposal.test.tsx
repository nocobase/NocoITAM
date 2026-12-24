import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import type { FieldMeta } from '../../client/lib/itam/fields.js';
import { repairDomain } from '../../client/pages/itam/repairs/repair-domain.js';

// 改为报废 closes the repair before its disposal is written (2026-12-24):
// who may not write a disposal is not offered it, on a quote or on a new
// repair, so no repair is closed on the way to a refusal.

const state = vi.hoisted(() => ({
  disposals: true,
  requests: [] as { path: string; method?: string; json?: unknown }[],
}));

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en-US' },
  }),
}));
vi.mock('../../client/lib/itam/permissions.js', () => ({
  useCurrentUserId: () => 'mia',
  useCollectionPermissions: (collection: string) =>
    collection === 'disposals'
      ? { create: state.disposals }
      : { complete: true, delete: false },
}));
vi.mock('../../client/lib/itam/api.js', async (original) => ({
  ...(await original<object>()),
  useItamRecord: () => ({ data: { id: 'd1', bookValue: 100 } }),
  useApi: () => ({
    request: (request: (typeof state.requests)[number]) => {
      state.requests.push(request);
      return Promise.resolve({ data: {} });
    },
  }),
}));
vi.mock('../../client/pages/itam/disposals/create-dialog.js', () => ({
  DisposalCreateDialog: ({ deviceIds }: { deviceIds: string[] }) => (
    <p>disposal of {deviceIds.join()}</p>
  ),
}));
vi.mock('../../client/components/itam/repair-create-dialog.js', () => ({
  RepairCreateDialog: ({
    onReplace,
  }: {
    onReplace?: (input: { deviceId: string; description: string }) => void;
  }) =>
    onReplace ? (
      <button
        type='button'
        onClick={() => onReplace({ deviceId: 'd1', description: 'Dead' })}
      >
        dispose instead
      </button>
    ) : (
      <p>repair form</p>
    ),
}));

const show = (element: ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  );
const quote = () => (
  <>
    {repairDomain.fieldDisplay?.({ key: 'quoteRecommendation' } as FieldMeta, {
      id: 'r1',
      deviceId: 'd1',
      ownerId: 'mia',
      result: 'inProgress',
      quoteAmount: 90,
      quoteRecommendation: 'replace',
    })}
  </>
);
const Create = repairDomain.Create!;

beforeEach(() => {
  state.disposals = true;
  state.requests = [];
});

it('closes the repair, then opens its disposal, for whoever may write one', async () => {
  show(quote());
  fireEvent.click(
    screen.getByRole('button', { name: 'repairs.quote.replace' }),
  );
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(
    [...dialog.querySelectorAll('button')].find(
      (button) => button.textContent === 'repairs.quote.replace',
    )!,
  );
  expect(await screen.findByText('disposal of d1')).toBeInTheDocument();
  await waitFor(() =>
    expect(state.requests.map((request) => request.method)).toEqual([
      'PATCH',
      'POST',
    ]),
  );
});

it('leaves only 继续维修 on a quote without the grant to write a disposal', () => {
  state.disposals = false;
  show(quote());
  expect(
    screen.getByRole('button', { name: 'repairs.quote.keepRepairing' }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'repairs.quote.replace' }),
  ).toBeNull();
});

it.each([true, false])(
  'turns a new repair into a disposal only with the grant (%s)',
  (granted) => {
    state.disposals = granted;
    show(<Create open onOpenChange={vi.fn()} onCreated={vi.fn()} />);
    const instead = screen.queryByRole('button', { name: 'dispose instead' });
    if (!granted) {
      expect(instead).toBeNull();
      expect(screen.getByText('repair form')).toBeInTheDocument();
      return;
    }
    fireEvent.click(instead!);
    expect(screen.getByText('disposal of d1')).toBeInTheDocument();
  },
);
