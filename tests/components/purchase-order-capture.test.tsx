import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { PurchaseOrderCreateDialog } from '../../client/pages/itam/procurement/create-dialog.js';

const state = vi.hoisted(() => ({
  toast: vi.fn(),
  available: true,
  asked: [] as {
    task: string;
    material: string;
    context: Record<string, unknown>;
    instruction?: string;
  }[],
  requests: [] as { path: string; json?: unknown }[],
  // The unmatched picker's starting search: the first wording that found a
  // record, or '' when none did (2026-10-26).
  pickerStart: 'Testbook Pro 14 T4' as string | undefined,
  // What the check cannot place, per reading.
  unmatched: 'Testbook Pro 14 (T4)',
}));

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    i18n: { language: 'en-US' },
    t: (key: string, options?: { count?: number; name?: string }) =>
      options?.count !== undefined
        ? `${key}:${options.count}`
        : options?.name !== undefined
          ? `${key}:${options.name}`
          : key,
  }),
}));
vi.mock('@nocobase/app-client', () => ({
  useOverlayBackDismiss: () => ({}),
  useToaster: () => ({ show: state.toast }),
  useService: () => ({
    repository: () => ({
      uploadOne: async () => ({ record: { id: 'quote' } }),
    }),
  }),
  // Unique enough for the row keys and message ids these tests create.
  createUuid: () => Math.random().toString(36).slice(2),
}));
vi.mock('@nocobase/app-plugin-file/client', () => ({
  clientFileRepositoryManagerToken: Symbol('files'),
}));
vi.mock('../../client/lib/itam/api.js', () => ({
  useApi: () => ({
    request: (input: { path: string; json?: unknown }) => {
      state.requests.push(input);
      if (input.path.endsWith('/document-text'))
        return Promise.resolve({ data: { text: 'Testbook quote' } });
      if (input.path === 'itam/purchase-orders')
        return Promise.resolve({ data: { id: 'draft' } });
      if (input.path === 'itam/attachments/purchaseOrders/draft')
        return Promise.reject(new Error('File unavailable'));
      return Promise.resolve({
        data: input.path.endsWith('capture/match')
          ? {
              values: {
                reason: 'newHire',
                description: 'Three laptops for the lab',
                vendorId: 'v1',
              },
              lines: [
                {
                  itemType: 'device',
                  modelId: 'm1',
                  softwareProductId: null,
                  quantity: 3,
                  unitPrice: 1999,
                  uncertain: true,
                  description: 'Testbook',
                },
              ],
              unmatched: [
                {
                  description: state.unmatched,
                  partCode: null,
                  quantity: 10,
                  unitPrice: null,
                  source: null,
                },
              ],
              unplaced: { departmentId: 'Moon Base' },
              uncertain: ['vendorId'],
            }
          : {},
      });
    },
  }),
  apiErrorBody: () => undefined,
  listQueryParams: (query: unknown) => query,
  useItamList: () => ({ data: { data: [] } }),
  useItamMutations: () => ({
    create: { mutateAsync: vi.fn(), reset: vi.fn(), isPending: false },
  }),
  useItamSettings: () => ({ data: { general: { currency: 'CNY' } } }),
}));
vi.mock('../../client/lib/itam/references.js', () => ({
  referencePath: (collection: string) => `itam/master/${collection}`,
  useReferenceNames: () => ({}),
}));
vi.mock('../../client/lib/itam/ai-chat.js', () => ({
  useItamAi: () => ({ available: state.available }),
  useFormAi: () => ({ available: state.available }),
  // The model on the server, one call per reading (`POST /itam/ai/read`).
  useAiReading: () => (input: (typeof state.asked)[number]) => {
    state.asked.push(input);
    return Promise.resolve({
      reading: {
        reason: 'newHire',
        vendorName: 'Northwind',
        surprise: 'dropped',
        lines: [{ description: 'Testbook', quantity: 3 }],
      },
      said: 'Filled one line; check the vendor.',
    });
  },
}));
vi.mock('../../client/components/itam/reference-select.js', () => ({
  // A picker that picks: the unmatched rows' pickers are found by their
  // placeholder, and choosing hands back a model of the books.
  ReferenceSelect: ({
    id,
    value,
    placeholder,
    initialSearch,
    onChange,
    onCreate,
  }: {
    id?: string;
    value: string | null;
    placeholder?: string;
    initialSearch?: string;
    onChange: (value: string | null) => void;
    onCreate?: (search: string) => void;
  }) => (
    <span data-testid={id}>
      <button
        type='button'
        data-search={initialSearch}
        onClick={() => onChange('m2')}
      >
        {value ?? placeholder ?? 'reference'}
      </button>
      {onCreate ? <span>create offered</span> : null}
    </span>
  ),
}));
// Creating a model is the master data's own form, tested on its page.
vi.mock('../../client/components/itam/quick-create-dialog.js', () => ({
  QuickCreateDialog: () => null,
}));
vi.mock('../../client/lib/itam/permissions.js', () => ({
  useCollectionPermissions: () => ({ create: true }),
  useCurrentUserId: () => 'mia',
}));
vi.mock('@tanstack/react-query', () => ({
  // The unmatched pickers' starting search.
  useQuery: () => ({ data: state.pickerStart }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: ({
    mutationFn,
  }: {
    mutationFn: (submit: boolean) => Promise<unknown>;
  }) => ({
    mutate: mutationFn,
    reset: vi.fn(),
    isPending: false,
    error: undefined,
  }),
}));

beforeEach(() => {
  state.available = true;
  state.asked = [];
  state.requests = [];
  state.pickerStart = 'Testbook Pro 14 T4';
  state.unmatched = 'Testbook Pro 14 (T4)';
});

const dialog = () => (
  <PurchaseOrderCreateDialog open onOpenChange={vi.fn()} onCreated={vi.fn()} />
);

it('opens on AI 整理 and fills the form from what the model read', async () => {
  render(dialog());
  expect(
    screen.getByRole('tab', { name: 'procurement.capture.aiTab' }),
  ).toHaveAttribute('aria-selected', 'true');
  // Nothing to save before the form is filled, and no footer at all: the
  // corner's close button closes it.
  expect(screen.queryByRole('button', { name: 'actions.cancel' })).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'procurement.saveDraft' }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'procurement.submit' }),
  ).toBeNull();
  fireEvent.change(
    screen.getByRole('textbox', { name: 'procurement.capture.material' }),
    { target: { value: 'Three Testbooks for the lab from Northwind' } },
  );
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'procurement.capture.organise' }),
    );
  });
  // The material goes to the model on the server, with the form's own
  // fields (2026-10-29) and the form as it stands.
  expect(state.asked).toHaveLength(1);
  expect(state.asked[0]).toMatchObject({
    task: 'purchaseOrder',
    material: 'Three Testbooks for the lab from Northwind',
  });
  expect(state.asked[0]!.context).toHaveProperty('fields');
  // The reason field carries its options, as the form offers them.
  expect(
    (
      state.asked[0]!.context.fields as {
        key: string;
        options?: unknown[];
      }[]
    ).find((field) => field.key === 'reason')?.options,
  ).toHaveLength(6);
  expect(state.asked[0]!.context).toHaveProperty('form');
  // Only what the endpoint's strict schema knows is sent to the check.
  const sent = state.requests.find((request) =>
    request.path.endsWith('capture/match'),
  );
  expect(sent?.json).not.toHaveProperty('surprise');
  expect(screen.getByText('Filled one line; check the vendor.')).toBeVisible();

  expect(
    screen.getByRole('tab', { name: 'procurement.capture.formTab' }),
  ).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByDisplayValue('Three laptops for the lab')).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'procurement.saveDraft' }),
  ).toBeVisible();
  // The vendor and the line the assistant was not sure of; what the mark
  // means is its tooltip, not a sentence above the form.
  expect(screen.getAllByText('procurement.capture.check')).toHaveLength(2);
  expect(screen.queryByText('procurement.capture.reviewHint')).toBeNull();
  expect(screen.getByText('procurement.capture.unmatched:1')).toBeVisible();
  expect(screen.getByText(/Testbook Pro 14 \(T4\) × 10/)).toBeVisible();
  expect(
    screen.getByText('procurement.capture.departmentNotFound:Moon Base'),
  ).toBeVisible();

  // The row the books did not hold is placed from its own picker, which
  // starts at the document's wording when a model is found by it.
  expect(screen.getByText(/procurement\.linesTotal:1\b/)).toBeVisible();
  const picker = screen
    .getAllByRole('button', { name: 'procurement.selectModel' })
    .find((button) => button.dataset.search === 'Testbook Pro 14 T4');
  expect(picker).toBeDefined();
  await act(async () => {
    fireEvent.click(picker!);
    await Promise.resolve();
  });
  const placed = state.requests.filter((request) =>
    request.path.endsWith('capture/match'),
  );
  expect(placed.at(-1)?.json).toMatchObject({
    lines: [
      { modelId: 'm2', description: 'Testbook Pro 14 (T4)', quantity: 10 },
    ],
  });
  expect(screen.getByText(/procurement\.linesTotal:2\b/)).toBeVisible();
  expect(screen.queryByText('procurement.capture.unmatched:1')).toBeNull();

  // 调整 asks again with the request, the material still attached.
  fireEvent.change(
    screen.getByRole('textbox', { name: 'procurement.capture.adjust' }),
    { target: { value: 'make it 5' } },
  );
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'procurement.capture.adjust' }),
    );
  });
  expect(state.asked).toHaveLength(2);
  expect(state.asked[1]).toMatchObject({
    material: 'Three Testbooks for the lab from Northwind',
    instruction: 'make it 5',
  });
});

it('is the plain form when the assistant is not available', () => {
  state.available = false;
  render(dialog());
  expect(screen.queryByRole('tab')).toBeNull();
  expect(
    screen.queryByRole('textbox', { name: 'procurement.capture.material' }),
  ).toBeNull();
  expect(screen.getByText('fields.poReason')).toBeVisible();
  // 供应商 and 币种, then 说明 across the full width above the lines, and
  // 审批人 at the bottom.
  const labels = [...document.querySelectorAll('label')].map(
    (label) => label.textContent ?? '',
  );
  const at = (key: string) =>
    labels.findIndex((label) => label.startsWith(key));
  expect(at('fields.vendor')).toBeGreaterThan(-1);
  expect(at('fields.currency')).toBe(at('fields.vendor') + 1);
  expect(at('fields.description')).toBe(at('fields.currency') + 1);
  expect(at('procurement.approver')).toBe(labels.length - 1);
  // Rows add rows; the header button is only for an empty list.
  expect(
    screen.queryByRole('button', { name: 'procurement.addLine' }),
  ).toBeNull();
});

// When no wording of the line finds a record, its picker opens on the whole
// list rather than on a search that only offers to create one (2026-10-26).
it('opens an unmatched line’s picker on the whole list when nothing is found', async () => {
  state.pickerStart = '';
  render(dialog());
  fireEvent.change(
    screen.getByRole('textbox', { name: 'procurement.capture.material' }),
    { target: { value: 'Three Testbooks for the lab from Northwind' } },
  );
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'procurement.capture.organise' }),
    );
    await Promise.resolve();
  });
  const pickers = await screen.findAllByRole('button', {
    name: 'procurement.selectModel',
  });
  expect(pickers.some((button) => button.dataset.search === '')).toBe(true);
  expect(
    pickers.some((button) => button.dataset.search === 'Testbook Pro 14 T4'),
  ).toBe(false);
});

it('lists only the new reading’s unplaced lines when the material is read again', async () => {
  // An earlier paste's lines stayed listed under the next one (2026-10-28).
  render(dialog());
  const organise = async (material: string) => {
    fireEvent.click(
      screen.getByRole('tab', { name: 'procurement.capture.aiTab' }),
    );
    fireEvent.change(
      screen.getByRole('textbox', { name: 'procurement.capture.material' }),
      { target: { value: material } },
    );
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'procurement.capture.organise' }),
      );
    });
  };
  await organise('Ten Testbook T4s');
  expect(screen.getByText(/Testbook Pro 14 \(T4\) × 10/)).toBeVisible();
  state.unmatched = 'Test Painter';
  await organise('Test Painter for the design team');
  expect(screen.getByText('procurement.capture.unmatched:1')).toBeVisible();
  expect(screen.getByText(/Test Painter × 10/)).toBeVisible();
  expect(screen.queryByText(/Testbook Pro 14 \(T4\) × 10/)).toBeNull();
});

it('starts the owner at whoever files the order', () => {
  // As a disposal does (2026-10-29).
  state.available = false;
  render(dialog());
  expect(screen.getByTestId('po-ownerId')).toHaveTextContent('mia');
});

it('takes a document dropped on the material as its upload', () => {
  // Dragging a quote in did nothing (2026-10-30).
  render(dialog());
  const material = screen.getByRole('textbox', {
    name: 'procurement.capture.material',
  });
  const quote = new File(['Testbook Pro 14 x 3'], 'quote.xlsx');
  // A drag of text is the text box's own, not an upload.
  fireEvent.drop(material, {
    dataTransfer: { types: ['text/plain'], files: [] },
  });
  expect(screen.queryByText('quote.xlsx')).toBeNull();
  fireEvent.dragEnter(material, {
    dataTransfer: { types: ['Files'], files: [quote] },
  });
  fireEvent.drop(material, {
    dataTransfer: { types: ['Files'], files: [quote] },
  });
  expect(screen.getByText('quote.xlsx')).toBeVisible();
  // A picture is refused before it is uploaded: the server reads text only.
  fireEvent.click(
    screen.getByRole('button', { name: 'procurement.capture.removeFile' }),
  );
  const photo = new File(['png'], 'photo.png', { type: 'image/png' });
  fireEvent.drop(material, {
    dataTransfer: { types: ['Files'], files: [photo] },
  });
  expect(screen.queryByText('photo.png')).toBeNull();
  expect(screen.getByText('procurement.capture.unreadable')).toBeVisible();
  fireEvent.drop(material, {
    dataTransfer: { types: ['Files'], files: [quote] },
  });
  expect(screen.queryByText('procurement.capture.unreadable')).toBeNull();
  expect(screen.getByText('quote.xlsx')).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'procurement.capture.organise' }),
  ).toBeEnabled();
});

it('warns the buyer to upload the quote again and keeps the draft lines if linking fails', async () => {
  const { baseElement } = render(dialog());
  const file = baseElement.querySelector('input[type=file]')!;
  fireEvent.change(file, {
    target: {
      files: [new File(['quote'], 'quote.txt', { type: 'text/plain' })],
    },
  });
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'procurement.capture.organise' }),
    );
  });
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'procurement.saveDraft' }),
    );
  });
  expect(state.toast).toHaveBeenCalledWith({
    type: 'warning',
    title: 'procurement.capture.attachFailed',
  });
  expect(state.requests.at(-1)?.path).toBe('itam/purchase-orders/draft/lines');
});
