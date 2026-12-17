import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';

import { DisposalCreateDialog } from '../../client/pages/itam/disposals/create-dialog.js';

// Submitting a new disposal is two calls: create, then submit. Should the
// submission fail, trying again submits the draft already created rather
// than creating a second one.

const state = vi.hoisted(() => ({
  calls: [] as { path: string; method: string }[],
  failSubmit: true,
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
    request: ({ path, method }: { path: string; method: string }) => {
      state.calls.push({ path, method });
      if (path.endsWith('/submit') && state.failSubmit)
        return Promise.reject(new Error('approver unavailable'));
      return Promise.resolve({ data: { id: 'd9', disposalNo: 'DS-000009' } });
    },
  }),
}));
vi.mock('../../client/lib/itam/permissions.js', () => ({
  useCurrentUserId: () => 'mia',
}));
vi.mock('../../client/pages/itam/disposals/triage.js', () => ({
  DisposalTriage: () => null,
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
    onChange,
  }: {
    id: string;
    value: string | null;
    onChange: (value: string | null) => void;
  }) => (
    <input
      aria-label={id}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value || null)}
    />
  ),
}));

beforeEach(() => {
  state.calls = [];
  state.failSubmit = true;
});

it('submits the draft it created when trying again after a failed submission', async () => {
  const onCreated = vi.fn();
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
  const type = (id: string, value: string) =>
    fireEvent.change(screen.getByLabelText(id), { target: { value } });
  type('disposal-description', 'Water damage');
  type('disposal-method', 'lossWriteOff');
  type('disposal-reason', 'lost');
  type('disposal-dataWipe', 'notRequired');
  type('disposal-create-approver', 'boss');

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
