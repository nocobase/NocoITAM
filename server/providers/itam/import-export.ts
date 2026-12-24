import { ValidationError } from './errors.js';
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
  maybeDecide,
  ForbiddenError,
  parseListOptions,
  principalId,
  type ItamContext,
} from '../../routes/itam/http.js';
import { compileAuthzScope, outputFields } from './authz-filter.js';
import type { Row } from './collection-query.js';
import { exportAction, findItamCollection } from './collections.js';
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
import {
  createItamImports,
  IMPORT_SPECS,
  type ItamImportAccess,
} from './imports.js';
import { nameOf, referenceNames } from './reference-names.js';

/** Fields a record carries for the application, not for its reader. */
const INTERNAL_COLUMNS: ReadonlySet<string> = new Set(['id', 'path']);

/**
 * Registers ITAM's CSV import and export with the import-export plugin
 * (2026-12-10): every listable collection exports, the ones in
 * `IMPORT_SPECS` import. Imports authorize each row by its operation.
 * Exports require read and any declared export operation. Returns the
 * function that removes them again, for the provider's `shutdown()`.
 */
export function registerItamImportExport(
  container: ServiceContainer,
): () => void {
  const registry = container.resolve(importExportToken);
  const database = container.resolve(databaseManagerToken);
  const domains = createDomainAccess(container);
  const imports = createItamImports({
    database,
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
  ): Promise<ItamImportAccess> => {
    const request = context as ItamContext;
    const read = (other: string) => maybeDecide(request, other, 'read');
    const common = {
      read,
      context: {
        actorId: principalId(request),
        origin: 'import' as const,
        sourceType: 'import',
      },
    };
    try {
      if (action === 'export')
        return {
          ...common,
          conditions: await decideCollection(
            request,
            collection,
            exportAction(collection),
          ),
        };
      const create = await maybeDecide(request, collection, 'create');
      const update = IMPORT_SPECS[collection]?.match
        ? await maybeDecide(request, collection, 'update')
        : undefined;
      const conditions = create ?? update;
      if (!conditions) throw new ForbiddenError();
      const lines =
        collection === 'purchaseOrders'
          ? await decideCollection(request, 'purchaseOrderLines', 'read')
          : undefined;
      return { ...common, conditions, create, update, lines };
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

  /**
   * The records the request's own filter selects, as the list shows them:
   * a device list exported under its 同步状态 filter exports those devices
   * (device sync, 2026-10-15).
   */
  const limit = 5000;
  const listed = async (
    context: ItamContext,
    collection: string,
    conditions: DatabaseAuthorizationConditions,
  ) => {
    let query;
    try {
      query = parseListOptions(context, collection);
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      throw new ApiError({
        status: 'INVALID_ARGUMENT',
        reason: error.code,
        domain: 'itam',
        message: error.message,
        metadata: { field: error.field },
      });
    }
    const options =
      collection === 'devices'
        ? await narrowBySyncState(
            container.resolve(deviceReviewServiceToken),
            query,
          )
        : query;
    const records: Row[] = [];
    for (let page = 1; ; page++) {
      const { data, total } = await domains.list(
        collection,
        { ...options, page, pageSize: 200 },
        conditions,
      );
      records.push(...data);
      if (!data.length || records.length >= Math.min(total, limit))
        return { records, truncated: total > limit };
    }
  };

  /**
   * References export as the names the pages show (a model, a location, a
   * person), which is also what an import accepts; a collection the caller
   * may not read keeps its ids.
   */
  const namesOf = (
    context: ItamContext,
    rows: readonly Row[],
    collection: string,
  ) =>
    referenceNames(database, rows, {
      ownCollection: collection,
      read: (other) => maybeDecide(context, other, 'read'),
    });

  /**
   * Purchase orders by line (2026-12-10): one row per line, the order's
   * own columns repeated on each, in the columns the purchase order import
   * reads — the order number as its grouping key — then what was received.
   * A field the caller may not read, on the order or its lines (a price,
   * for a role without cost access), is left out; an order without lines
   * is one row of its own columns.
   */
  const orderLines = async (
    context: ItamContext,
    conditions: DatabaseAuthorizationConditions,
  ) => {
    const group = IMPORT_SPECS.purchaseOrders?.group;
    if (!group) throw new Error('Purchase orders import by line');
    const { conditions: lineConditions } = await decide(
      context,
      'purchaseOrderLines',
      'export',
    );
    const orderReadable = outputFields(
      findItamCollection('purchaseOrders')?.fields ?? [],
      conditions,
    );
    const lineReadable = outputFields(
      findItamCollection('purchaseOrderLines')?.fields ?? [],
      lineConditions,
    );
    const headerColumns = (IMPORT_SPECS.purchaseOrders?.fields ?? [])
      .map((field) => field.key)
      .filter(
        (key) =>
          key !== group.by &&
          !(key in group.lines) &&
          orderReadable.includes(key),
      );
    const lineColumns = Object.keys(group.lines).filter((field) =>
      lineReadable.includes(group.lines[field] ?? field),
    );
    const columns = [
      group.by,
      ...(orderReadable.includes('status') ? ['status'] : []),
      ...headerColumns,
      ...lineColumns,
      ...(lineReadable.includes('receivedQuantity')
        ? ['receivedQuantity']
        : []),
    ];
    const { records: orders, truncated } = await listed(
      context,
      'purchaseOrders',
      conditions,
    );
    const ids = orders.map((order) => String(order.id));
    const lines: Row[] = [];
    // In batches, under the database's limit on bound parameters.
    for (let start = 0; start < ids.length; start += 500)
      lines.push(
        ...(await database
          .query()
          .selectFrom('purchaseOrderLines')
          .selectAll()
          .where((eb) => compileAuthzScope(eb, lineConditions.scope))
          .where('purchaseOrderId', 'in', ids.slice(start, start + 500))
          .orderBy('sort')
          .execute<Row>()),
      );
    const byOrder = new Map<string, Row[]>();
    for (const line of lines) {
      const key = String(line.purchaseOrderId);
      byOrder.set(key, [...(byOrder.get(key) ?? []), line]);
    }
    const orderNames = await namesOf(context, orders, 'purchaseOrders');
    const lineNames = await namesOf(context, lines, 'purchaseOrderLines');
    const rows = orders.flatMap((order) => {
      const own = {
        [group.by]: orderReadable.includes('orderNo')
          ? order.orderNo
          : undefined,
        ...Object.fromEntries(
          ['status', ...headerColumns]
            .filter((column) => columns.includes(column))
            .map((column) => [
              column,
              nameOf(orderNames, order, column, 'purchaseOrders'),
            ]),
        ),
      };
      const its = byOrder.get(String(order.id)) ?? [];
      if (its.length === 0) return [own];
      return its.map((line) => ({
        ...own,
        ...Object.fromEntries(
          [...lineColumns, 'receivedQuantity']
            .filter((column) => columns.includes(column))
            .map((column) => [
              column,
              nameOf(
                lineNames,
                line,
                group.lines[column] ?? column,
                'purchaseOrderLines',
              ),
            ]),
        ),
      }));
    });
    return { columns, rows, truncated };
  };

  const releases: (() => void)[] = [];
  for (const collection of LISTABLE_COLLECTIONS) {
    const importable = Boolean(IMPORT_SPECS[collection]);
    const release = registry.register<ItamImportAccess>({
      name: collection,
      authorize: (context, action) => decide(context, collection, action),
      ...(importable ? { import: imports(collection) } : {}),
      export: {
        rows: async (request, requested, { conditions }) => {
          const context = request as ItamContext;
          const { records, truncated } = await listed(
            context,
            collection,
            conditions,
          );
          const readable = outputFields(
            findItamCollection(collection)?.fields ??
              Object.keys(records[0] ?? {}),
            conditions,
          );
          // Every field, when no columns are asked for, means every field a
          // person reads: the record's id and a tree's path are the
          // application's own, and an import reads neither (2026-12-10).
          const columns = requested
            ? requested.filter((column) => readable.includes(column))
            : readable.filter((column) => !INTERNAL_COLUMNS.has(column));
          const names = await namesOf(context, records, collection);
          return {
            columns,
            truncated,
            rows: records.map((row) =>
              Object.fromEntries(
                columns.map((column) => [
                  column,
                  nameOf(names, row, column, collection),
                ]),
              ),
            ),
          };
        },
        ...(collection === 'purchaseOrders'
          ? {
              lines: async (request, { conditions }) =>
                orderLines(request as ItamContext, conditions),
            }
          : {}),
      },
    });
    releases.push(release);
  }
  return () => {
    for (const release of releases.splice(0)) release();
  };
}
