import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import { CategoryCreateDialog } from '../../client/components/itam/category-create-dialog.js';

const state = vi.hoisted(() => ({ created: [] as unknown[] }));

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en-US' },
  }),
}));
vi.mock('../../client/lib/itam/api.js', async (original) => {
  const mutation = {
    mutateAsync: (values: unknown) => {
      state.created.push(values);
      return Promise.resolve({ id: 'c1' });
    },
    reset: () => undefined,
    isPending: false,
    error: undefined,
  };
  return {
    ...(await original<object>()),
    useApi: () => ({ request: () => Promise.resolve({ data: {} }) }),
    useItamList: () => ({ data: { data: [], total: 0 } }),
    useItamSettings: () => ({ data: undefined }),
    useItamMutations: () => ({ create: mutation, update: mutation }),
  };
});
vi.mock('../../client/lib/itam/ai-chat.js', () => ({
  useFormAi: () => ({ available: true }),
  useAiReading: () => () =>
    Promise.resolve({
      reading: {
        values: { name: 'Projectors', appliesTo: 'device' },
        fieldTemplate: [{ key: 'lumens', label: 'Brightness', type: 'number' }],
      },
      said: 'A category for projectors.',
    }),
}));
// The editor has its own tests; here, a field left without a name.
vi.mock('../../client/components/itam/field-template-editor.js', () => ({
  FieldTemplateEditor: function Editor({
    embedded,
  }: {
    embedded: {
      onChange: (fields: unknown[], valid: boolean) => void;
      showProblems: boolean;
    };
  }) {
    const { onChange } = embedded;
    useEffect(() => onChange([], false), [onChange]);
    return (
      <button type='button' onClick={() => onChange([], true)}>
        name the field
      </button>
    );
  },
}));

beforeEach(() => {
  state.created = [];
});

it('says in the dialog that an extended field is unfinished, until it is', async () => {
  render(
    <CategoryCreateDialog
      open
      onOpenChange={() => undefined}
      onCreated={() => undefined}
    />,
  );
  fireEvent.change(
    screen.getByRole('textbox', { name: 'masterCapture.material' }),
    { target: { value: 'Projectors' } },
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'procurement.capture.organise' }),
  );
  const fix = await screen.findByRole('button', { name: 'name the field' });
  const save = screen.getByRole('button', { name: 'actions.create' });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'categoryCapture.fieldsInvalid',
  );
  expect(state.created).toEqual([]);
  fireEvent.click(fix);
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(save);
  await waitFor(() => expect(state.created).toHaveLength(1));
});
