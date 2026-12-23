import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  ApiError,
  apiErrorHandler,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';

import { commitImport, previewImport, validateImport } from '../imports.js';
import {
  importExportToken,
  type ImportExportAction,
  type ImportExportCollection,
  type ImportExportRegistry,
} from '../tokens.js';
import {
  CollectionParam,
  ExportDataSchema,
  ExportQuery,
  ImportDefinitionSchema,
  ImportInput,
  ImportPreviewSchema,
  ImportReportSchema,
  ImportStepParam,
} from './schemas.js';

const domain = 'importExport';

// `authorized` has already refused a collection without the definition.
const importOf = (collection: ImportExportCollection) =>
  collection.import as NonNullable<ImportExportCollection['import']>;
const exportOf = (collection: ImportExportCollection) =>
  collection.export as NonNullable<ImportExportCollection['export']>;

interface ImportExportEnv {
  Variables: {
    /** The collection the path names and what its `authorize` answered. */
    importExport: { collection: ImportExportCollection; access: unknown };
  };
}

/**
 * Finds the collection the path names and lets it decide, ahead of the
 * validators: a caller it refuses learns nothing about the input.
 */
const authorized = (
  registry: ImportExportRegistry,
  action: ImportExportAction,
) =>
  createMiddleware<ImportExportEnv>(async (context, next) => {
    const name = context.req.param('collection') ?? '';
    const collection = registry.get(name);
    if (!collection?.[action])
      throw new ApiError({
        status: 'NOT_FOUND',
        reason:
          action === 'import' ? 'IMPORT_NOT_OFFERED' : 'EXPORT_NOT_OFFERED',
        domain,
        message: `${name} offers no ${action}.`,
      });
    context.set('importExport', {
      collection,
      access: await collection.authorize(context, action),
    });
    await next();
  });

/**
 * `/api/importExport/imports/{collection}` and its preview, validate and commit
 * steps run the import wizard; `/api/importExport/exports/{collection}` answers
 * the records the request's own filter selects, which the client writes as
 * CSV in the reader's language. Each request is signed in, then the
 * collection's own `authorize` decides, before the file or the filter is read.
 */
export const importExportRoutes: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes(({ container }) => {
    const router = new Hono();
    const routes = new Hono<ImportExportEnv>();
    const registry = container.resolve(importExportToken);

    routes.onError(apiErrorHandler);
    routes.use('*', container.resolve(authenticationToken).required());
    // The collections decide through the authorization context when the
    // application has one.
    if (container.has(authorizationToken))
      routes.use('*', container.resolve(authorizationToken).middleware());

    routes.get(
      '/imports/:collection',
      authorized(registry, 'import'),
      describeRoute({
        tags: ['ImportExport'],
        summary: 'Describe a collection’s import',
        operationId: 'importExportGetImport',
        responses: {
          '200': dataResponse(ImportDefinitionSchema),
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', CollectionParam),
      async (context) => {
        const definition = importOf(context.get('importExport').collection);
        return context.json({
          data: {
            fields: definition.fields,
            match: definition.match ?? [],
            ...(definition.group ? { groupBy: definition.group.by } : {}),
          },
        });
      },
    );

    routes.post(
      '/imports/:collection/:step',
      authorized(registry, 'import'),
      describeRoute({
        tags: ['ImportExport'],
        summary: 'Preview, validate or commit an import',
        description:
          'preview answers the file’s columns and a suggested mapping; validate and commit answer the row report, commit after writing the rows that pass.',
        operationId: 'importExportRunImportStep',
        responses: {
          '200': dataResponse(ImportPreviewSchema.or(ImportReportSchema)),
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', ImportStepParam),
      apiValidator('json', ImportInput),
      async (context) => {
        const param = context.req.valid('param');
        const body = context.req.valid('json');
        const { collection, access } = context.get('importExport');
        const definition = importOf(collection);
        const { csv, labels } = body;
        if (param.step === 'preview')
          return context.json({
            data: previewImport(definition, csv, labels),
          });
        const mapping =
          body.mapping ?? previewImport(definition, csv, labels).mapping;
        const report =
          param.step === 'validate'
            ? await validateImport(definition, csv, mapping, access, labels)
            : await commitImport(definition, csv, mapping, access, labels);
        return context.json({ data: report });
      },
    );

    routes.get(
      '/exports/:collection',
      authorized(registry, 'export'),
      describeRoute({
        tags: ['ImportExport'],
        summary: 'Export a collection',
        description:
          'The records the filter selects, with the columns the caller may read, for the client to label and write as CSV.',
        operationId: 'importExportExportCollection',
        responses: {
          '200': dataResponse(ExportDataSchema),
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', CollectionParam),
      apiValidator('query', ExportQuery),
      async (context) => {
        const { collection, access } = context.get('importExport');
        const exporter = exportOf(collection);
        const query = context.req.valid('query');
        const fileName = exporter.fileName ?? collection.name;
        let table;
        if (query.layout === 'lines') {
          if (!exporter.lines)
            throw new ApiError({
              status: 'NOT_FOUND',
              reason: 'LINE_EXPORT_NOT_OFFERED',
              domain,
              message: `${collection.name} offers no export by line.`,
            });
          table = await exporter.lines(context, access);
        } else {
          const requested = query.columns
            ?.split(',')
            .map((column) => column.trim())
            .filter(Boolean);
          table = await exporter.rows(context, requested, access);
        }
        return context.json({
          data: {
            fileName: query.layout === 'lines' ? `${fileName}-lines` : fileName,
            columns: table.columns,
            // Only the columns the collection allowed: a row the
            // application read may hold more than the caller may see.
            ...(table.truncated ? { truncated: true } : {}),
            rows: table.rows.map((row) =>
              Object.fromEntries(
                table.columns.map((column) => [column, row[column] ?? null]),
              ),
            ),
          },
        });
      },
    );

    router.route('/importExport', routes);
    return router;
  });
