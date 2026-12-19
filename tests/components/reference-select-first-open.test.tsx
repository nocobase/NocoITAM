import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ReferenceSelect } from '../../client/components/itam/reference-select.js';

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    i18n: { language: 'en-US' },
    t: (key: string) => key,
  }),
}));
vi.mock('../../client/lib/itam/api.js', () => ({
  masterDataPath: (collection: string) => `itam/master/${collection}`,
  useItamRecord: () => ({ data: undefined }),
  useItamList: () => ({
    data: { data: [{ id: 'v1', name: 'Acme' }] },
    isLoading: false,
  }),
}));
vi.mock('../../client/lib/itam/references.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useReferenceNames: () => ({}),
}));

// cmdk measures its list; jsdom has nothing to measure.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  },
);

/**
 * A picker's list loads in its own chunk when the picker first opens
 * (2026-12-19). The popover moves focus into itself before that chunk
 * arrives, so the search must take it once it renders: typing works on the
 * very first opening, as it does on a picker that opens at once.
 */
it('focuses the search the first time the picker opens', async () => {
  render(
    <ReferenceSelect
      reference={{ collection: 'vendors' }}
      value={null}
      onChange={() => undefined}
    />,
  );
  fireEvent.click(screen.getByRole('combobox'));
  const search = await screen.findByPlaceholderText('common.searchPlaceholder');
  await waitFor(() => expect(document.activeElement).toBe(search));
});

it('focuses the search of a picker that opens as it appears', async () => {
  render(
    <ReferenceSelect
      reference={{ collection: 'vendors' }}
      value={null}
      onChange={() => undefined}
      defaultOpen
    />,
  );
  const search = await screen.findByPlaceholderText('common.searchPlaceholder');
  await waitFor(() => expect(document.activeElement).toBe(search));
});

it('keeps what is typed while the list is still loading', async () => {
  render(
    <ReferenceSelect
      reference={{ collection: 'vendors' }}
      value={null}
      onChange={() => undefined}
      defaultOpen
    />,
  );
  // The loading search box, before the list's chunk has arrived.
  const early = screen.getByPlaceholderText('common.searchPlaceholder');
  expect(document.activeElement).toBe(early);
  fireEvent.change(early, { target: { value: 'Acm' } });
  await waitFor(() =>
    expect(screen.getByRole('option', { name: 'Acme' })).toBeTruthy(),
  );
  const search = screen.getByPlaceholderText<HTMLInputElement>(
    'common.searchPlaceholder',
  );
  expect(search).not.toBe(early);
  expect(search.value).toBe('Acm');
  expect(document.activeElement).toBe(search);
});
