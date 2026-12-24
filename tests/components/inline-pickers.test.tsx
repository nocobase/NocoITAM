import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { InlineField } from '../../client/components/itam/inline-field.js';
import type { FieldDefinition } from '../../client/lib/itam/fields.js';

const state = vi.hoisted(() => ({
  requests: [] as { path: string; json?: unknown }[],
}));

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    i18n: { language: 'en-US' },
    t: (key: string) => key,
  }),
}));
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQueryClient: () => ({ invalidateQueries: () => Promise.resolve() }),
}));
vi.mock('../../client/lib/itam/api.js', () => ({
  apiErrorBody: () => undefined,
  masterDataPath: (collection: string) => `itam/master/${collection}`,
  useApi: () => ({
    request: (input: { path: string; json?: unknown }) => {
      state.requests.push(input);
      return Promise.resolve({});
    },
  }),
  // The person's department, with the positions it has.
  useItamRecord: () => ({
    data: { id: 'dep-it', positions: ['Engineer', 'Manager'] },
  }),
}));
vi.mock('../../client/lib/itam/permissions.js', () => ({
  useCollectionPermissions: () => ({ update: true }),
}));

beforeEach(() => {
  state.requests = [];
});

const edit = () =>
  fireEvent.doubleClick(screen.getByTitle('common.doubleClickToEdit'));

/** Picks an option of the list that is open, as a pointer does. */
const pick = async (name: string) => {
  const option = await screen.findByRole('option', { name });
  fireEvent.mouseMove(option);
  fireEvent.click(option);
};

// A list opens in a pop-up, which takes the focus from the field: that is
// not leaving the editor, so it stays open until something is picked.
it('picks a currency in place and saves it', async () => {
  const onSave = vi.fn(() => Promise.resolve());
  render(
    <InlineField
      field={{ key: 'currency', label: 'fields.currency', type: 'currency' }}
      value='CNY'
      display='CNY'
      onSave={onSave}
    />,
  );
  edit();
  await pick('USD');
  await waitFor(() => expect(onSave).toHaveBeenCalledWith('USD'));
  await waitFor(() =>
    expect(screen.getByTitle('common.doubleClickToEdit')).toBeVisible(),
  );
});

it('edits an amount with its currency and saves both once', async () => {
  const onSave = vi.fn(() => Promise.resolve());
  const field: FieldDefinition = {
    key: 'purchasePrice',
    label: 'fields.purchasePrice',
    type: 'money',
    currencyField: 'currency',
  };
  render(
    <InlineField
      field={field}
      value={{ amount: 100, currency: 'CNY' }}
      display='¥100'
      onSave={onSave}
    />,
  );
  edit();
  fireEvent.click(screen.getByRole('combobox', { name: 'fields.currency' }));
  await pick('USD');
  // Still editing: the pair is saved by hand.
  expect(screen.getByRole('button', { name: 'actions.save' })).toBeVisible();
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole('spinbutton'), {
    target: { value: '120' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith({ amount: 120, currency: 'USD' }),
  );
});

const position: FieldDefinition = {
  key: 'position',
  label: 'fields.position',
  type: 'text',
  positionOf: 'departmentId',
  department: 'dep-it',
};

it('picks a position from the department in place', async () => {
  const onSave = vi.fn(() => Promise.resolve());
  render(
    <InlineField
      field={position}
      value='Engineer'
      display='Engineer'
      onSave={onSave}
    />,
  );
  edit();
  await pick('Manager');
  await waitFor(() => expect(onSave).toHaveBeenCalledWith('Manager'));
});

// Adding a position the department lacks happens inside the editor, and
// inside a form: its buttons must not submit the form around them.
it('adds a new position without leaving the editor or submitting a form', async () => {
  const onSave = vi.fn(() => Promise.resolve());
  const onSubmit = vi.fn((event: { preventDefault: () => void }) =>
    event.preventDefault(),
  );
  render(
    <form onSubmit={onSubmit}>
      <InlineField
        field={position}
        value='Engineer'
        display='Engineer'
        onSave={onSave}
      />
    </form>,
  );
  edit();
  await pick('positions.addToDepartment');
  const input = await screen.findByPlaceholderText('positions.newPlaceholder');
  fireEvent.change(input, { target: { value: 'Analyst' } });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'positions.add' }));
  });
  expect(onSubmit).not.toHaveBeenCalled();
  expect(state.requests).toEqual([
    expect.objectContaining({
      path: 'itam/master/departments/dep-it',
      json: { positions: ['Engineer', 'Manager', 'Analyst'] },
    }),
  ]);
  await waitFor(() => expect(onSave).toHaveBeenCalledWith('Analyst'));
});

it('cancels adding a position without submitting a form', async () => {
  const onSubmit = vi.fn((event: { preventDefault: () => void }) =>
    event.preventDefault(),
  );
  render(
    <form onSubmit={onSubmit}>
      <InlineField
        field={position}
        value='Engineer'
        display='Engineer'
        onSave={() => Promise.resolve()}
      />
    </form>,
  );
  edit();
  await pick('positions.addToDepartment');
  await screen.findByPlaceholderText('positions.newPlaceholder');
  fireEvent.click(screen.getByRole('button', { name: 'actions.cancel' }));
  expect(onSubmit).not.toHaveBeenCalled();
});

it('saves a picked value once when Enter follows while it is being saved', async () => {
  let finish = (): void => undefined;
  const onSave = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  render(
    <InlineField
      field={{ key: 'currency', label: 'fields.currency', type: 'currency' }}
      value='CNY'
      display='CNY'
      onSave={onSave}
    />,
  );
  edit();
  await pick('USD');
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  fireEvent.keyDown(screen.getByRole('combobox', { hidden: true }), {
    key: 'Enter',
  });
  await act(async () => undefined);
  expect(onSave).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  expect(screen.getByTitle('common.doubleClickToEdit')).toBeVisible();
});

it('leaves Enter on the buttons of an amount with its currency to them', async () => {
  const onSave = vi.fn(() => Promise.resolve());
  render(
    <InlineField
      field={{
        key: 'purchasePrice',
        label: 'fields.purchasePrice',
        type: 'money',
        currencyField: 'currency',
      }}
      value={{ amount: 100, currency: 'CNY' }}
      display='100'
      onSave={onSave}
    />,
  );
  edit();
  const amount = screen.getByRole('spinbutton');
  fireEvent.change(amount, { target: { value: '120' } });
  fireEvent.keyDown(screen.getByRole('button', { name: 'actions.cancel' }), {
    key: 'Enter',
  });
  expect(onSave).not.toHaveBeenCalled();
  // From the amount itself it still saves.
  fireEvent.keyDown(amount, { key: 'Enter' });
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith({ amount: 120, currency: 'CNY' }),
  );
  expect(onSave).toHaveBeenCalledTimes(1);
});
