import { answerApi, renderWithApp } from '@nocobase/app-testing/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { expect, it, vi } from 'vitest';

import { DeviceReturnDialog } from '../../client/components/itam/device-return-dialog.js';
import { RepairCompleteDialog } from '../../client/components/itam/repair-complete.js';
import {
  QuoteAdvice,
  RepairQuoteDialog,
} from '../../client/components/itam/repair-quote.js';
import enUS from '../../client/locales/en-US.js';

vi.mock('@nocobase/app-client', async (original) => ({
  ...(await original<object>()),
  // The files' store, which nothing here uploads to.
  useService: () => ({}),
}));
// The picker fetches its own options; choosing one is what matters here.
vi.mock('../../client/components/itam/reference-select.js', () => ({
  ReferenceSelect: ({ onChange }: { onChange: (value: string) => void }) => (
    <button type='button' onClick={() => onChange('loc1')}>
      pick a place
    </button>
  ),
}));
vi.mock('../../client/lib/itam/ai-chat.js', () => ({
  useFormAi: () => ({ available: true }),
  useAiReading: () => () => Promise.reject(new Error('not asked here')),
}));

const repair = { id: 'r1', deviceId: 'd1', currency: 'USD', quoteAmount: 80 };

const show = (dialog: ReactElement) =>
  renderWithApp(
    <QueryClientProvider client={new QueryClient()}>
      {dialog}
    </QueryClientProvider>,
    {
      namespace: 'itam',
      namespaces: { itam: enUS },
      fetch: answerApi(({ path }) =>
        path === 'itam/settings'
          ? { data: { general: { currency: 'USD' } } }
          : { data: [], total: 0 },
      ),
    },
  );
const pick = async (name: string | RegExp, option: string | RegExp) => {
  const box = screen.getByRole('combobox', { name });
  fireEvent.pointerDown(box);
  fireEvent.click(box);
  const item = await screen.findByRole('option', { name: option });
  fireEvent.pointerDown(item, { pointerType: 'mouse' });
  fireEvent.click(item);
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
};
const cancel = () =>
  fireEvent.click(screen.getByRole('button', { name: enUS.actions.cancel }));
/** Dropped on the box, which no native field shows. */
const dropFile = () => {
  const box = within(screen.getByRole('dialog')).getAllByRole('textbox')[0]!;
  const dataTransfer = {
    types: ['Files'],
    files: [new File(['x'], 'report.pdf')],
  };
  fireEvent.dragEnter(box, { dataTransfer });
  fireEvent.drop(box, { dataTransfer });
};
const pickPlace = () => {
  const picker = screen.getByRole('button', { name: 'pick a place' });
  fireEvent.pointerDown(picker);
  fireEvent.click(picker);
};

it.each([
  [
    'a returned device’s place',
    (onClose: () => void) => (
      <DeviceReturnDialog
        currentLocationId={null}
        busy={false}
        error={undefined}
        onClose={onClose}
        onConfirm={() => undefined}
      />
    ),
    pickPlace,
  ],
  [
    'a returned device’s status',
    (onClose: () => void) => (
      <DeviceReturnDialog
        currentLocationId={null}
        busy={false}
        error={undefined}
        onClose={onClose}
        onConfirm={() => undefined}
      />
    ),
    () =>
      pick(
        enUS.deviceActions.return.nextStatus,
        enUS.enums.deviceStatus.inRepair,
      ),
  ],
  [
    'a finished repair’s result',
    (onClose: () => void) => (
      <RepairCompleteDialog repair={repair} onClose={onClose} />
    ),
    () => pick(enUS.fields.repairResult, enUS.enums.repairResult.replaced),
  ],
  [
    'a finished repair’s document',
    (onClose: () => void) => (
      <RepairCompleteDialog repair={repair} onClose={onClose} />
    ),
    dropFile,
  ],
  [
    'a quote’s currency',
    (onClose: () => void) => (
      <RepairQuoteDialog repair={repair} onClose={onClose} />
    ),
    () => pick(enUS.fields.currency, 'EUR'),
  ],
  [
    'a quote’s document',
    (onClose: () => void) => (
      <RepairQuoteDialog repair={repair} onClose={onClose} />
    ),
    dropFile,
  ],
])('asks before %s chosen alone is lost', async (_what, dialog, choose) => {
  const onClose = vi.fn();
  await show(dialog(onClose));
  await choose();
  cancel();
  expect(await screen.findByRole('alertdialog')).toHaveTextContent(
    'Discard changes?',
  );
  expect(onClose).not.toHaveBeenCalled();
});

it('closes an untouched repair dialog without asking', async () => {
  const onClose = vi.fn();
  await show(<RepairCompleteDialog repair={repair} onClose={onClose} />);
  fireEvent.pointerDown(screen.getByRole('dialog'));
  cancel();
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('alertdialog')).toBeNull();
});
