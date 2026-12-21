import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactElement } from 'react';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import type { DomainConfig } from '../../client/lib/itam/domain.js';
import { DomainListPage } from '../../client/pages/itam/domain-list.js';

// A list's own create form (a purchase order's, a disposal's) opens from
// ⌘K's quick create on the list it is already on, drops `?new=1` when it
// closes and opens empty again: a draft typed or created before stays with
// the form that closed.

const state = vi.hoisted(() => ({ mayCreate: true }));

vi.mock('#hooks/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@nocobase/app-plugin-authorization/client', () => ({
  useCan: () => ({ can: false, isPending: false }),
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../client/lib/itam/api.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useApi: () => ({ request: () => Promise.resolve({ data: [] }) }),
  useItamList: () => ({ data: { data: [], total: 0 }, isFetching: false }),
  useItamSettings: () => ({ data: undefined }),
  useItamMutations: () => ({
    create: {
      mutateAsync: () => Promise.resolve({ id: 'po7' }),
      reset: () => undefined,
    },
    remove: {},
  }),
  useDeleteImpact: () => ({}),
}));
vi.mock('../../client/lib/itam/permissions.js', () => ({
  useCollectionPermissions: (_: string, actions: readonly string[]) =>
    Object.fromEntries(actions.map((action) => [action, state.mayCreate])),
  useCurrentUserId: () => 'u1',
}));
vi.mock('../../client/components/itam/import-export.js', () => ({
  ImportExport: () => null,
}));
vi.mock('../../client/lib/itam/use-list-table.js', async () => ({
  useLastPage: () => undefined,
  useListTable: (await import('../support/list-table.js')).useListTableStub,
}));
vi.mock('../../client/components/itam/list-table.js', () => ({
  ListTable: () => null,
}));
vi.mock('../../client/components/itam/delete-dialog.js', () => ({
  DeleteDialog: () => null,
}));
// The shared form, reduced to its submit: the test is about where it lands.
vi.mock('../../client/components/itam/record-form-dialog.js', () => ({
  RecordFormDialog: ({
    open,
    onSubmit,
  }: {
    open: boolean;
    onSubmit: (values: object, files: readonly unknown[]) => Promise<void>;
  }) =>
    open ? (
      <div role='dialog'>
        <button type='button' onClick={() => void onSubmit({}, [])}>
          save
        </button>
      </div>
    ) : null,
}));

/** A create form holding a draft of its own until it is closed. */
function Create({
  open,
  onOpenChange,
  onCreated,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onCreated: (record: { id: string }) => void;
}): ReactElement | null {
  const [draft, setDraft] = useState('');
  if (!open) return null;
  return (
    <div role='dialog'>
      <input
        aria-label='draft'
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button type='button' onClick={() => onOpenChange(false)}>
        close
      </button>
      <button type='button' onClick={() => onCreated({ id: 'po7' })}>
        save
      </button>
    </div>
  );
}

const DOMAIN: DomainConfig = {
  name: 'purchaseOrders',
  path: 'itam/purchase-orders',
  route: 'purchases',
  i18n: 'procurement',
  nameField: 'orderNo',
  fields: [{ key: 'orderNo', label: 'fields.no', type: 'text', column: true }],
  Create,
};

const router = {
  go: (_to: string | number): void => undefined,
};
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

function land(search = '', domain: DomainConfig = DOMAIN) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/purchases${search}`]}>
        <Navigator />
        <Routes>
          <Route
            path='/purchases'
            element={<DomainListPage domain={domain} />}
          />
          <Route path='/purchases/:id' element={null} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const address = () => screen.getByRole('status', { name: 'address' });

beforeEach(() => {
  state.mayCreate = true;
});

it('opens from ?new=1 on the same list, clears it on close and reopens empty', async () => {
  land();
  expect(screen.queryByRole('dialog')).toBeNull();
  act(() => router.go('/purchases?new=1'));
  fireEvent.change(await screen.findByLabelText('draft'), {
    target: { value: 'Laptops for sales' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(address()).toHaveTextContent(/^\/purchases$/);

  act(() => router.go('/purchases?new=1'));
  expect(await screen.findByLabelText('draft')).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'close' }));
  // The header's button opens a fresh one too.
  fireEvent.click(screen.getByRole('button', { name: 'procurement.new' }));
  expect(await screen.findByLabelText('draft')).toHaveValue('');
});

it('opens nothing from ?new=1 without the create grant', () => {
  state.mayCreate = false;
  land('?new=1');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByRole('button', { name: 'procurement.new' })).toBeNull();
});

it.each([
  ['its own create form', DOMAIN],
  ['the shared create form', { ...DOMAIN, Create: undefined }],
])(
  'goes back from a record created in %s to the list, its filter kept, without the form',
  async (_, domain) => {
    land('', domain);
    act(() => router.go('/purchases?status=draft&new=1&init.vendorId=v1'));
    fireEvent.click(await screen.findByRole('button', { name: 'save' }));
    await waitFor(() =>
      expect(address()).toHaveTextContent(/^\/purchases\/po7$/),
    );

    act(() => router.go(-1));
    expect(address()).toHaveTextContent(/^\/purchases\?status=draft$/);
    expect(screen.queryByRole('dialog')).toBeNull();
  },
);
