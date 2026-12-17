import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';
import { z } from 'zod';

import {
  historyServiceToken,
  stockServiceToken,
} from '../../providers/index.js';
import {
  HOLDER_TYPES,
  STOCK_ADJUST_REASONS,
  STOCK_KINDS,
  type StockKind,
  STOCK_COUNT_FIELDS,
  type StockCountField,
} from '../../providers/itam/stock.js';
import { READ_ACTIONS } from '../../providers/itam-agents/actions.js';
import { createCrudRoutes } from './crud-routes.js';
import {
  OPT_OUT,
  errorResponse,
  itamAccess,
  itamApi,
  maybeDecide,
} from './http.js';

/** `/api/itam/stock`: accessories, consumables and components. */
const id = z.string().min(1).max(64);
const optionalText = z.string().trim().max(512).nullable().optional();

export const stockSchema = z.object({
  kind: z.enum(STOCK_KINDS),
  name: z.string().trim().min(1).max(255),
  // Follows the model, as on devices: the service reads it from the model,
  // so the create dialog, which no longer shows it, need not send it.
  categoryId: id.optional(),
  modelId: id,
  manufacturerId: id.nullable().optional(),
  locationId: id,
  totalQuantity: z.number().int().min(0).optional(),
  minimumQuantity: z.number().int().min(0).optional(),
  notes: z.string().max(20000).nullable().optional(),
  // The category's extended fields; their shape is the template's,
  // which the record cannot validate against on its own.
  attributes: z.record(z.string(), z.unknown()).nullable().optional(),
  ownerId: id.optional(),
});

const quantityInput = z.object({
  holderType: z.enum(HOLDER_TYPES),
  holderId: id,
  quantity: z.number().int().min(1),
  notes: optionalText,
});

const stockInInput = z
  .object({
    quantity: z.number().int().min(1),
    notes: optionalText,
    purchaseOrderId: id.nullable().optional(),
  })
  .strict();
const adjustInput = z
  .object({
    quantity: z.number().int(),
    reason: z.enum(STOCK_ADJUST_REASONS),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

const docs = itamApi('ITAM stock');
const read = READ_ACTIONS.stockItems;
const kindQuery = {
  name: 'kind',
  in: 'query' as const,
  description: 'Accessories, consumables or components.',
  schema: { type: 'string' as const, enum: [...STOCK_KINDS] },
};

export const stockRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const stock = app.container.resolve(stockServiceToken);
    const history = app.container.resolve(historyServiceToken);

    const routes = createCrudRoutes({
      collection: 'stockItems',
      api: {
        docs,
        noun: 'stock item',
        nouns: 'stock items',
        name: 'StockItem',
        names: 'StockItems',
        command: 'stock',
        action: read,
      },
      service: stock,
      history,
      createSchema: stockSchema,
      updateSchema: stockSchema
        .omit({ kind: true, totalQuantity: true })
        .partial(),
      middleware: itamAccess(app.container),
      before: (routes, { decide, operationContext, operation }) => {
        routes.get(
          '/counts',
          docs.closedRead({
            summary: 'Count stock items by a field',
            operationId: 'countStockItems',
            errors: [400],
            optOut: OPT_OUT.counts,
          }),
          async (context) => {
            try {
              const by = new URL(context.req.url).searchParams.get('by') ?? '';
              if (!(STOCK_COUNT_FIELDS as readonly string[]).includes(by)) {
                return context.json(
                  {
                    code: 'VALIDATION',
                    message: 'Unknown count field',
                    field: 'by',
                  },
                  400,
                );
              }
              const conditions = await decide(context, 'read');
              return context.json({
                data: await stock.countsBy(by as StockCountField, conditions),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.get(
          '/stats',
          docs.closedRead({
            summary: 'Summarise stock of one kind',
            operationId: 'getStockStats',
            parameters: [kindQuery],
            errors: [400],
            optOut: OPT_OUT.counts,
          }),
          async (context) => {
            try {
              const kind =
                new URL(context.req.url).searchParams.get('kind') ?? '';
              if (!(STOCK_KINDS as readonly string[]).includes(kind)) {
                return context.json(
                  {
                    code: 'VALIDATION',
                    message: 'kind is required',
                    field: 'kind',
                  },
                  400,
                );
              }
              const conditions = await decide(context, 'read');
              return context.json({
                data: await stock.stats(kind as StockKind, conditions),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.get(
          '/holdings-of/:holderType/:holderId',
          docs.read({
            summary: 'List the stock a holder has',
            operationId: 'listHolderStock',
            description: `What a holder has been issued; \`holderType\` is one of ${HOLDER_TYPES.join(', ')}.`,
            parameters: [kindQuery],
            errors: [400],
            command: 'stock holdings-of',
            action: read,
          }),
          async (context) => {
            try {
              await decide(context, 'read');
              const holderType = context.req.param('holderType');
              if (!(HOLDER_TYPES as readonly string[]).includes(holderType)) {
                return context.json(
                  { code: 'VALIDATION', message: 'Unknown holder type' },
                  400,
                );
              }
              const kind =
                new URL(context.req.url).searchParams.get('kind') ?? undefined;
              return context.json({
                data: await stock.holdingsOf(
                  holderType as never,
                  context.req.param('holderId'),
                  kind as StockKind | undefined,
                ),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.get(
          '/:id/holdings',
          docs.read({
            summary: "List a stock item's holdings",
            operationId: 'listStockItemHoldings',
            description: 'Who holds how many of it.',
            errors: [404],
            command: 'stock holdings',
            action: read,
          }),
          async (context) => {
            try {
              const conditions = await decide(context, 'read');
              if (!(await stock.get(context.req.param('id'), conditions))) {
                return context.json(
                  { code: 'NOT_FOUND', message: 'Record not found' },
                  404,
                );
              }
              return context.json({
                data: await stock.holdings(context.req.param('id')),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.get(
          '/:id/purchases',
          docs.read({
            summary: "List a stock item's purchases",
            operationId: 'listStockItemPurchases',
            errors: [404],
            command: 'stock purchases',
            action: read,
          }),
          async (context) => {
            try {
              const conditions = await decide(context, 'read');
              if (!(await stock.get(context.req.param('id'), conditions))) {
                return context.json(
                  { code: 'NOT_FOUND', message: 'Record not found' },
                  404,
                );
              }
              return context.json({
                data: await stock.purchases(
                  context.req.param('id'),
                  await maybeDecide(context, 'purchaseOrderLines', 'read'),
                ),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.get(
          '/:id/movements',
          docs.read({
            summary: "List a stock item's movements",
            operationId: 'listStockItemMovements',
            description:
              'Stock-ins, issues, take-backs and adjustments, newest first.',
            parameters: [
              {
                name: 'page',
                in: 'query',
                schema: { type: 'integer', minimum: 1 },
              },
              {
                name: 'pageSize',
                in: 'query',
                description: '30 when left out.',
                schema: { type: 'integer', minimum: 1 },
              },
              {
                name: 'outstanding',
                in: 'query',
                description: '`1`: only issues not yet taken back.',
                schema: { type: 'string', enum: ['1'] },
              },
              { name: 'holderType', in: 'query', schema: { type: 'string' } },
              { name: 'type', in: 'query', schema: { type: 'string' } },
            ],
            errors: [404],
            command: 'stock movements',
            action: read,
          }),
          async (context) => {
            try {
              const conditions = await decide(context, 'read');
              if (!(await stock.get(context.req.param('id'), conditions))) {
                return context.json(
                  { code: 'NOT_FOUND', message: 'Record not found' },
                  404,
                );
              }
              const url = new URL(context.req.url);
              const pageSize = Number(url.searchParams.get('pageSize') ?? 30);
              const page = Number(url.searchParams.get('page') ?? 1);
              return context.json(
                await stock.movements(context.req.param('id'), {
                  limit: pageSize,
                  offset: (page - 1) * pageSize,
                  outstanding: url.searchParams.get('outstanding') === '1',
                  holderType: url.searchParams.get('holderType') ?? undefined,
                  type: url.searchParams.get('type') ?? undefined,
                }),
              );
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        operation(
          'stock-in',
          'stockIn',
          {
            summary: 'Stock in a stock item',
            operationId: 'stockInStockItem',
            body: stockInInput,
          },
          (context, itemId, body, conditions) =>
            stock.stockIn(
              itemId,
              stockInInput.parse(body),
              operationContext(context),
              conditions,
            ),
        );
        // Authorized as `update`, like an entitlement's 调整席位: it changes
        // the quantity the record states, with a reason.
        operation(
          'adjust',
          'update',
          {
            summary: "Adjust a stock item's quantity",
            operationId: 'adjustStockItem',
            body: adjustInput,
          },
          (context, itemId, body, conditions) =>
            stock.adjust(
              itemId,
              adjustInput.parse(body),
              operationContext(context),
              conditions,
            ),
        );
        operation(
          'issue',
          'issue',
          {
            summary: 'Issue a stock item',
            operationId: 'issueStockItem',
            body: quantityInput.strict(),
          },
          (context, itemId, body, conditions) =>
            stock.issue(
              itemId,
              quantityInput.strict().parse(body),
              operationContext(context),
              conditions,
            ),
        );
        operation(
          'take-back',
          'issue',
          {
            summary: 'Take back an issued stock item',
            operationId: 'takeBackStockItem',
            body: quantityInput.strict(),
          },
          (context, itemId, body, conditions) =>
            stock.takeBack(
              itemId,
              quantityInput.strict().parse(body),
              operationContext(context),
              conditions,
            ),
        );
      },
    });

    router.route('/itam/stock', routes);
    return router;
  });
