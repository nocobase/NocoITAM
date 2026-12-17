import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';

import { DisposalCreateDialog } from '../../client/pages/itam/disposals/create-dialog.js';

// Submitting a new disposal is two calls: create, then submit. Should the
// submission fail, trying again submits the draft already created rather
// than creating a second one.

const state = vi.hoisted(() => ({
  calls: [] as { path: string; method: string; json?: unknown }[],
  failSubmit: true,
  failCreate: false,
  // Holds the create request until the test lets it answer.
  hold: null as Promise<void> | null,
}));

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options && 'no' in options ? `${key}:${String(options.no)}` : key,
  }),
}));
vi.mock('../../client/lib/itam/api.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useItamList: () => ({ data: { data: [], total: 0 } }),
  useApi: () => ({
    request: async ({
      path,
      method,
      json,
    }: {
      path: string;
      method: string;
      json?: unknown;
    }) => {
      state.calls.push({ path, method, json });
      if (path === 'itam/disposals' && state.hold) await state.hold;
      if (path === 'itam/disposals' && state.failCreate)
        throw new Error('create failed');
      if (path.endsWith('/submit') && state.failSubmit)
        throw new Error('approver unavailable');
      return { data: { id: 'd9', disposalNo: 'DS-000009' } };
    },
  }),
}));
vi.mock('../../client/lib/itam/permissions.js', () => ({
  useCurrentUserId: () => 'mia',
}));
// The diagnosis answers when the test says so, as a late one would.
vi.mock('../../client/pages/itam/disposals/triage.js', () => ({
  DisposalTriage: ({
    disabled,
    onReading,
    onDescription,
  }: {
    disabled?: boolean;
    onReading: (reading: Record<string, string>) => void;
    onDescription: (text: string) => void;
  }) => (
    <>
      <button
        type='button'
        onClick={() => onReading({ reason: 'damaged', method: 'recycle' })}
      >
        diagnosis answers
      </button>
      <button
        type='button'
        disabled={disabled}
        onClick={() => onDescription('Tidied by the assistant')}
      >
        apply tidied
      </button>
      <button
        type='button'
        onClick={() => onDescription('Tidied by the assistant')}
      >
        tidied answers late
      </button>
    </>
  ),
}));
vi.mock('../../client/components/itam/approver-hint.js', () => ({
  ApproverHint: () => null,
}));
// Plain inputs stand in for the selects: the test is about the calls.
vi.mock('../../client/components/itam/field-input.js', () => ({
  FieldInput: ({
    id,
    value,
    disabled,
    onChange,
  }: {
    id: string;
    value: unknown;
    disabled?: boolean;
    onChange: (value: unknown) => void;
  }) => (
    <input
      aria-label={id}
      value={typeof value === 'string' ? value : ''}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));
vi.mock('../../client/components/itam/reference-select.js', () => ({
  ReferenceSelect: ({
    id,
    value,
    disabled,
    onChange,
  }: {
    id: string;
    value: string | null;
    disabled?: boolean;
    onChange: (value: string | null) => void;
  }) => (
    <input
      aria-label={id}
      value={value ?? ''}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value || null)}
    />
  ),
}));

beforeEach(() => {
  state.calls = [];
  state.failSubmit = true;
  state.failCreate = false;
  state.hold = null;
});

function open(onCreated = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DisposalCreateDialog
        open
        onOpenChange={() => undefined}
        onCreated={onCreated}
        deviceIds={['dev1']}
      />
    </QueryClientProvider>,
  );
  type('disposal-description', 'Water damage');
  type('disposal-method', 'lossWriteOff');
  type('disposal-reason', 'lost');
  type('disposal-dataWipe', 'notRequired');
  type('disposal-create-approver', 'boss');
  return onCreated;
}
const type = (id: string, value: string) =>
  fireEvent.change(screen.getByLabelText(id), { target: { value } });
const submitButton = () =>
  screen.getByRole('button', { name: 'disposals.submit' });
const creates = () =>
  state.calls.filter(
    (call) => call.method === 'POST' && call.path === 'itam/disposals',
  );

it('submits the draft it created when trying again after a failed submission', async () => {
  const onCreated = open();
  fireEvent.click(screen.getByRole('button', { name: 'disposals.submit' }));
  expect(await screen.findByText('approver unavailable')).toBeVisible();
  // The request stands as a draft; its fields are its own now.
  expect(screen.getByText('disposals.createdAsDraft:DS-000009')).toBeVisible();
  expect(screen.getByLabelText('disposal-description')).toBeDisabled();

  state.failSubmit = false;
  fireEvent.click(screen.getByRole('button', { name: 'disposals.submit' }));
  await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
  expect(
    state.calls.filter(
      (call) => call.method === 'POST' && call.path === 'itam/disposals',
    ),
  ).toHaveLength(1);
  expect(
    state.calls.filter((call) => call.path === 'itam/disposals/d9/submit'),
  ).toHaveLength(2);
});

it('locks the request while it is being created, so what was sent is what stands', async () => {
  let answer = () => undefined as void;
  state.hold = new Promise<void>((resolve) => (answer = resolve));
  open();
  fireEvent.click(submitButton());
  await waitFor(() => expect(creates()).toHaveLength(1));
  // Still being created: the fields, the diagnosis and the approver wait.
  expect(screen.getByLabelText('disposal-description')).toBeDisabled();
  expect(screen.getByLabelText('disposal-create-approver')).toBeDisabled();
  expect(screen.getByRole('button', { name: 'apply tidied' })).toBeDisabled();
  // A diagnosis answering now changes nothing.
  fireEvent.click(screen.getByRole('button', { name: 'diagnosis answers' }));
  fireEvent.click(screen.getByRole('button', { name: 'tidied answers late' }));
  answer();

  expect(await screen.findByText('approver unavailable')).toBeVisible();
  expect(screen.getByLabelText('disposal-description')).toHaveValue(
    'Water damage',
  );
  expect(screen.getByLabelText('disposal-reason')).toHaveValue('lost');
  // Trying again and keeping it as a draft both stay open.
  expect(submitButton()).toBeEnabled();
  expect(
    screen.getByRole('button', { name: 'procurement.saveDraft' }),
  ).toBeEnabled();
  expect(creates()[0]?.json).toMatchObject({ description: 'Water damage' });
});

it('takes no tidied description into a draft whose submission failed', async () => {
  const onCreated = open();
  fireEvent.click(submitButton());
  expect(await screen.findByText('approver unavailable')).toBeVisible();
  expect(screen.getByRole('button', { name: 'apply tidied' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'tidied answers late' }));
  fireEvent.click(screen.getByRole('button', { name: 'diagnosis answers' }));
  // What the form shows is what the draft holds.
  expect(screen.getByLabelText('disposal-description')).toHaveValue(
    'Water damage',
  );
  expect(screen.getByLabelText('disposal-reason')).toHaveValue('lost');
  // The approver may still change before the draft is submitted again.
  expect(screen.getByLabelText('disposal-create-approver')).toBeEnabled();
  type('disposal-create-approver', 'deputy');
  state.failSubmit = false;
  fireEvent.click(submitButton());
  await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
  expect(
    state.calls
      .filter((call) => call.path === 'itam/disposals/d9/submit')
      .at(-1)?.json,
  ).toEqual({ approverId: 'deputy' });
});

it('gives the form back when creating the request fails', async () => {
  state.failCreate = true;
  open();
  fireEvent.click(submitButton());
  expect(await screen.findByText('create failed')).toBeVisible();
  expect(screen.getByLabelText('disposal-description')).toBeEnabled();
  expect(screen.getByRole('button', { name: 'apply tidied' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'tidied answers late' }));
  expect(screen.getByLabelText('disposal-description')).toHaveValue(
    'Tidied by the assistant',
  );
});
