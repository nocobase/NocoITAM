import { ApiClientError } from '@nocobase/app-client';
import { renderWithApp } from '@nocobase/app-testing/client';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { expect, it, vi } from 'vitest';

import { ConfirmDialog } from '../../client/components/itam/confirm-dialog.js';
import { RecordFormDialog } from '../../client/components/itam/record-form-dialog.js';
import type { FieldDefinition } from '../../client/lib/itam/fields.js';
import enUS from '../../client/locales/en-US.js';

const fields: readonly FieldDefinition[] = [
  { key: 'name', label: 'fields.name', type: 'text', required: true },
  { key: 'notes', label: 'fields.notes', type: 'textarea' },
];

/** A create dialog whose closing is recorded, as a list page holds it. */
function Harness({
  onClose,
  error,
}: {
  readonly onClose: () => void;
  readonly error?: unknown;
}): ReactElement {
  const [open, setOpen] = useState(true);
  return (
    <RecordFormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
        setOpen(next);
      }}
      title='New device'
      fields={fields}
      error={error}
      onSubmit={() => undefined}
    />
  );
}

const render = (element: ReactElement) =>
  renderWithApp(element, { namespace: 'itam', namespaces: { itam: enUS } });

/** Typing as a reader does: a key first, then the value. */
function type(field: HTMLElement, value: string): void {
  fireEvent.keyDown(field, { key: value.slice(-1) || 'Backspace' });
  fireEvent.change(field, { target: { value } });
}

const nameField = () => screen.getByRole('textbox', { name: /name/i });

it('closes an untouched or restored form without asking', async () => {
  const onClose = vi.fn();
  await render(<Harness onClose={onClose} />);
  type(nameField(), 'MacBook');
  type(nameField(), '');
  fireEvent.click(screen.getByRole('button', { name: enUS.actions.cancel }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it.each([
  [
    'Cancel',
    () =>
      fireEvent.click(
        screen.getByRole('button', { name: enUS.actions.cancel }),
      ),
  ],
  [
    'Escape',
    () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' }),
  ],
  [
    'the close button',
    () => fireEvent.click(screen.getByRole('button', { name: 'Close' })),
  ],
])('asks before %s discards typed input', async (_, leave) => {
  const onClose = vi.fn();
  await render(<Harness onClose={onClose} />);
  nameField().focus();
  type(nameField(), 'MacBook');
  leave();
  const question = await screen.findByRole('alertdialog');
  expect(question).toHaveTextContent('Discard changes?');
  // Keep editing: the dialog and the input stay.
  fireEvent.click(
    within(question).getByRole('button', { name: 'Keep editing' }),
  );
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(onClose).not.toHaveBeenCalled();
  expect(nameField()).toHaveValue('MacBook');
  // Asked again, Discard closes it.
  fireEvent.click(screen.getByRole('button', { name: enUS.actions.cancel }));
  fireEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'Discard',
    }),
  );
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});

it('shows a failed save above the first field and keeps the input', async () => {
  const failure = new ApiClientError('Request failed', {
    status: 500,
    payload: { error: { message: 'The server could not save it' } },
  });
  const { rerender } = await render(<Harness onClose={() => undefined} />);
  type(nameField(), 'MacBook');
  rerender(<Harness onClose={() => undefined} error={failure} />);
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('The server could not save it');
  expect(
    alert.compareDocumentPosition(nameField()) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  await waitFor(() => expect(alert).toHaveFocus());
  expect(nameField()).toHaveValue('MacBook');
});

it('guards a custom create dialog and shows its failure above the inputs', async () => {
  const onOpenChange = vi.fn();
  await render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title='New stocktake'
      error={new Error('The server could not save it')}
      onConfirm={() => undefined}
    >
      <input aria-label='Task name' />
    </ConfirmDialog>,
  );
  const input = screen.getByRole('textbox', { name: 'Task name' });
  expect(
    screen.getByRole('alert').compareDocumentPosition(input) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  type(input, 'Q4 count');
  fireEvent.click(screen.getByRole('button', { name: enUS.actions.cancel }));
  expect(await screen.findByRole('alertdialog')).toBeVisible();
  expect(onOpenChange).not.toHaveBeenCalled();
});

/** A dialog whose input is a multiple choice kept in state, as a disposal's devices are. */
function ChoiceHarness({
  onClose,
}: {
  readonly onClose: () => void;
}): ReactElement {
  const [open, setOpen] = useState(true);
  const [ids, setIds] = useState<readonly string[]>([]);
  const [file, setFile] = useState<File>();
  // A reference's label that is still loading when the reader first touches
  // the dialog; its id never changes.
  const [label, setLabel] = useState('…');
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
        setOpen(next);
      }}
      title='New disposal'
      values={{ ids, file, ownerId: 'user-1' }}
      onConfirm={() => undefined}
    >
      <button type='button' role='combobox' aria-expanded={false}>
        {label}
      </button>
      <button type='button' onClick={() => setLabel('Ada Lovelace')}>
        Load owner
      </button>
      <button type='button' onClick={() => setIds(['device-1'])}>
        Pick device
      </button>
      <button type='button' onClick={() => setIds([])}>
        Remove device
      </button>
      <div
        data-testid='drop'
        onDrop={(event) => setFile(event.dataTransfer.files[0])}
      />
    </ConfirmDialog>
  );
}

const cancel = () =>
  fireEvent.click(screen.getByRole('button', { name: enUS.actions.cancel }));

it('asks when only a multiple choice was made, not once it is undone', async () => {
  const onClose = vi.fn();
  await render(<ChoiceHarness onClose={onClose} />);
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Pick device' }));
  fireEvent.click(screen.getByRole('button', { name: 'Pick device' }));
  cancel();
  const question = await screen.findByRole('alertdialog');
  fireEvent.click(
    within(question).getByRole('button', { name: 'Keep editing' }),
  );
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Remove device' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove device' }));
  cancel();
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('asks when only a file was dropped', async () => {
  const onClose = vi.fn();
  await render(<ChoiceHarness onClose={onClose} />);
  const drop = screen.getByTestId('drop');
  const quote = new File(['quote'], 'quote.pdf', { type: 'application/pdf' });
  fireEvent.dragEnter(drop, { dataTransfer: { files: [quote] } });
  fireEvent.drop(drop, { dataTransfer: { files: [quote] } });
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(await screen.findByRole('alertdialog')).toBeVisible();
  expect(onClose).not.toHaveBeenCalled();
});

it('does not ask when only a loading label changed', async () => {
  const onClose = vi.fn();
  await render(<ChoiceHarness onClose={onClose} />);
  // Touched while the owner's name is still loading, then it arrives.
  fireEvent.pointerDown(screen.getByRole('combobox'));
  fireEvent.click(screen.getByRole('button', { name: 'Load owner' }));
  expect(screen.getByRole('combobox')).toHaveTextContent('Ada Lovelace');
  cancel();
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('asks after a value filled in without a key or a pointer (autofill)', async () => {
  const onClose = vi.fn();
  await render(<Harness onClose={onClose} />);
  fireEvent.change(nameField(), { target: { value: 'MacBook' } });
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(await screen.findByRole('alertdialog')).toBeVisible();
  expect(onClose).not.toHaveBeenCalled();
});
