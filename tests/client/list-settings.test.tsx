// Personal table settings on a main list, through the real table-views plugin: what the page asks the server for, and
// what it shows. The API is answered here; `tests/server/itam-table-views.test.ts` covers the server's side.
import { apiClientToken } from '@nocobase/app-client';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  authorizationClientToken,
} from '@nocobase/app-plugin-authorization/client';
import tableViews from '@nocobase/app-plugin-table-views/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { resolveLocalesContribution } from '@nocobase/i18n';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import packageMetadata from '../../package.json' with { type: 'json' };
import enUS from '../../client/locales/en-US.js';
import ManufacturersPage from '../../client/pages/itam/master/manufacturers.js';

const getSession = vi.fn(async () => ({
  data: { user: { id: crypto.randomUUID(), name: 'Reader' }, session: {} },
}));
let settings: Record<string, unknown>;
const calls: ApiCall[] = [];
const api = vi.fn((call: ApiCall) => {
  calls.push(call);
  const { path } = call;
  if (path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'tableViewSettings')
    return call.method === 'GET'
      ? { data: settings }
      : {
          data: {
            id: 'v1',
            tableKey: 'itam.manufacturers',
            scope: 'personal',
            ownerId: 'u1',
            updatedAt: '2026-12-21T00:00:00.000Z',
            config: (call.json as { config: unknown }).config,
          },
        };
  if (path === 'itam/master/manufacturers')
    return {
      data: [
        {
          id: 'm1',
          name: 'Acme',
          website: 'https://acme.test',
          updatedAt: '2026-01-02T00:00:00.000Z',
        },
      ],
      total: 45,
      page: 1,
      pageSize: 20,
    };
  return new Response(null, { status: 404 });
});

function Address(): ReactElement {
  const { pathname, search } = useLocation();
  return <output aria-label='address'>{pathname + search}</output>;
}

/** The plugin's own English copy, which the application loads with it. */
async function pluginCopy() {
  const plugin = tableViews();
  const contribution = await resolveLocalesContribution(plugin.locales);
  const load = contribution!['en-US'] as () => Promise<{ default: object }>;
  return { [plugin.packageName]: (await load()).default };
}

const land = async (route = '/manufacturers') =>
  renderWithApp(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AuthenticationProvider>
        <Routes>
          <Route path='/manufacturers' element={<ManufacturersPage />} />
          <Route path='*' element={null} />
        </Routes>
        <Address />
      </AuthenticationProvider>
    </QueryClientProvider>,
    {
      route,
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: enUS, ...(await pluginCopy()) },
      fetch: answerApi(api),
      services: (app) => {
        app.container.instance(authenticationClientToken, { getSession });
        app.container.singleton(
          authorizationClientToken,
          (resolver) =>
            new AuthorizationClient(resolver.resolve(apiClientToken)),
        );
      },
    },
  );

/** The query of the last request for the list itself. */
const asked = () =>
  calls.findLast(({ path }) => path === 'itam/master/manufacturers')?.query ??
  {};
const headers = () =>
  screen.getAllByRole('columnheader').map((cell) => cell.textContent);
const settingsButton = () =>
  document.querySelector<HTMLElement>('[data-slot="table-settings-button"]');

const config = (overrides: Record<string, unknown> = {}) => ({
  version: 1,
  columns: [
    { id: 'website', visible: true, label: 'Home page' },
    { id: 'name', visible: true },
    { id: 'updatedAt', visible: false },
  ],
  freezeFirst: false,
  freezeCount: 0,
  sort: [{ id: 'updatedAt', desc: true }],
  filters: [
    { field: 'updatedAt', op: 'gte', value: '2026-01-01T00:00:00.000' },
  ],
  density: 'compact',
  pageSize: 50,
  ...overrides,
});
const view = (scope: string, overrides?: Record<string, unknown>) => ({
  id: scope,
  tableKey: 'itam.manufacturers',
  scope,
  ownerId: 'u1',
  updatedAt: '2026-12-21T00:00:00.000Z',
  config: config(overrides),
});

beforeEach(() => {
  // jsdom has no media queries; the page reads as on a desktop.
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  calls.length = 0;
  settings = {
    personal: null,
    tableDefault: null,
    canCustomize: true,
    canPublish: false,
  };
});

it('asks for the first page in the default sort without settings', async () => {
  await land();
  expect(await screen.findByText('Acme')).toBeInTheDocument();
  expect(asked()).toEqual({ page: '1', pageSize: '20', orderBy: 'name' });
  expect(headers()[0]).toContain('Name');
});

it('lays the list out and asks for it as the reader set it up', async () => {
  settings.personal = view('personal');
  await land();
  await waitFor(() => expect(headers()[0]).toBe('Home page'));
  expect(headers()).not.toContain(enUS.fields.updatedAt);
  await waitFor(() =>
    expect(asked()).toEqual({
      page: '1',
      pageSize: '50',
      orderBy: 'updatedAt desc',
      conditions: JSON.stringify(config().filters),
    }),
  );
});

it('leaves the default conditions out for the records Asset Steward found', async () => {
  settings.personal = view('personal');
  await land('/manufacturers?ids=m1');
  await waitFor(() => expect(asked().pageSize).toBe('50'));
  expect(asked()).not.toHaveProperty('conditions');
  expect(asked().ids).toBe('m1');
});

it('offers the settings only with the permission', async () => {
  settings.canCustomize = false;
  await land();
  expect(await screen.findByText('Acme')).toBeInTheDocument();
  await waitFor(() => expect(settingsButton()).toBeNull());
});

it('saves a column hidden from its header for the reader alone', async () => {
  await land();
  await screen.findByText('Acme');
  await waitFor(() => expect(settingsButton()).toBeVisible());
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Website' }));
  await user.click(await screen.findByRole('menuitem', { name: /hide/i }));
  await waitFor(() => expect(headers()).not.toContain('Website'));
  await waitFor(() => {
    const saved = calls.find(({ method }) => method === 'PUT');
    expect(saved?.path).toBe('tableViewSettings');
    expect(saved?.json).toMatchObject({ table: 'itam.manufacturers' });
  });
});

it('opens a record from its row, and sorts from its header for this visit', async () => {
  await land();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Website' }));
  await user.click(await screen.findByRole('menuitem', { name: /desc/i }));
  await waitFor(() => expect(asked().orderBy).toBe('website desc'));
  await user.click(screen.getByText('Acme'));
  expect(screen.getByRole('status', { name: 'address' })).toHaveTextContent(
    '/manufacturers/m1',
  );
});

it('goes back to the last page that has rows', async () => {
  await land('/manufacturers?page=9');
  await waitFor(() => expect(asked().page).toBe('3'));
  expect(screen.getByRole('status', { name: 'address' })).toHaveTextContent(
    '/manufacturers?page=3',
  );
});
