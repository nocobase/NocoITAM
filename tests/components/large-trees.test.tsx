import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import { MasterDataTree } from '../../client/components/itam/master-data-tree.js';
import { ReferenceSelect } from '../../client/components/itam/reference-select.js';
import { masterDataByName } from '../../client/lib/itam/master-data.js';
import { useSubtree } from '../../client/lib/itam/tree.js';

// 450 locations under a server that answers with 200 at most: the last is a
// child of the first.
const ROWS = Array.from({ length: 450 }, (_, index) => ({
  id: `l${index}`,
  name: `Place ${index}`,
  type: 'office',
  sort: index,
  parentId: index === 449 ? 'l0' : null,
}));
const state = vi.hoisted(() => ({
  pages: [] as unknown[],
  api: { request: undefined as unknown },
}));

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

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = () => undefined;
  state.pages = [];
  state.api.request = async ({
    path,
    query = {},
  }: {
    path: string;
    query?: { page?: number; pageSize?: number };
  }) => {
    if (path === 'itam/master/locations') {
      const page = query.page ?? 1;
      const size = Math.min(query.pageSize ?? 30, 200);
      state.pages.push(page);
      return {
        data: ROWS.slice((page - 1) * size, page * size),
        total: ROWS.length,
        page,
        pageSize: size,
      };
    }
    const id = /^itam\/master\/locations\/(l\d+)$/.exec(path)?.[1];
    if (id) return { data: ROWS.find((row) => row.id === id) };
    return { data: {} };
  };
});

const show = (element: ReactElement) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  );

it('draws a tree of more than one page whole', async () => {
  show(<MasterDataTree collection={masterDataByName('locations')!} />);
  expect(await screen.findByText('Place 449')).toBeInTheDocument();
  expect(screen.getByText('Place 200')).toBeInTheDocument();
  expect(state.pages).toEqual([1, 2, 3]);
});

it('counts every node under another, wherever the list holds it', async () => {
  const Under = () => (
    <output>{(useSubtree('locations', 'l0') ?? []).join(' ')}</output>
  );
  show(<Under />);
  await waitFor(() =>
    expect(screen.getByRole('status')).toHaveTextContent('l0 l449'),
  );
});

it('offers and names every node in a picker', async () => {
  show(
    <ReferenceSelect
      reference={{ collection: 'locations' }}
      value='l449'
      onChange={vi.fn()}
    />,
  );
  const box = await screen.findByRole('combobox');
  await waitFor(() => expect(box).toHaveTextContent('Place 0 › Place 449'));
  fireEvent.click(box);
  expect(
    await screen.findByRole('option', { name: 'Place 300' }),
  ).toBeInTheDocument();
});
