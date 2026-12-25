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
  useItamRecord: (_path: string, id?: string) => ({
    data: id ? { id, name: 'Acme' } : undefined,
  }),
  useItamList: () => ({
    data: {
      data: [
        { id: 'v1', name: 'Acme' },
        { id: 'v2', name: 'Globex' },
      ],
    },
    isLoading: false,
  }),
}));
vi.mock('../../client/lib/itam/references.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useReferenceNames: () => ({}),
}));
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  },
);
Element.prototype.scrollIntoView = () => undefined;

const search = () =>
  screen.findByPlaceholderText('common.searchPlaceholder') as Promise<
    HTMLElement & { value: string }
  >;
const closed = () =>
  waitFor(() =>
    expect(
      screen.queryByPlaceholderText('common.searchPlaceholder'),
    ).toBeNull(),
  );

it.each([
  ['choosing', undefined, ''],
  ['choosing', 'OptiPlex', 'OptiPlex'],
  ['closing', undefined, ''],
  ['closing', 'OptiPlex', 'OptiPlex'],
] as const)(
  'starts the next search afresh after %s (from %s)',
  async (how, initialSearch, expected) => {
    render(
      <ReferenceSelect
        reference={{ collection: 'vendors' }}
        value={null}
        onChange={() => undefined}
        initialSearch={initialSearch}
      />,
    );
    fireEvent.click(screen.getByRole('combobox'));
    expect(await search()).toHaveValue(expected);
    fireEvent.change(await search(), { target: { value: 'glob' } });
    if (how === 'choosing')
      fireEvent.click(await screen.findByRole('option', { name: 'Globex' }));
    else fireEvent.keyDown(await search(), { key: 'Escape' });
    await closed();
    fireEvent.click(screen.getByRole('combobox'));
    expect(await search()).toHaveValue(expected);
  },
);

it('changes a required answer but never empties it', async () => {
  const onChange = vi.fn();
  render(
    <ReferenceSelect
      reference={{ collection: 'vendors' }}
      value='v1'
      required
      onChange={onChange}
    />,
  );
  expect(screen.queryByLabelText('common.clear')).toBeNull();
  fireEvent.click(screen.getByRole('combobox'));
  fireEvent.click(await screen.findByRole('option', { name: 'Acme' }));
  await closed();
  expect(onChange).not.toHaveBeenCalled();
});

it('empties an optional answer', () => {
  const onChange = vi.fn();
  render(
    <ReferenceSelect
      reference={{ collection: 'vendors' }}
      value='v1'
      onChange={onChange}
    />,
  );
  fireEvent.click(screen.getByLabelText('common.clear'));
  expect(onChange).toHaveBeenCalledWith(null);
});
