import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

import { disposalDomain } from '../../client/pages/itam/disposals/disposal-domain.js';

const state = vi.hoisted(() => ({
  executed: [] as unknown[],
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
  useQuery: () => ({ data: [] }),
  useMutation: () => ({
    mutate: (input: unknown) => state.executed.push(input),
    reset: () => undefined,
    isPending: false,
    error: undefined,
  }),
}));
vi.mock('../../client/lib/itam/api.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../client/lib/itam/api.js')>()),
  useApi: () => ({ request: () => Promise.resolve({ data: [] }) }),
}));
vi.mock('../../client/lib/itam/permissions.js', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../client/lib/itam/permissions.js')
  >()),
  useCollectionPermissions: () => ({ execute: true }),
  useCurrentUserId: () => 'mia',
}));
vi.mock('../../client/components/itam/confirm-dialog.js', () => ({
  ConfirmDialog: ({
    open,
    title,
    children,
    onConfirm,
  }: {
    open: boolean;
    title: string;
    children: ReactNode;
    onConfirm: () => void;
  }) =>
    open ? (
      <div role='dialog' aria-label={title}>
        {children}
        <button type='button' onClick={onConfirm}>
          confirm
        </button>
      </div>
    ) : null,
}));
vi.mock('../../client/components/itam/ai/document-reading.js', () => ({
  DocumentReading: () => null,
}));
vi.mock('../../client/components/itam/recipient-input.js', () => ({
  RecipientInput: ({ name }: { name: string }) => (
    <output aria-label='recipient'>{name}</output>
  ),
}));
vi.mock('../../client/components/itam/field-input.js', () => ({
  FieldInput: ({ id, value }: { id: string; value: unknown }) => (
    <output aria-label={id}>{JSON.stringify(value)}</output>
  ),
}));

const Actions = disposalDomain.Actions!;
const approved = {
  id: 'dsp-1',
  status: 'approved',
  ownerId: 'mia',
  recipientName: 'Green Recycling',
  recipientVendorId: null,
  dataWipe: 'notRequired',
  wipeMethod: null,
};

// The recipient and the data wipe of an approved disposal can be changed in
// place on its page; carrying it out then confirms those answers, not the
// ones the page opened with.
it('opens the execution on the disposal as it is now', () => {
  const { rerender } = render(<Actions record={approved} />);
  rerender(
    <Actions
      record={{
        ...approved,
        recipientName: 'City Recycling',
        dataWipe: 'wiped',
        wipeMethod: 'erase',
      }}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'disposals.execute' }));
  expect(screen.getByLabelText('recipient')).toHaveTextContent(
    'City Recycling',
  );
  expect(screen.getByLabelText('execute-dataWipe')).toHaveTextContent(
    JSON.stringify({ value: 'wiped', dependent: 'erase' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'confirm' }));
  expect(state.executed).toEqual([
    {
      operation: 'execute',
      body: expect.objectContaining({
        recipientName: 'City Recycling',
        dataWipe: 'wiped',
        wipeMethod: 'erase',
        executedById: 'mia',
      }),
    },
  ]);
});
