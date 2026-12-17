import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { ReviewDetail } from '../../client/pages/itam/inbox.js';

// On a narrow screen the AI suggestions list and a suggestion take turns, so
// the suggestion leads back to the list, as the inbox's own items do.

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../client/lib/itam/agents.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useInbox: () => ({ data: { open: [], handled: [] }, isLoading: false }),
}));

it('offers the way back to the list below the wide layout', () => {
  const onBack = vi.fn();
  render(
    <MemoryRouter>
      <ReviewDetail id='run-1' onBack={onBack} />
    </MemoryRouter>,
  );
  const back = screen.getByRole('button', { name: 'common.backToList' });
  // Beside the list on a wide screen it has no place.
  expect(back.parentElement).toHaveClass('lg:hidden');
  fireEvent.click(back);
  expect(onBack).toHaveBeenCalledTimes(1);
});
