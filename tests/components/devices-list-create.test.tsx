import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import DevicesListPage from '../../client/pages/itam/devices/devices-list.js';

// 新建设备 is offered only to who may create a device; ⌘K's quick create
// opens the form on this very list; the export sends the list's filter, not
// the page's own state.

const state = vi.hoisted(() => ({
  mayCreate: true,
  exportQuery: {} as Record<string, string | undefined>,
}));

vi.mock('#hooks/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../client/lib/itam/permissions.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCollectionPermissions: (_: string, actions: readonly string[]) =>
    Object.fromEntries(actions.map((action) => [action, state.mayCreate])),
}));
vi.mock('../../client/lib/itam/api.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useApi: () => ({
    request: () => Promise.resolve({ data: [], total: 0, page: 1 }),
  }),
  useItamList: () => ({ data: { data: [], total: 0 }, isFetching: false }),
}));
vi.mock('../../client/lib/itam/references.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useReferenceNames: () => ({}),
}));
vi.mock('../../client/lib/itam/device-sync.js', () => ({
  useDeviceReview: () => ({ data: undefined }),
}));
vi.mock('../../client/components/itam/import-export.js', () => ({
  ImportExport: ({
    exportQuery,
  }: {
    exportQuery: Record<string, string | undefined>;
  }) => {
    state.exportQuery = exportQuery;
    return null;
  },
}));
vi.mock('../../client/components/itam/data-table.js', () => ({
  DataTable: () => null,
}));
vi.mock('../../client/components/itam/device-create-dialog.js', () => ({
  DeviceCreateDialog: ({
    open,
    onOpenChange,
  }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
  }) =>
    open ? (
      <div role='dialog'>
        <button type='button' onClick={() => onOpenChange(false)}>
          close
        </button>
      </div>
    ) : null,
}));

const router = { go: (_to: string): void => undefined };
function Navigator(): null {
  const navigate = useNavigate();
  useEffect(() => {
    router.go = (to) => void navigate(to);
  }, [navigate]);
  return null;
}

function land(search = '') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/devices${search}`]}>
        <Navigator />
        <Routes>
          <Route path='/devices' element={<DevicesListPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  state.mayCreate = true;
  state.exportQuery = {};
});

it('hides 新建设备 and ignores ?new=1 without the create grant', () => {
  state.mayCreate = false;
  land('?new=1');
  expect(screen.queryByRole('button', { name: 'devices.new' })).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('opens the create form whenever ?new=1 arrives, again after closing', async () => {
  land();
  expect(screen.getByRole('button', { name: 'devices.new' })).toBeVisible();
  expect(screen.queryByRole('dialog')).toBeNull();
  // ⌘K's quick create, already on the device list.
  act(() => router.go('/devices?new=1'));
  expect(await screen.findByRole('dialog')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  act(() => router.go('/devices?new=1'));
  expect(await screen.findByRole('dialog')).toBeVisible();
});

it('exports the list filter, never the layout, the create form or a prefill', () => {
  land('?status=inStock&layout=board&new=1&init.serialNo=S1&sort=name');
  expect(
    Object.fromEntries(
      Object.entries(state.exportQuery).filter(
        ([, value]) => value !== undefined,
      ),
    ),
  ).toEqual({
    q: '',
    sort: 'name',
    'filter[status]': 'inStock',
  });
});
