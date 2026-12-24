import { renderWithApp } from '@nocobase/app-testing/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { CategoryCreateDialog } from '../../client/components/itam/category-create-dialog.js';

const state = vi.hoisted(() => ({ created: [] as unknown[] }));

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
  await renderWithApp(
    <QueryClientProvider client={new QueryClient()}>
      <CategoryCreateDialog
        open
        onOpenChange={() => undefined}
        onCreated={() => undefined}
      />
    </QueryClientProvider>,
    { namespace: 'itam', namespaces: { itam: enUS } },
  );
  fireEvent.change(
    screen.getByRole('textbox', { name: enUS.masterCapture.material }),
    { target: { value: 'Projectors' } },
  );
  fireEvent.click(
    screen.getByRole('button', { name: enUS.procurement.capture.organise }),
  );
  const fix = await screen.findByRole('button', { name: 'name the field' });
  const save = screen.getByRole('button', { name: enUS.actions.create });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    enUS.categoryCapture.fieldsInvalid,
  );
  expect(state.created).toEqual([]);
  fireEvent.click(fix);
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(save);
  await waitFor(() => expect(state.created).toHaveLength(1));
});
