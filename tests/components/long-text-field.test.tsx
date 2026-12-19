import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { LongTextField } from '../../client/components/itam/long-text-field.js';
import { FIELD_ACTION_ICON } from '../../client/lib/itam/field-actions-slot.js';

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const open = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Fault description' }));

it('edits and saves a written text with taps alone, no double-click', async () => {
  const onSave = vi.fn(async () => undefined);
  render(
    <LongTextField
      value='Screen flickers'
      label='Fault description'
      editable
      onSave={onSave}
    />,
  );
  open();
  // The pop-up names 编辑 beside its label rather than only taking a
  // double-click on the text.
  const popupEdit = await screen.findAllByRole('button', {
    name: 'actions.edit',
  });
  fireEvent.click(popupEdit.at(-1)!);
  const editor = await screen.findByRole('textbox', {
    name: 'Fault description',
  });
  fireEvent.change(editor, { target: { value: 'Screen stays black' } });
  fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith('Screen stays black'),
  );
});

it('leaves the text as it was on 取消', async () => {
  const onSave = vi.fn(async () => undefined);
  render(
    <LongTextField
      value='Screen flickers'
      label='Fault description'
      editable
      onSave={onSave}
    />,
  );
  open();
  const popupEdit = await screen.findAllByRole('button', {
    name: 'actions.edit',
  });
  fireEvent.click(popupEdit.at(-1)!);
  fireEvent.change(
    await screen.findByRole('textbox', { name: 'Fault description' }),
    { target: { value: 'Changed' } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'actions.cancel' }));
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(onSave).not.toHaveBeenCalled();
});

it('offers no 编辑 to a reader who may not edit, only 复制', async () => {
  render(
    <LongTextField
      value='Screen flickers'
      label='Fault description'
      editable={false}
      onSave={async () => undefined}
    />,
  );
  open();
  await screen.findAllByText('Screen flickers');
  expect(screen.queryByRole('button', { name: 'actions.edit' })).toBeNull();
  expect(screen.getByRole('button', { name: 'actions.copy' })).toBeTruthy();
});

it('gives each field icon a 24 px target', () => {
  expect(FIELD_ACTION_ICON).toContain('size-[24px]');
});
