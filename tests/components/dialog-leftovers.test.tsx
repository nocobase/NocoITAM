import { answerApi, renderWithApp } from '@nocobase/app-testing/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ComponentType } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import type { ItamRecord } from '../../client/lib/itam/api.js';
import enUS from '../../client/locales/en-US.js';
import { auditDomain } from '../../client/pages/itam/audits/audit-domain.js';
import { entitlementDomain } from '../../client/pages/itam/entitlements/entitlement-domain.js';
import { stockDomain } from '../../client/pages/itam/stock/stock-domain.js';

// The pickers fetch their own options; what was chosen is what matters here.
vi.mock('../../client/components/itam/reference-select.js', () => ({
  ReferenceSelect: ({
    value,
    onChange,
  }: {
    value: string | null;
    onChange: (value: string | null) => void;
  }) => (
    <>
      <button type='button' onClick={() => onChange('ann')}>
        {value ?? 'nobody'}
      </button>
      <button type='button' onClick={() => onChange('bob')}>
        pick bob
      </button>
    </>
  ),
}));

const refusal = 'The server refused it';
const state: { gates: Record<string, Promise<void> | undefined> } = {
  gates: {},
};

/** A record's actions, on a server that allows everything and saves nothing. */
async function show(
  Actions: ComponentType<{ record: ItamRecord }>,
  record: ItamRecord,
) {
  await renderWithApp(
    <QueryClientProvider client={new QueryClient()}>
      <Actions record={record} />
    </QueryClientProvider>,
    {
      namespace: 'itam',
      namespaces: { itam: enUS },
      fetch: answerApi(async ({ method, path }) => {
        if (path === 'itam/settings/permissions')
          return {
            data: Object.fromEntries(
              [
                'issue',
                'stockIn',
                'update',
                'assignSeat',
                'cancel',
                'count',
                'finish',
              ].map((action) => [action, true]),
            ),
          };
        const person = /people\/(\w+)$/.exec(path)?.[1];
        if (person) {
          await state.gates[person];
          return { data: { id: person, email: `${person}@example.test` } };
        }
        if (method === 'POST')
          return Response.json(
            { error: { code: 'CONFLICT', message: refusal } },
            { status: 409 },
          );
        return { data: [] };
      }),
    },
  );
}
const button = (name: string, within_: HTMLElement = document.body) =>
  within(within_).getByRole('button', { name });
const open = async (name: string): Promise<HTMLElement> => {
  fireEvent.click(await screen.findByRole('button', { name }));
  return screen.findByRole('dialog');
};
/** Cancels, discarding what was typed where the dialog asks. */
const cancel = async (dialog: HTMLElement) => {
  fireEvent.click(button(enUS.actions.cancel, dialog));
  const question = screen.queryByRole('alertdialog');
  if (question) fireEvent.click(button('Discard', question));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};
const type = (dialog: HTMLElement, name: string | RegExp, value: string) =>
  fireEvent.change(within(dialog).getByRole('textbox', { name }), {
    target: { value },
  });

beforeEach(() => {
  state.gates = {};
});

it('opens a stock dialog empty after another was filled in, refused and cancelled', async () => {
  await show(stockDomain('accessory').Actions!, {
    id: 's1',
    name: 'Mouse',
    totalQuantity: 9,
    usedQuantity: 0,
  });
  let dialog = await open(enUS.stock.issue);
  fireEvent.click(button('nobody', dialog));
  fireEvent.change(within(dialog).getByRole('spinbutton'), {
    target: { value: '4' },
  });
  type(dialog, enUS.fields.notes, 'For the new desk');
  fireEvent.click(button(enUS.stock.issue, dialog));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(refusal);
  await cancel(dialog);
  dialog = await open(enUS.stock.stockIn);
  expect(within(dialog).queryByRole('alert')).toBeNull();
  expect(within(dialog).getByRole('spinbutton')).toHaveValue(1);
  expect(
    within(dialog).getByRole('textbox', { name: enUS.fields.notes }),
  ).toHaveValue('');
  await cancel(dialog);
  dialog = await open(enUS.stock.issue);
  expect(button('nobody', dialog)).toBeVisible();
});

it('opens the seat dialog empty, and fills in only the email of the person now chosen', async () => {
  let answer = (): void => undefined;
  state.gates.ann = new Promise((resolve) => {
    answer = resolve;
  });
  await show(entitlementDomain.Actions!, {
    id: 'e1',
    kind: 'subscription',
    licensingModel: 'perUser',
    seatCount: 5,
    assignedCount: 1,
  });
  let dialog = await open(enUS.entitlements.assignSeat);
  const account = () =>
    within(dialog).getByRole('textbox', { name: enUS.fields.account });
  fireEvent.click(button('nobody', dialog));
  fireEvent.click(button('pick bob', dialog));
  await waitFor(() => expect(account()).toHaveValue('bob@example.test'));
  // Ann's answer comes after Bob was chosen: it is Bob's seat.
  await act(async () => {
    answer();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(account()).toHaveValue('bob@example.test');
  type(dialog, enUS.entitlements.seatKey, 'KEY-1');
  await cancel(dialog);
  dialog = await open(enUS.entitlements.assignSeat);
  expect(button('nobody', dialog)).toBeVisible();
  expect(account()).toHaveValue('');
  expect(
    within(dialog).getByRole('textbox', { name: enUS.entitlements.seatKey }),
  ).toHaveValue('');
  await cancel(dialog);
  // The seat count's own dialog too.
  dialog = await open(enUS.entitlements.adjustSeats);
  fireEvent.change(within(dialog).getByRole('spinbutton'), {
    target: { value: '3' },
  });
  type(dialog, enUS.fields.notes, 'Bought by card');
  await cancel(dialog);
  dialog = await open(enUS.entitlements.adjustSeats);
  expect(within(dialog).getByRole('spinbutton')).toHaveValue(1);
  expect(
    within(dialog).getByRole('textbox', { name: enUS.fields.notes }),
  ).toHaveValue('');
});

it('leaves neither the reason nor the error of a cancelled stocktake dialog behind', async () => {
  await show(auditDomain.Actions!, {
    id: 'a1',
    status: 'inProgress',
    expectedCount: 1,
    countedCount: 0,
  });
  let dialog = await open(enUS.audits.cancel);
  type(dialog, /Reason/, 'Wrong floor');
  fireEvent.click(button(enUS.audits.cancel, dialog));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(refusal);
  await cancel(dialog);
  expect(screen.queryByText(refusal)).toBeNull();
  dialog = await open(enUS.audits.cancel);
  expect(within(dialog).getByRole('textbox')).toHaveValue('');
  expect(within(dialog).queryByRole('alert')).toBeNull();
});
