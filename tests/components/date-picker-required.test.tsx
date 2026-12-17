import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { DatePicker } from '../../client/components/date-picker.js';

// A date picker without a clear is a required date: picking the chosen day
// again keeps it rather than emptying the field.
it('keeps a required date when its day is picked again', async () => {
  const onChange = vi.fn();
  render(
    <DatePicker value='2026-10-14' onChange={onChange} aria-label='date' />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'date' }));
  fireEvent.click(await screen.findByRole('button', { name: /October 14th/ }));
  expect(onChange).not.toHaveBeenCalledWith(null);
  expect(onChange).toHaveBeenCalledWith('2026-10-14');
});

it('still lets an optional date be emptied by picking its day again', async () => {
  const onChange = vi.fn();
  render(
    <DatePicker
      value='2026-10-14'
      onChange={onChange}
      aria-label='date'
      clearLabel='Clear'
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'date' }));
  fireEvent.click(await screen.findByRole('button', { name: /October 14th/ }));
  expect(onChange).toHaveBeenCalledWith(null);
});
