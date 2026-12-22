import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { DecisionDetail } from '../../client/pages/itam/decisions.js';

// On a narrow screen 待决定's list and a suggestion take turns, so the
// suggestion leads back to the list.

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

it('offers the way back to the list below the wide layout', () => {
  const onBack = vi.fn();
  render(
    <MemoryRouter>
      <DecisionDetail run={undefined} onBack={onBack} />
    </MemoryRouter>,
  );
  const back = screen.getByRole('button', { name: 'common.backToList' });
  // Beside the list on a wide screen it has no place.
  expect(back.parentElement).toHaveClass('lg:hidden');
  fireEvent.click(back);
  expect(onBack).toHaveBeenCalledTimes(1);
});
