import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, type ReactElement } from 'react';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router';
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
vi.mock('../../client/lib/itam/use-list-table.js', async () => ({
  useLastPage: () => undefined,
  useListTable: (await import('../support/list-table.js')).useListTableStub,
}));
vi.mock('../../client/components/itam/list-table.js', () => ({
  ListTable: () => null,
}));
vi.mock('../../client/components/itam/device-create-dialog.js', () => ({
  DeviceCreateDialog: ({
    open,
    onOpenChange,
    onCreated,
  }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onCreated: (record: { id: string }) => void;
  }) =>
    open ? (
      <div role='dialog'>
        <button type='button' onClick={() => onOpenChange(false)}>
          close
        </button>
        <button type='button' onClick={() => onCreated({ id: 'dev7' })}>
          save
        </button>
      </div>
    ) : null,
}));

const router = { go: (_to: string | number): void => undefined };
function Navigator(): ReactElement {
  const navigate = useNavigate();
  useEffect(() => {
    router.go = (to) =>
      void (typeof to === 'number' ? navigate(to) : navigate(to));
  }, [navigate]);
  const location = useLocation();
  return (
    <output aria-label='address'>{location.pathname + location.search}</output>
  );
}

function land(search = '') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/devices${search}`]}>
        <Navigator />
        <Routes>
          <Route path='/devices' element={<DevicesListPage />} />
          <Route path='/devices/:id' element={null} />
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
  land('?status=inStock&layout=board&new=1&init.serialNo=S1');
  expect(
    Object.fromEntries(
      Object.entries(state.exportQuery).filter(
        ([, value]) => value !== undefined,
      ),
    ),
  ).toEqual({
    q: '',
    sort: 'deviceNo',
    order: 'asc',
    'filter[status]': 'inStock',
  });
});

it('goes back from a device created by quick create to the list, its filter kept, without the form', async () => {
  land();
  act(() => router.go('/devices?status=inStock&new=1&init.serialNo=S1'));
  await userEvent.click(await screen.findByRole('button', { name: 'save' }));
  const address = () => screen.getByRole('status', { name: 'address' });
  expect(address()).toHaveTextContent(/^\/devices\/dev7$/);
  act(() => router.go(-1));
  expect(address()).toHaveTextContent(/^\/devices\?status=inStock$/);
  expect(screen.queryByRole('dialog')).toBeNull();
});
