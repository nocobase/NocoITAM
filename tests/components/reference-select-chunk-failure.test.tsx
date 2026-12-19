import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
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
  useItamList: () => ({ data: undefined, isLoading: true }),
}));
// The list's chunk is gone, as after a release.
vi.mock('../../client/components/itam/reference-select-options.js', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

function Form() {
  const [name, setName] = useState('');
  return (
    <form>
      <input
        aria-label='Name'
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <ReferenceSelect
        reference={{ collection: 'vendors' }}
        value={null}
        onChange={() => undefined}
      />
    </form>
  );
}

/**
 * A picker's list that cannot load after the one reload shows the reload
 * card in its popover; the form around it keeps what was typed (2026-12-19).
 */
it('keeps the form when the list cannot load', async () => {
  // The page reloaded for this chunk a moment ago: no second reload.
  window.sessionStorage.setItem('itam:chunk-reload-at', String(Date.now()));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  render(<Form />);
  fireEvent.change(screen.getByLabelText('Name'), {
    target: { value: 'Draft order' },
  });
  fireEvent.click(screen.getByRole('combobox'));
  expect(await screen.findByText('status.reloadPage')).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe(
    'Draft order',
  );
});
