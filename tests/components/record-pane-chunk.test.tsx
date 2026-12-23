import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Link, MemoryRouter, Outlet } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import { RecordPane } from '../../client/components/itam/record-drawer-body.js';

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) =>
      options?.defaultValue ?? key,
  }),
}));
// A device's page with one tab a release removed and one still there.
vi.mock('../../client/routes.js', () => ({
  appRouteDefinitions: [
    {
      path: '/devices',
      children: [
        {
          path: ':id',
          componentLoader: async () => ({ default: DevicePage }),
          children: [
            {
              path: 'repairs',
              componentLoader: () =>
                Promise.reject(
                  new TypeError('Failed to fetch dynamically imported module'),
                ),
            },
            {
              path: 'attachments',
              componentLoader: async () => ({
                default: () => <p>The files</p>,
              }),
            },
          ],
        },
      ],
    },
  ],
}));

function DevicePage(): ReactElement {
  return (
    <>
      <h1>Laptop 1</h1>
      <Link to='/devices/d1/attachments'>Attachments</Link>
      <Outlet />
    </>
  );
}

beforeEach(() => {
  // Reloaded for it a moment ago: it is still missing.
  sessionStorage.setItem('itam:chunk-reload-at', String(Date.now()));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

it('keeps the record and its other tabs when one tab cannot load', async () => {
  render(
    <MemoryRouter>
      <p>The list</p>
      <RecordPane to='/devices/d1/repairs' onLeave={() => undefined} />
    </MemoryRouter>,
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Unable to load page',
  );
  expect(screen.getByRole('heading', { name: 'Laptop 1' })).toBeVisible();
  expect(screen.getByText('The list')).toBeVisible();
  fireEvent.click(screen.getByRole('link', { name: 'Attachments' }));
  expect(await screen.findByText('The files')).toBeVisible();
  expect(screen.queryByRole('alert')).toBeNull();
});
