import { answerApi, renderWithApp } from '@nocobase/app-testing/client';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ImportExport } from '../../client/components/import-export.js';
import importExport from '../../client/plugin.js';

const fields = [
  { key: 'code', type: 'text', required: true },
  { key: 'categoryId', type: 'reference', reference: 'categories' },
  { key: 'kind', type: 'enum', options: ['good', 'service'] },
  { key: 'active', type: 'boolean' },
];

const fieldLabel = (key: string) => `Field ${key}`;
const valueLabel = (field: string, value: unknown) =>
  field === 'kind'
    ? `Kind ${String(value)}`
    : field === 'active'
      ? value
        ? 'On'
        : 'Off'
      : undefined;

/** Starts an import from the toolbar's one Import / export menu. */
async function chooseImport(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: 'Import / export' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Import CSV' }));
}

/** Answers the import's description and its three steps the way the server does. */
const importApi = (calls: string[], bodies: unknown[]) =>
  answerApi((call) => {
    calls.push(`${call.method} ${call.path}`);
    if (call.method === 'GET') return { data: { fields, match: ['code'] } };
    bodies.push(call.json);
    if (call.path.endsWith('/preview'))
      return {
        data: {
          columns: ['SKU', 'Category'],
          sample: [],
          total: 3,
          fields,
          mapping: { code: 'SKU' },
        },
      };
    const committed = call.path.endsWith('/commit');
    return {
      data: {
        total: 3,
        creates: 1,
        updates: 0,
        errors: 2,
        rows: [
          {
            line: 2,
            status: committed ? 'created' : 'create',
            problems: [],
            values: {},
          },
          {
            line: 3,
            status: 'error',
            problems: [
              {
                code: 'noMatch',
                field: 'categoryId',
                params: { value: 'Nowhere', collection: 'categories' },
                message: 'categoryId: no categories named "Nowhere"',
              },
            ],
            values: {},
          },
          {
            line: 4,
            status: 'error',
            problems: [
              {
                code: 'rejected',
                field: 'kind',
                message: 'Kind is retired',
              },
            ],
            values: {},
          },
        ],
      },
    };
  });

/** Catches the files the component saves. */
const catchDownloads = () => {
  const saved: { blob: Blob; name: string }[] = [];
  let pending: Blob | undefined;
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    pending = blob as Blob;
    return 'blob:file';
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    if (pending) saved.push({ blob: pending, name: this.download });
  });
  return saved;
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ImportExport', () => {
  it('renders nothing the caller may not do', async () => {
    const { container } = await renderWithApp(
      <ImportExport collection='products' canExport={false} />,
      { plugins: [importExport()] },
    );
    expect(container.querySelector('button')).toBeNull();
  });

  it('runs a file through preview, validation and import, in the reader’s language', async () => {
    const calls: string[] = [];
    const bodies: unknown[] = [];
    const onImported = vi.fn();
    const saved = catchDownloads();
    await renderWithApp(
      <ImportExport
        collection='products'
        canImport
        fieldLabel={fieldLabel}
        collectionLabel={(name) => `the ${name}`}
        valueLabel={valueLabel}
        problemLabel={(problem) => `Worded: ${problem.message}`}
        onImported={onImported}
      />,
      { plugins: [importExport()], fetch: importApi(calls, bodies) },
    );
    await chooseImport();
    expect(await screen.findByText('Import the products')).toBeTruthy();

    const input = screen.getByLabelText('CSV file');
    await waitFor(() => expect(input.hasAttribute('disabled')).toBe(false));
    fireEvent.change(input, {
      target: {
        files: [
          new File(
            ['SKU,Category\nA-1,Office\nB-1,Nowhere\nC-1,Office\n'],
            'products.csv',
            { type: 'text/csv' },
          ),
        ],
      },
    });
    expect(await screen.findByText('products.csv · 3 rows')).toBeTruthy();
    expect(screen.getByText('Field code')).toBeTruthy();
    expect(screen.getByText(/matched by the categories name/)).toBeTruthy();
    // What the reader calls the fields and options goes with the file.
    expect(bodies[0]).toMatchObject({
      labels: {
        fields: {
          code: 'Field code',
          categoryId: 'Field categoryId',
          kind: 'Field kind',
          active: 'Field active',
        },
        options: {
          kind: { good: 'Kind good', service: 'Kind service' },
          active: { true: 'On', false: 'Off' },
        },
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Validate' }));
    expect(
      await screen.findByText(
        'Field categoryId: no the categories named "Nowhere"',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Worded: Kind is retired')).toBeTruthy();
    expect(screen.getByText('2 rows with errors')).toBeTruthy();
    // Validated: the next step is the import, not another validation.
    expect(screen.queryByRole('button', { name: 'Validate' })).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'Download error rows' }),
    );
    expect(saved.map((file) => file.name)).toEqual(['products-errors.csv']);
    expect(await saved[0]!.blob.text()).toBe(
      'Line,Problem\n3,"Field categoryId: no the categories named ""Nowhere"""\n4,Worded: Kind is retired\n',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Import 1 record' }));
    expect(await screen.findByText('Import finished.')).toBeTruthy();
    expect(onImported).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([
      'GET importExport/imports/products',
      'POST importExport/imports/products/preview',
      'POST importExport/imports/products/validate',
      'POST importExport/imports/products/commit',
    ]);
  });

  it('writes the export in the reader’s language, with a byte order mark so Excel reads it', async () => {
    const saved = catchDownloads();
    const paths: string[] = [];
    await renderWithApp(
      <ImportExport
        collection='products'
        exportQuery={{ q: '笔记本', status: undefined }}
        fieldLabel={fieldLabel}
        valueLabel={valueLabel}
      />,
      {
        plugins: [importExport()],
        fetch: answerApi((call) => {
          paths.push(
            `${call.path}?${new URLSearchParams(call.query as Record<string, string>)}`,
          );
          return {
            data: {
              fileName: 'products-export',
              truncated: true,
              columns: ['code', 'kind', 'active', 'vendor'],
              rows: [
                { code: 'A-1', kind: 'good', active: true, vendor: '联想' },
                { code: 'A-2', kind: null, active: false, vendor: 'x, "y"' },
                { code: -3, kind: null, active: false, vendor: '=1+1' },
              ],
            },
          };
        }),
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(paths).toEqual([
      `importExport/exports/products?${new URLSearchParams({ q: '笔记本' })}`,
    ]);
    expect(
      await screen.findByText('Only the first 5,000 records were exported.'),
    ).toBeTruthy();
    expect(saved[0]!.name).toBe('products-export.csv');
    const bytes = new Uint8Array(await saved[0]!.blob.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes)).toBe(
      [
        'Field code,Field kind,Field active,Field vendor',
        'A-1,Kind good,On,联想',
        'A-2,,Off,"x, ""y"""',
        "-3,,Off,'=1+1",
        '',
      ].join('\n'),
    );
  });

  it('offers the list’s columns or every field when the list passes its columns', async () => {
    const saved = catchDownloads();
    const columnsAsked: (string | undefined)[] = [];
    await renderWithApp(
      <ImportExport collection='products' columns={['code', 'kind']} />,
      {
        plugins: [importExport()],
        fetch: answerApi((call) => {
          const query = call.query as Record<string, string> | undefined;
          columnsAsked.push(query?.columns);
          return {
            data: { fileName: 'products', columns: ['code'], rows: [] },
          };
        }),
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Visible columns (2)' }),
    );
    await waitFor(() => expect(saved).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'All fields' }),
    );
    await waitFor(() => expect(saved).toHaveLength(2));
    // Every field is the server's default: no columns are asked for.
    expect(columnsAsked).toEqual(['code,kind', undefined]);
  });

  it('offers a document’s lines when the collection exports them', async () => {
    const saved = catchDownloads();
    const asked: unknown[] = [];
    await renderWithApp(<ImportExport collection='orders' lineExport />, {
      plugins: [importExport()],
      fetch: answerApi((call) => {
        asked.push(call.query);
        return {
          data: { fileName: 'orders-lines', columns: ['item'], rows: [] },
        };
      }),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    // No list columns: every field and by line.
    expect(
      (await screen.findAllByRole('menuitem')).map((item) => item.textContent),
    ).toEqual(['All fields', 'By line (one row per line)']);
    fireEvent.click(
      screen.getByRole('menuitem', { name: 'By line (one row per line)' }),
    );
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]!.name).toBe('orders-lines.csv');
    expect(asked).toEqual([{ layout: 'lines' }]);
  });

  it('shows the refusal the server answers, worded by the application', async () => {
    await renderWithApp(
      <ImportExport
        collection='products'
        canImport
        errorMessage={(error) =>
          `Refused: ${error instanceof Error ? error.message : ''}`
        }
      />,
      {
        plugins: [importExport()],
        fetch: answerApi(
          () =>
            new Response(
              JSON.stringify({
                error: {
                  code: 403,
                  status: 'PERMISSION_DENIED',
                  reason: 'FORBIDDEN',
                  domain: 'test',
                  message: 'You may not import products.',
                },
              }),
              { status: 403, headers: { 'content-type': 'application/json' } },
            ),
        ),
      },
    );
    await chooseImport();
    expect(
      await screen.findByText('Refused: You may not import products.'),
    ).toBeTruthy();
    // Without the import's fields there is nothing to read a file by.
    expect(screen.getByLabelText('CSV file').hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('speaks the application’s language', async () => {
    await renderWithApp(<ImportExport collection='products' canImport />, {
      plugins: [importExport()],
      locale: 'zh-CN',
    });
    // One button for both, its menu worded in the reader's language.
    fireEvent.click(screen.getByRole('button', { name: '导入 / 导出' }));
    expect(
      await screen.findByRole('menuitem', { name: '导出 CSV' }),
    ).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: '导入 CSV' })).toBeTruthy();
  });

  describe('choosing files', () => {
    /** A browser file read the test finishes, or fails, when it wants. */
    class HeldReader {
      static reads: HeldReader[] = [];
      result: string | null = null;
      error: DOMException | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      file?: File;
      readAsText(file: File) {
        this.file = file;
        HeldReader.reads.push(this);
      }
      async finish() {
        this.result = await this.file!.text();
        this.onload?.();
      }
      fail() {
        this.error = new DOMException('unreadable', 'NotReadableError');
        this.onerror?.();
      }
    }

    /** A later answer the test gives when it wants. */
    const held = () => {
      let release!: () => void;
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      return { released, release };
    };

    const csvFile = (name: string, header: string) =>
      new File([`${header}\nA-1\n`], name, { type: 'text/csv' });

    /**
     * The import's steps, each column of the file offered and the first one
     * mapped to the code; `wait` holds back the answer to one step.
     */
    const fileApi = (
      bodies: { path: string; json: unknown }[],
      wait: { step?: string; until?: Promise<void> } = {},
    ) =>
      answerApi(async (call) => {
        if (call.method === 'GET') return { data: { fields, match: ['code'] } };
        bodies.push({ path: call.path, json: call.json });
        if (wait.step && call.path.endsWith(`/${wait.step}`)) await wait.until;
        const csv = (call.json as { csv: string }).csv;
        const columns = csv.split('\n')[0]!.split(',');
        if (call.path.endsWith('/preview'))
          return {
            data: {
              columns,
              sample: [],
              total: 1,
              fields,
              mapping: { code: columns[0] },
            },
          };
        return {
          data: {
            total: 1,
            creates: 1,
            updates: 0,
            errors: 0,
            rows: [{ line: 2, status: 'create', problems: [], values: {} }],
          },
        };
      });

    const openWizard = async (fetch: ReturnType<typeof answerApi>) => {
      await renderWithApp(
        <ImportExport
          collection='products'
          canImport
          fieldLabel={fieldLabel}
        />,
        { plugins: [importExport()], fetch },
      );
      await chooseImport();
      const input = await screen.findByLabelText('CSV file');
      await waitFor(() => expect(input.hasAttribute('disabled')).toBe(false));
      return input;
    };

    const choose = (input: HTMLElement, file: File) =>
      fireEvent.change(input, { target: { files: [file] } });

    const drop = (input: HTMLElement, file: File) =>
      fireEvent.drop(input.closest('label')!, {
        dataTransfer: { files: [file] },
      });

    afterEach(() => {
      HeldReader.reads = [];
      vi.unstubAllGlobals();
    });

    it('ignores a pending file reader on close', async () => {
      vi.stubGlobal('FileReader', HeldReader);
      const bodies: { path: string; json: unknown }[] = [];
      const input = await openWizard(fileApi(bodies));
      choose(input, csvFile('pending.csv', 'SKU'));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      await HeldReader.reads[0]!.finish();

      // Wait for a later preview to reach the server before counting requests.
      await chooseImport();
      const next = await screen.findByLabelText('CSV file');
      await waitFor(() => expect(next.hasAttribute('disabled')).toBe(false));
      choose(next, csvFile('new.csv', 'NewSku'));
      await HeldReader.reads[1]!.finish();
      expect(await screen.findByText('new.csv · 1 rows')).toBeTruthy();
      expect(bodies).toHaveLength(1);
      expect(bodies[0]?.json).toMatchObject({ csv: 'NewSku\nA-1\n' });
    });
    it('keeps the preview, mapping and import with the last file chosen when an earlier one is read later', async () => {
      vi.stubGlobal('FileReader', HeldReader);
      const bodies: { path: string; json: unknown }[] = [];
      const input = await openWizard(fileApi(bodies));

      choose(input, csvFile('first.csv', 'FirstSku'));
      choose(input, csvFile('second.csv', 'SecondSku'));
      const [first, second] = HeldReader.reads;
      await second!.finish();
      expect(await screen.findByText('second.csv · 1 rows')).toBeTruthy();
      // The first file answers last, and is no longer the one shown.
      await first!.finish();

      fireEvent.click(screen.getByRole('button', { name: 'Validate' }));
      fireEvent.click(
        await screen.findByRole('button', { name: 'Import 1 record' }),
      );
      expect(await screen.findByText('Import finished.')).toBeTruthy();
      expect(screen.getByText('second.csv · 1 rows')).toBeTruthy();
      const second_ = 'SecondSku\nA-1\n';
      expect(bodies).toEqual([
        {
          path: 'importExport/imports/products/preview',
          json: expect.objectContaining({ csv: second_ }),
        },
        {
          path: 'importExport/imports/products/validate',
          json: expect.objectContaining({
            csv: second_,
            mapping: { code: 'SecondSku' },
          }),
        },
        {
          path: 'importExport/imports/products/commit',
          json: expect.objectContaining({
            csv: second_,
            mapping: { code: 'SecondSku' },
          }),
        },
      ]);
    });

    it('says when a file cannot be read, and reads the next one chosen', async () => {
      vi.stubGlobal('FileReader', HeldReader);
      const bodies: { path: string; json: unknown }[] = [];
      const input = await openWizard(fileApi(bodies));

      choose(input, csvFile('broken.csv', 'Sku'));
      HeldReader.reads[0]!.fail();
      expect(
        await screen.findByText(
          'The file could not be read. Choose it again or pick another file.',
        ),
      ).toBeTruthy();
      expect(bodies).toEqual([]);

      choose(input, csvFile('broken.csv', 'Sku'));
      await HeldReader.reads[1]!.finish();
      expect(await screen.findByText('broken.csv · 1 rows')).toBeTruthy();
      expect(
        screen.queryByText(
          'The file could not be read. Choose it again or pick another file.',
        ),
      ).toBeNull();
    });

    it('keeps the file while it is previewed or imported: neither choosing nor dropping replaces it', async () => {
      const bodies: { path: string; json: unknown }[] = [];
      const preview = held();
      const wait: { step?: string; until?: Promise<void> } = {
        step: 'preview',
        until: preview.released,
      };
      const input = await openWizard(fileApi(bodies, wait));
      const label = input.closest('label')!;

      choose(input, csvFile('kept.csv', 'KeptSku'));
      await waitFor(() => expect(input.hasAttribute('disabled')).toBe(true));
      expect(label.className).toContain('pointer-events-none');
      drop(input, csvFile('dropped.csv', 'DroppedSku'));
      preview.release();
      expect(await screen.findByText('kept.csv · 1 rows')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Validate' }));
      expect(
        document.getElementById('map-code')?.hasAttribute('disabled'),
      ).toBe(true);
      const commit = held();
      wait.step = 'commit';
      wait.until = commit.released;
      fireEvent.click(
        await screen.findByRole('button', { name: 'Import 1 record' }),
      );
      await waitFor(() => expect(input.hasAttribute('disabled')).toBe(true));
      drop(input, csvFile('dropped.csv', 'DroppedSku'));
      choose(input, csvFile('chosen.csv', 'ChosenSku'));
      commit.release();
      expect(await screen.findByText('Import finished.')).toBeTruthy();
      expect(
        document.getElementById('map-code')?.hasAttribute('disabled'),
      ).toBe(true);
      expect(screen.getByText('kept.csv · 1 rows')).toBeTruthy();
      expect(bodies.map((body) => body.path.split('/').pop())).toEqual([
        'preview',
        'validate',
        'commit',
      ]);
      expect(
        bodies.every(
          (body) => (body.json as { csv: string }).csv === 'KeptSku\nA-1\n',
        ),
      ).toBe(true);
    });
  });
});
