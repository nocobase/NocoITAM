import { renderWithApp } from '@nocobase/app-testing/client';
import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { FieldTemplateEditor } from '../../client/components/itam/field-template-editor.js';
import enUS from '../../client/locales/en-US.js';

const words = enUS.fieldTemplate;
const value = [
  { key: 'color', label: 'Color', type: 'text' },
  { key: 'speed', label: 'Speed', type: 'number' },
];

type Usage = Readonly<Record<string, number>> | undefined;

const show = async (usage: Usage, savedKeys?: ReadonlySet<string>) => {
  const onSave = vi.fn(() => Promise.resolve());
  await renderWithApp(
    <FieldTemplateEditor
      value={value}
      editable
      usage={usage}
      {...(savedKeys ? { savedKeys } : {})}
      onSave={onSave}
    />,
    { namespace: 'itam', namespaces: { itam: enUS } },
  );
  fireEvent.click(screen.getByRole('button', { name: enUS.actions.edit }));
  return onSave;
};
const inputs = () => screen.getAllByRole<HTMLInputElement>('textbox');
const type = (input: HTMLInputElement, text: string) =>
  fireEvent.change(input, { target: { value: text } });

it('keeps the key of a saved field that is renamed, and names a new one', async () => {
  const onSave = await show({});
  type(inputs()[0], 'Paint');
  expect(inputs()[1]).toHaveValue('color');

  fireEvent.click(screen.getAllByRole('button', { name: words.addBelow })[1]);
  type(inputs()[4], 'Paper size');
  expect(inputs()[5]).toHaveValue('paperSize');

  fireEvent.click(screen.getByRole('button', { name: enUS.actions.save }));
  await vi.waitFor(() =>
    expect(onSave).toHaveBeenCalledWith([
      { key: 'color', label: 'Paint', type: 'text' },
      { key: 'speed', label: 'Speed', type: 'number' },
      { key: 'paperSize', label: 'Paper size', type: 'text' },
    ]),
  );
});

it('locks the key and the removal of a field records hold values in', async () => {
  await show({ color: 2 });
  const remove = screen.getAllByRole('button', { name: words.remove });
  expect(inputs()[1]).toHaveAttribute('readonly');
  expect(remove[0]).toBeDisabled();
  expect(inputs()[3]).not.toHaveAttribute('readonly');
  expect(remove[1]).toBeEnabled();
});

it('locks every saved field until it is known which are in use', async () => {
  await show(undefined, new Set(['color']));
  const remove = screen.getAllByRole('button', { name: words.remove });
  expect(inputs()[1]).toHaveAttribute('readonly');
  expect(remove[0]).toBeDisabled();
  // Suggested for the category, not on it yet: nothing can hold it.
  expect(inputs()[3]).not.toHaveAttribute('readonly');
  expect(remove[1]).toBeEnabled();
});
