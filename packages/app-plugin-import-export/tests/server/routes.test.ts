import { authenticationToken } from '@nocobase/app-plugin-authentication';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  ApiError,
  findApiDocumentSchemaProblems,
  findUndeclaredApiRoutes,
  generateApiDocument,
} from '@nocobase/app-server/router';
import { ServiceContainer } from '@nocobase/service-provider';
import { Hono, type Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { beforeEach, describe, expect, it } from 'vitest';

import { ImportExportProvider } from '../../server/providers/import-export.js';
import { importExportRoutes } from '../../server/routes/import-export.js';
import { importExportToken } from '../../server/tokens.js';
import { memoryImport, type Written } from '../helpers/collection.js';

/** Signed in as `x-user`; a request without it is answered 401. */
const authentication = {
  required: () =>
    createMiddleware(async (context, next) => {
      if (!context.req.header('x-user'))
        throw new ApiError({
          status: 'UNAUTHENTICATED',
          reason: 'NO_SESSION',
          domain: 'test',
          message: 'Sign in first.',
        });
      await next();
    }),
};

/** Only `ann` may import products; anyone signed in may export them. */
const authorize = async (context: Context, action: 'import' | 'export') => {
  const actor = context.req.header('x-user') ?? '';
  if (action === 'import' && actor !== 'ann')
    throw new ApiError({
      status: 'PERMISSION_DENIED',
      reason: 'NO_IMPORT',
      domain: 'test',
      message: 'You may not import products.',
    });
  return { actor };
};

describe('the import-export routes', () => {
  let router: Hono;
  let written: Written;
  let exported: { columns?: readonly string[]; query: string } | undefined;

  beforeEach(async () => {
    const container = new ServiceContainer();
    container.instance(authenticationToken, authentication as never);
    new ImportExportProvider({ container }).register();
    const imports = memoryImport();
    written = imports.written;
    exported = undefined;
    const registry = container.resolve(importExportToken);
    registry.register({
      name: 'products',
      authorize,
      import: imports.definition,
      export: {
        rows: async (request, columns, access) => {
          exported = { columns, query: new URL(request.req.url).search };
          const readable = ['code', 'name'];
          return {
            columns: columns
              ? columns.filter((column) => readable.includes(column))
              : readable,
            rows: [{ code: 'A-1', name: `Pen, for ${access.actor}`, cost: 3 }],
          };
        },
      },
    });
    registry.register({
      name: 'reports',
      authorize,
      export: {
        fileName: 'monthly-report',
        rows: async () => ({
          columns: ['month'],
          rows: [{ month: '2026-12' }],
        }),
        lines: async (_request, access) => ({
          columns: ['month', 'item'],
          rows: [
            { month: '2026-12', item: `Pens, for ${access.actor}`, secret: 1 },
            { month: '2026-12', item: 'Paper' },
          ],
        }),
      },
    });
    router = new Hono();
    router.route(
      '/api',
      await importExportRoutes.createRouter({
        container,
      } as AppPluginApplication),
    );
  });

  const call = (
    path: string,
    init: { user?: string; body?: unknown } = {},
  ): Promise<Response> =>
    Promise.resolve(
      router.request(`/api/importExport/${path}`, {
        method: init.body ? 'POST' : 'GET',
        headers: {
          ...(init.user ? { 'x-user': init.user } : {}),
          ...(init.body ? { 'content-type': 'application/json' } : {}),
        },
        ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      }),
    );
  const errorOf = async (response: Response) =>
    ((await response.json()) as { error: { reason: string } }).error.reason;

  it('answers nothing without a session', async () => {
    expect((await call('imports/products')).status).toBe(401);
    expect(
      (await call('imports/products/commit', { body: { csv: 'code\nX\n' } }))
        .status,
    ).toBe(401);
    expect((await call('exports/products')).status).toBe(401);
  });

  it('lets the collection refuse before reading the request', async () => {
    const response = await call('imports/products/commit', {
      user: 'bob',
      // Invalid input still answers the refusal, not a validation error.
      body: { unexpected: true },
    });
    expect(response.status).toBe(403);
    expect(await errorOf(response)).toBe('NO_IMPORT');
    expect(written.created).toEqual([]);
  });

  it('answers 404 for a collection that offers no import or export', async () => {
    const missing = await call('imports/unknown', { user: 'ann' });
    expect(missing.status).toBe(404);
    expect(await errorOf(missing)).toBe('IMPORT_NOT_OFFERED');
    expect((await call('imports/reports', { user: 'ann' })).status).toBe(404);
    const noExport = await call('exports/unknown', { user: 'ann' });
    expect(await errorOf(noExport)).toBe('EXPORT_NOT_OFFERED');
  });

  it('describes an import and runs its steps', async () => {
    const described = await call('imports/products', { user: 'ann' });
    expect(described.status).toBe(200);
    expect(
      ((await described.json()) as { data: { match: string[] } }).data.match,
    ).toEqual(['code']);

    const csv = 'SKU,Product Name\nA-1,Pen\nB-1,Ruler\n';
    const preview = await call('imports/products/preview', {
      user: 'ann',
      body: { csv },
    });
    expect(
      ((await preview.json()) as { data: { mapping: unknown } }).data.mapping,
    ).toEqual({ code: 'SKU', name: 'Product Name' });

    // A column named in the reader's language maps by the label they send.
    const labelled = await call('imports/products/preview', {
      user: 'ann',
      body: {
        csv: '编号,名称\nA-1,Pen\n',
        labels: { fields: { code: '编号', name: '名称' } },
      },
    });
    expect(
      ((await labelled.json()) as { data: { mapping: unknown } }).data.mapping,
    ).toEqual({ code: '编号', name: '名称' });

    const validated = await call('imports/products/validate', {
      user: 'ann',
      body: { csv },
    });
    expect((await validated.json()) as unknown).toMatchObject({
      data: { creates: 1, updates: 1, errors: 0 },
    });
    expect(written.created).toEqual([]);

    const committed = await call('imports/products/commit', {
      user: 'ann',
      body: { csv, mapping: { code: 'SKU', name: 'Product Name' } },
    });
    expect(committed.status).toBe(200);
    expect(written.created).toEqual([
      { source: 'import', code: 'B-1', name: 'Ruler' },
    ]);
    expect(written.updated).toHaveLength(1);
  });

  it('validates the input', async () => {
    for (const step of ['preview', 'validate', 'commit']) {
      const oversized = await call('imports/products/' + step, {
        user: 'ann',
        body: { csv: 'code,name\n' + 'A,Pen\n'.repeat(5001) },
      });
      expect(oversized.status).toBe(400);
    }
    expect(written.created).toEqual([]);
    const empty = await call('imports/products/validate', {
      user: 'ann',
      body: { csv: '' },
    });
    expect(empty.status).toBe(400);
    const step = await call('imports/products/write', {
      user: 'ann',
      body: { csv: 'a\n1\n' },
    });
    expect(step.status).toBe(400);
  });

  it('exports the records the request’s filter selects, with the columns the collection allows', async () => {
    const response = await call(
      'exports/products?filter%5Bstatus%5D=active&columns=code,cost',
      { user: 'bob' },
    );
    expect(response.status).toBe(200);
    // The client labels the cells and writes the file in the reader's language.
    expect(await response.json()).toEqual({
      data: {
        fileName: 'products',
        columns: ['code'],
        rows: [{ code: 'A-1' }],
      },
    });
    expect(exported).toEqual({
      columns: ['code', 'cost'],
      query: '?filter%5Bstatus%5D=active&columns=code,cost',
    });
    const named = await call('exports/reports', { user: 'bob' });
    expect(await named.json()).toMatchObject({
      data: { fileName: 'monthly-report' },
    });
  });

  it('exports a document’s lines when the collection offers them', async () => {
    const lines = await call('exports/reports?layout=lines', { user: 'bob' });
    expect(await lines.json()).toEqual({
      data: {
        fileName: 'monthly-report-lines',
        columns: ['month', 'item'],
        rows: [
          { month: '2026-12', item: 'Pens, for bob' },
          { month: '2026-12', item: 'Paper' },
        ],
      },
    });
    const none = await call('exports/products?layout=lines', { user: 'bob' });
    expect(none.status).toBe(404);
    expect(await errorOf(none)).toBe('LINE_EXPORT_NOT_OFFERED');
  });

  it('declares every route in the API document', async () => {
    expect(findUndeclaredApiRoutes(router)).toEqual([]);
    const document = await generateApiDocument(router, {
      info: { title: 'Import and export', version: '0.0.1' },
    });
    expect(findApiDocumentSchemaProblems(document)).toEqual([]);
  });
});
