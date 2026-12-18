import { fireEvent, render, screen } from '@testing-library/react';
import { useGlobalSearch } from '@nocobase/app-plugin-global-search/client';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import {
  GlobalSearchDialog,
  GlobalSearchProvider,
} from '../../client/components/itam/global-search.js';
import { RecordDrawerProvider } from '../../client/components/itam/record-drawer.js';
import { useOpenRecord } from '../../client/lib/itam/record-drawer.js';

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) =>
      options?.defaultValue ?? key,
    i18n: { language: 'en' },
  }),
}));
vi.mock('../../client/lib/itam/permissions.js', async (original) => ({
  ...(await original<object>()),
  useCurrentUserId: () => 'u1',
}));
vi.mock('../../client/lib/itam/search.js', () => ({
  useRememberRecord: () => undefined,
}));
// The chunks a release removed: each import fails, as it does in a tab left
// open on the previous release.
vi.mock('../../client/components/itam/record-drawer-body.js', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});
vi.mock('../../client/components/itam/global-search-dialog.js', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

const reload = vi.fn();

beforeEach(() => {
  // The page reloaded for them a moment ago: they are still missing.
  sessionStorage.setItem('itam:chunk-reload-at', String(Date.now()));
  reload.mockReset();
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...window.location, reload },
  });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

function OpenRecord() {
  const open = useOpenRecord();
  return (
    <button type='button' onClick={() => open('/devices/d1')}>
      Open the device
    </button>
  );
}

function OpenSearch() {
  const search = useGlobalSearch();
  return (
    <button type='button' onClick={() => search?.setOpen(true)}>
      Search
    </button>
  );
}

/**
 * The record drawer's body is a chunk of its own (2026-12-18): when it
 * cannot load, the drawer says so and the page behind it stays, rather than
 * the whole application unmounting to a blank page.
 */
it('keeps the page when the record drawer cannot load', async () => {
  render(
    <MemoryRouter initialEntries={['/devices']}>
      <RecordDrawerProvider>
        <p>The device list</p>
        <OpenRecord />
      </RecordDrawerProvider>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open the device' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Unable to load page',
  );
  expect(screen.getByText('The device list')).toBeTruthy();
  expect(reload).not.toHaveBeenCalled();
});

it('keeps the page when the search box cannot load, and closes the notice', async () => {
  render(
    <MemoryRouter initialEntries={['/devices']}>
      <GlobalSearchProvider>
        <p>The device list</p>
        <OpenSearch />
        <GlobalSearchDialog />
      </GlobalSearchProvider>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Unable to load page',
  );
  expect(screen.getByText('The device list')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(reload).not.toHaveBeenCalled();
});
