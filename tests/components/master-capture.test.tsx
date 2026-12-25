import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { MasterCreateDialog } from '../../client/components/itam/master-create-dialog.js';

const state = vi.hoisted(() => ({
  available: true,
  asked: [] as {
    task: string;
    material: string;
    context: Record<string, unknown>;
    instruction?: string;
  }[],
  answer: {
    reading: { name: 'OptiPlex 7010 SFF' } as Record<string, unknown> | null,
    said: 'No EOL date published; check the code.',
  },
  requests: [] as { path: string; json?: unknown }[],
  created: [] as unknown[],
  updated: [] as unknown[],
  /** A task's own answer, over `answer`. */
  // The model's category, with the extended fields its template asks for.
  category: undefined as Record<string, unknown> | undefined,
  answers: {} as Record<
    string,
    { reading: Record<string, unknown> | null; said: string }
  >,
}));

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { name?: string }) =>
      options?.name !== undefined ? `${key}:${options.name}` : key,
  }),
}));
vi.mock('@nocobase/app-client', () => ({
  useOverlayBackDismiss: () => ({}),
  resolveAppUrl: (path: string) => `/main${path}`,
  // Unique enough for the row keys and message ids these tests create.
  createUuid: () => Math.random().toString(36).slice(2),
}));
vi.mock('../../client/lib/itam/api.js', () => ({
  apiErrorBody: () => undefined,
  masterDataPath: (collection: string) => `itam/master/${collection}`,
  useApi: () => ({
    request: (input: { path: string; json?: unknown }) => {
      state.requests.push(input);
      return Promise.resolve({
        data: {
          values: {
            name: 'OptiPlex 7010 SFF',
            code: 'OPT7010SFF',
            categoryId: 'cat-desktop',
            warrantyMonths: 36,
          },
          manufacturerName: 'Dell Technologies',
          duplicates: [{ id: 'm9', name: 'OptiPlex 7010' }],
          similar: [{ id: 'm8', name: 'OptiPlex 7010 Tower' }],
          uncertain: ['code'],
          sources: [
            { title: 'Dell spec sheet', url: 'https://dell.example/7010' },
          ],
        },
      });
    },
  }),
  useItamList: () => ({
    data: {
      data: [
        { id: 'cat-desktop', name: 'Desktop', appliesTo: 'device' },
        { id: 'cat-saas', name: 'SaaS', appliesTo: 'entitlement' },
      ],
    },
    isSuccess: true,
  }),
  useItamRecord: () => ({ data: state.category, isSuccess: true }),
  useItamMutations: () => ({
    create: {
      mutateAsync: (values: unknown) => {
        state.created.push(values);
        return Promise.resolve({ id: 'new' });
      },
      reset: vi.fn(),
      isPending: false,
      error: undefined,
    },
    update: {
      mutateAsync: (input: unknown) => {
        state.updated.push(input);
        return Promise.resolve({ id: 'm9' });
      },
      reset: vi.fn(),
      isPending: false,
      error: undefined,
    },
  }),
}));
vi.mock('../../client/lib/itam/references.js', () => ({
  referencePath: (collection: string) => `itam/master/${collection}`,
  useReferenceNames: () => ({
    manufacturers: new Map([['mfr-dell', 'Dell']]),
  }),
}));
vi.mock('../../client/lib/itam/permissions.js', () => ({
  useCollectionPermissions: () => ({ create: true, update: true }),
}));
vi.mock('../../client/lib/itam/ai-chat.js', () => ({
  useItamAi: () => ({ available: state.available }),
  useFormAi: () => ({ available: state.available }),
  // The model on the server, one call per reading (`POST /itam/ai/read`).
  useAiReading:
    () =>
    (input: (typeof state.asked)[number]): Promise<typeof state.answer> => {
      state.asked.push(input);
      return Promise.resolve(state.answers[input.task] ?? state.answer);
    },
}));
// Whether the web can be searched (a DeepSeek model service): not here.
vi.mock('../../client/lib/itam/ai.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../client/lib/itam/ai.js')>()),
  useAiStatus: () => ({
    data: { available: state.available, model: null, webSearch: false },
  }),
}));
vi.mock('../../client/components/itam/field-input.js', () => ({
  // A plain input per field, so the filled values can be read.
  FieldInput: ({
    id,
    value,
    onChange,
  }: {
    id: string;
    value: unknown;
    onChange: (value: unknown) => void;
  }) => (
    <input
      id={id}
      aria-label={id}
      value={value === null || value === undefined ? '' : String(value)}
      // Emptied, as the real inputs answer it.
      onChange={(event) => onChange(event.target.value || null)}
    />
  ),
}));

beforeEach(() => {
  state.available = true;
  state.asked = [];
  state.answer = {
    reading: { name: 'OptiPlex 7010 SFF' },
    said: 'No EOL date published; check the code.',
  };
  state.requests = [];
  state.category = undefined;
  state.created = [];
  state.updated = [];
  state.answers = {};
});

const dialog = (initial?: Record<string, unknown>) => (
  <MasterCreateDialog
    collection='models'
    open
    initial={initial}
    onOpenChange={vi.fn()}
    onCreated={vi.fn()}
  />
);

it('reads a model and fills the form for checking', async () => {
  // From a purchase line, the material starts at its name and part code.
  render(dialog({ name: 'Dell OptiPlex 7010', code: 'OPT7010SFF' }));
  expect(
    screen.getByRole('tab', { name: 'procurement.capture.aiTab' }),
  ).toHaveAttribute('aria-selected', 'true');
  // Nothing to save before the form is filled, and no footer at all: the
  // corner's close button closes it.
  expect(screen.queryByRole('button', { name: 'actions.create' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'actions.cancel' })).toBeNull();
  expect(
    screen.getByRole('textbox', { name: 'masterCapture.material' }),
  ).toHaveValue('Dell OptiPlex 7010 OPT7010SFF');
  // The gateway does not search the web, and the dialog says so.
  expect(screen.getByText('masterCapture.cannotSearch')).toBeVisible();
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'procurement.capture.organise' }),
    );
  });
  // One reading on the server, given the categories a model may take.
  expect(state.asked).toHaveLength(1);
  expect(state.asked[0]).toMatchObject({
    task: 'model',
    material: 'Dell OptiPlex 7010 OPT7010SFF',
  });
  expect(state.asked[0]!.context.categories).toEqual([
    expect.objectContaining({ id: 'cat-desktop' }),
  ]);
  // The reading goes through the server's check before the form takes it.
  expect(state.requests[0]).toMatchObject({
    path: 'itam/master/models/capture/match',
    json: { name: 'OptiPlex 7010 SFF' },
  });
  expect(
    screen.getByText('No EOL date published; check the code.'),
  ).toBeVisible();

  expect(
    screen.getByRole('tab', { name: 'procurement.capture.formTab' }),
  ).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByLabelText('form-name')).toHaveValue('OptiPlex 7010 SFF');
  expect(screen.getByLabelText('form-warrantyMonths')).toHaveValue('36');
  // What it was not sure of, a maker the books lack and a model they
  // already hold. Beside the field; what it means is the mark's tooltip.
  expect(screen.getAllByText('procurement.capture.check')).toHaveLength(1);
  expect(screen.queryByText('procurement.capture.reviewHint')).toBeNull();
  expect(
    screen.getByText('masterCapture.manufacturerNotFound:Dell Technologies'),
  ).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'manufacturers.new' }),
  ).toBeVisible();
  expect(screen.getByRole('link', { name: 'OptiPlex 7010' })).toHaveAttribute(
    'href',
    '/main/models/m9',
  );
  // Another wording of the same maker's model, said apart from an exact one.
  expect(screen.getByText('masterCapture.similar.models')).toBeVisible();
  expect(
    screen.getByRole('link', { name: 'OptiPlex 7010 Tower' }),
  ).toHaveAttribute('href', '/main/models/m8');

  // Changing the uncertain value is the check.
  fireEvent.change(screen.getByLabelText('form-code'), {
    target: { value: 'OPT7010-SFF' },
  });
  expect(screen.queryByText('procurement.capture.check')).toBeNull();

  // An adjustment is a new reading, with the same material.
  fireEvent.change(
    screen.getByRole('textbox', { name: 'procurement.capture.adjust' }),
    { target: { value: 'It is the tower version' } },
  );
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'procurement.capture.adjust' }),
    );
  });
  expect(state.asked).toHaveLength(2);
  expect(state.asked[1]).toMatchObject({
    material: 'Dell OptiPlex 7010 OPT7010SFF',
    instruction: 'It is the tower version',
  });
});

it('is the plain form without the assistant', () => {
  state.available = false;
  render(dialog());
  expect(screen.queryByRole('tab')).toBeNull();
  expect(screen.getByLabelText('form-name')).toBeVisible();
  expect(screen.getByRole('button', { name: 'actions.create' })).toBeVisible();
});

it('says what the reading said when it filled nothing', async () => {
  state.answer = { reading: null, said: 'Which maker is it?' };
  render(dialog({ name: 'Testbook' }));
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'procurement.capture.organise' }),
    );
  });
  expect(state.requests).toHaveLength(0);
  expect(screen.getByText('Which maker is it?')).toBeVisible();
});

// 完善 (2026-10-21): the record's own form, read as it opens, marked 修改
// where the reading differs, and saved over the record with the AI tag.
it('refines a model on the books in its own form', async () => {
  await act(async () => {
    render(
      <MasterCreateDialog
        collection='models'
        open
        record={{
          id: 'm9',
          name: 'OptiPlex 7010',
          manufacturerId: 'mfr-dell',
          code: 'OLD',
          warrantyMonths: 12,
        }}
        onOpenChange={vi.fn()}
        onCreated={vi.fn()}
      />,
    );
  });
  // Asked once, as it opened: the record checked, not a blank form filled.
  expect(state.asked).toHaveLength(1);
  expect(state.asked[0]).toMatchObject({
    task: 'model',
    material: 'Dell OptiPlex 7010 OLD',
    context: { refine: true, form: expect.objectContaining({ code: 'OLD' }) },
  });
  expect(
    screen.getByText('masterEnrich.title:Dell OptiPlex 7010'),
  ).toBeVisible();
  expect(screen.queryByRole('tab')).toBeNull();
  expect(screen.getByLabelText('form-code')).toHaveValue('OPT7010SFF');
  // Name, code, category (empty before) and warranty differ from the
  // record; each is marked.
  expect(screen.getAllByText('fieldTemplate.changedTag')).toHaveLength(4);
  // Itself is no duplicate; the other record of that name still shows.
  expect(screen.queryByRole('link', { name: 'OptiPlex 7010' })).toBeNull();
  expect(
    screen.getByRole('link', { name: 'OptiPlex 7010 Tower' }),
  ).toBeVisible();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
  });
  expect(state.created).toHaveLength(0);
  expect(state.updated).toEqual([
    {
      id: 'm9',
      input: expect.objectContaining({
        code: 'OPT7010SFF',
        warrantyMonths: 36,
        $origin: 'ai',
      }),
    },
  ]);
});

// A value emptied while refining is saved as emptied (it was dropped, and the
// record kept it), and what stayed as the record had it is not sent again.
it('saves a value emptied while refining a model', async () => {
  await act(async () => {
    render(
      <MasterCreateDialog
        collection='models'
        open
        record={{
          id: 'm9',
          name: 'OptiPlex 7010',
          manufacturerId: 'mfr-dell',
          code: 'OLD',
          warrantyMonths: 12,
        }}
        onOpenChange={vi.fn()}
        onCreated={vi.fn()}
      />,
    );
  });
  fireEvent.change(screen.getByLabelText('form-code'), {
    target: { value: '' },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
  });
  expect(state.updated).toHaveLength(1);
  const { input } = state.updated[0] as { input: Record<string, unknown> };
  expect(input).toMatchObject({ code: null, $origin: 'ai' });
  expect(input).not.toHaveProperty('manufacturerId');
});

// The extended fields are one stored object: emptying the last of them
// saves it empty, and emptying one keeps the others (2026-12-17; before, the
// old values stayed on the record).
const refineWithAttributes = async (attributes: Record<string, unknown>) => {
  state.category = {
    id: 'cat-laptop',
    fieldTemplate: [
      { key: 'cpu', label: 'CPU', type: 'text' },
      { key: 'ram', label: 'RAM', type: 'text' },
    ],
  };
  await act(async () => {
    render(
      <MasterCreateDialog
        collection='models'
        open
        record={{
          id: 'm9',
          name: 'MacBook Pro 14',
          manufacturerId: 'mfr-dell',
          categoryId: 'cat-laptop',
          attributes,
        }}
        onOpenChange={vi.fn()}
        onCreated={vi.fn()}
      />,
    );
  });
};
const saveRefine = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
  });
  expect(state.updated).toHaveLength(1);
  return (state.updated[0] as { input: Record<string, unknown> }).input;
};

it('saves the extended fields empty when the last one is emptied', async () => {
  await refineWithAttributes({ cpu: 'M3' });
  expect(screen.getByLabelText('form-attributes.cpu')).toHaveValue('M3');
  fireEvent.change(screen.getByLabelText('form-attributes.cpu'), {
    target: { value: '' },
  });
  expect(await saveRefine()).toMatchObject({ attributes: {} });
});

it('asks before closing on a change asked for and not sent', async () => {
  const onOpenChange = vi.fn();
  await act(async () => {
    render(
      <MasterCreateDialog
        collection='models'
        open
        record={{
          id: 'm9',
          name: 'OptiPlex 7010 SFF',
          code: 'OPT7010SFF',
          categoryId: 'cat-desktop',
          warrantyMonths: 36,
        }}
        onOpenChange={onOpenChange}
        onCreated={vi.fn()}
      />,
    );
  });
  fireEvent.change(
    screen.getByRole('textbox', { name: 'procurement.capture.adjust' }),
    { target: { value: 'Use the tower' } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'actions.cancel' }));
  expect(
    await screen.findByText('routeOverlay.discardTitle'),
  ).toBeInTheDocument();
  expect(onOpenChange).not.toHaveBeenCalled();
});

it('keeps the other extended fields when one is emptied', async () => {
  await refineWithAttributes({ cpu: 'M3', ram: '16 GB' });
  fireEvent.change(screen.getByLabelText('form-attributes.cpu'), {
    target: { value: '' },
  });
  const input = await saveRefine();
  expect(input.attributes).toEqual({ ram: '16 GB' });
  expect(input).not.toHaveProperty('attributes.cpu');
});

it('sends no extended fields when none of them changed', async () => {
  await refineWithAttributes({ cpu: 'M3', ram: '16 GB' });
  expect(await saveRefine()).not.toHaveProperty('attributes');
});

// A software product has no category fields to wait for: 完善 asks at once
// (it waited for them forever until 2026-10-21). A name that starts with
// its maker is not said twice.
it('refines a software product as it opens', async () => {
  await act(async () => {
    render(
      <MasterCreateDialog
        collection='softwareProducts'
        open
        record={{
          id: 'sp1',
          name: 'Dell Command Update',
          manufacturerId: 'mfr-dell',
          categoryId: 'cat-saas',
        }}
        onOpenChange={vi.fn()}
        onCreated={vi.fn()}
      />,
    );
  });
  expect(state.asked).toHaveLength(1);
  expect(state.asked[0]).toMatchObject({
    task: 'softwareProduct',
    material: 'Dell Command Update',
    context: { refine: true },
  });
});

// 创建制造商 (2026-10-21): the maker the reading named is looked up as the
// dialog opens, and created with what was found.
it('looks a missing maker up before creating it', async () => {
  state.answers.manufacturer = {
    reading: {
      values: {
        name: 'Dell',
        website: 'https://www.dell.com',
        supportUrl: 'https://www.dell.com/support',
      },
      uncertain: ['supportUrl'],
      sources: [{ title: 'Dell', url: 'https://www.dell.com' }],
    },
    said: 'No business support phone published.',
  };
  render(dialog({ name: 'Dell OptiPlex 7010' }));
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'procurement.capture.organise' }),
    );
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'manufacturers.new' }));
  });
  expect(state.asked.at(-1)).toMatchObject({
    task: 'manufacturer',
    material: 'Dell Technologies',
  });
  expect(
    screen.getByText('No business support phone published.'),
  ).toBeVisible();
  const dialogs = screen.getAllByRole('dialog');
  const maker = dialogs.at(-1)!;
  expect(within(maker).getByLabelText('form-website')).toHaveValue(
    'https://www.dell.com',
  );
  await act(async () => {
    fireEvent.click(
      within(maker).getByRole('button', { name: 'actions.create' }),
    );
  });
  expect(state.created.at(-1)).toMatchObject({
    name: 'Dell',
    website: 'https://www.dell.com',
    $origin: 'ai',
  });
});
