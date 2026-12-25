import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';

import DeviceDetailPage from '../../client/pages/itam/devices/device-detail.js';

// Leased and borrowed need a lender and a return date (2026-12-25), so the
// device page asks for the three together instead of saving the choice alone.

const state = vi.hoisted(() => ({
  writes: [] as unknown[],
  api: { request: undefined as unknown },
}));
state.api.request = (call: {
  path: string;
  method?: string;
  json?: unknown;
  query?: Record<string, unknown>;
}) => {
  if (call.method && call.method !== 'GET') {
    state.writes.push(call.json);
    return Promise.resolve({ data: { id: 'r1' } });
  }
  if (call.path === 'itam/settings/permissions')
    return Promise.resolve({
      data: Object.fromEntries(
        String(call.query?.actions)
          .split(',')
          .map((action) => [action, true]),
      ),
    });
  if (call.path === 'itam/settings')
    return Promise.resolve({
      data: { general: { currency: 'USD' }, thresholds: {}, ai: {} },
    });
  if (call.path === 'itam/devices/r1')
    return Promise.resolve({
      data: {
        id: 'r1',
        name: 'Laptop',
        deviceNo: 'DE-1',
        status: 'inStock',
        ownership: 'owned',
      },
    });
  return Promise.resolve({ data: [], total: 0 });
};

vi.mock('@nocobase/app-client', async (original) => ({
  ...(await original<object>()),
  useService: () => state.api,
  useToaster: () => ({ show: vi.fn() }),
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en-US' },
  }),
}));
vi.mock('@nocobase/app-plugin-authorization/client', () => ({
  useCan: () => ({ can: true, isPending: false }),
}));
vi.mock('@nocobase/app-plugin-authentication/client', () => ({
  useAuthentication: () => ({ session: { user: { id: 'u1' } } }),
}));
vi.mock('../../client/lib/itam/ai-chat.js', () => ({
  useItamAi: () => ({ available: false, ask: vi.fn() }),
  useAiPageContext: () => ({ available: false }),
  useFormAi: () => ({ available: false }),
  useAiReading: () => vi.fn(),
}));
vi.stubGlobal('matchMedia', () => ({
  matches: false,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
}));

it('asks for the lender and the return date before a device is leased', async () => {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={['/r1']}>
        <Routes>
          <Route path='/:id' element={<DeviceDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const pick = async (from: string, to: string) => {
    const row = (await screen.findByText(from)).closest('[role=button]')!;
    fireEvent.doubleClick(row);
    const option = await screen.findByRole('option', { name: to });
    fireEvent.mouseMove(option);
    fireEvent.click(option);
  };
  await pick('enums.ownership.owned', 'enums.ownership.leased');
  const dialog = await screen.findByRole('dialog', {
    name: 'fields.ownership',
  });
  expect(dialog).toHaveTextContent('enums.ownership.leased');
  expect(dialog).toHaveTextContent('fields.lender');
  expect(dialog).toHaveTextContent('fields.returnDueDate');
  expect(state.writes).toEqual([]);

  // Left unsaved, the device stays as it was.
  fireEvent.click(screen.getByRole('button', { name: 'actions.cancel' }));
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'fields.ownership' }),
    ).toBeNull(),
  );

  // What asks for nothing more is saved at once.
  await pick('enums.ownership.owned', 'enums.ownership.byod');
  await waitFor(() => expect(state.writes).toEqual([{ ownership: 'byod' }]));
});
