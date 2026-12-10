import { ApiError } from '@nocobase/app-server/router';
import {
  importExportToken,
  type ImportExportAction,
} from '@nocobase/app-plugin-import-export/server/tokens';
import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import { databaseManagerToken } from '@nocobase/db';
import type { ServiceContainer } from '@nocobase/service-provider';
import type { Context } from 'hono';

import {
  decideCollection,
  ForbiddenError,
  parseListOptions,
  principalId,
  type ItamContext,
} from '../../routes/itam/http.js';
import { outputFields } from './authz-filter.js';
import { findItamCollection } from './collections.js';
import {
  deviceReviewServiceToken,
  narrowBySyncState,
} from './device-review.js';
import { deviceServiceToken } from './devices.js';
import { entitlementServiceToken } from './entitlements.js';
import { masterDataServiceToken } from './master-data.js';
import { procurementServiceToken } from './procurement.js';
import { stockServiceToken } from './stock.js';
import { createDomainAccess, LISTABLE_COLLECTIONS } from './domains.js';
import { createItamImports, IMPORT_SPECS } from './imports.js';
import { nameOf, referenceNames } from './reference-names.js';

/**
 * Registers ITAM's CSV import and export with the import-export plugin
 * (2026-12-10): every listable collection exports, the ones in
 * `IMPORT_SPECS` import. Importing needs `create` on the collection,
 * exporting `read`, as the routes this replaced decided. Returns the
 * function that removes them again, for the provider's `shutdown()`.
 */
/** Fields a record carries for the application, not for its reader. */
const INTERNAL_COLUMNS: ReadonlySet<string> = new Set(['id', 'path']);

export function registerItamImportExport(
  container: ServiceContainer,
): () => void {
  const registry = container.resolve(importExportToken);
  const domains = createDomainAccess(container);
  const imports = createItamImports({
    database: container.resolve(databaseManagerToken),
    masterData: container.resolve(masterDataServiceToken),
    devices: container.resolve(deviceServiceToken),
    stock: container.resolve(stockServiceToken),
    entitlements: container.resolve(entitlementServiceToken),
    procurement: container.resolve(procurementServiceToken),
  });

  const decide = async (
    context: Context,
    collection: string,
    action: ImportExportAction,
  ): Promise<DatabaseAuthorizationConditions> => {
    try {
      return await decideCollection(
        context as ItamContext,
        collection,
        action === 'import' ? 'create' : 'read',
      );
    } catch (error) {
      if (!(error instanceof ForbiddenError)) throw error;
      throw new ApiError({
        status: 'PERMISSION_DENIED',
        reason: 'FORBIDDEN',
        domain: 'itam',
        message: `You may not ${action} ${collection}.`,
      });
    }
  };

  const releases: (() => void)[] = [];
  for (const collection of LISTABLE_COLLECTIONS) {
    const importable = Boolean(IMPORT_SPECS[collection]);
    const release = registry.register({
      name: collection,
      authorize: async (context, action) => ({
        conditions: await decide(context, collection, action),
        context: {
          actorId: principalId(context as ItamContext),
          origin: 'import' as const,
          sourceType: 'import',
        },
      }),
      ...(importable ? { import: imports(collection) } : {}),
      export: {
        rows: async (request, requested, { conditions }) => {
          const context = request as ItamContext;
          // A device list exported under its 同步状态 filter exports those
          // devices (device sync, 2026-10-15).
          const options =
            collection === 'devices'
              ? await narrowBySyncState(
                  container.resolve(deviceReviewServiceToken),
                  parseListOptions(context),
                )
              : parseListOptions(context);
          const result = await domains.list(
            collection,
            { ...options, page: 1, pageSize: 5000 },
            conditions,
          );
          const readable = outputFields(
            findItamCollection(collection)?.fields ??
              Object.keys(result.data[0] ?? {}),
            conditions,
          );
          // Every field, when no columns are asked for, means every field a
          // person reads: the record's id and a tree's path are the
          // application's own, and an import reads neither (2026-12-10).
          const columns = requested
            ? requested.filter((column) => readable.includes(column))
            : readable.filter((column) => !INTERNAL_COLUMNS.has(column));
          // References export as the names the pages show (a model, a
          // location, a person), which is also what an import accepts; a
          // collection the caller may not read keeps its ids.
          const names = await referenceNames(
            container.resolve(databaseManagerToken),
            result.data,
            {
              ownCollection: collection,
              readable: async (other) =>
                other === 'user' ||
                other === collection ||
                (await decideCollection(context, other, 'read').then(
                  () => true,
                  () => false,
                )),
            },
          );
          return {
            columns,
            rows: result.data.map((row) =>
              Object.fromEntries(
                columns.map((column) => [
                  column,
                  nameOf(names, row, column, collection),
                ]),
              ),
            ),
          };
        },
      },
    });
    releases.push(release);
  }
  return () => {
    for (const release of releases.splice(0)) release();
  };
}
