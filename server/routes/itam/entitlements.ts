import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';

import { historyServiceToken } from '../../providers/itam/history.js';
import {
  entitlementServiceToken,
  SEAT_HOLDER_TYPES,
} from '../../providers/itam/entitlements.js';
import { READ_ACTIONS } from '../../providers/itam-agents/actions.js';
import {
  entitlementSchema,
  adjustInput,
  assignInput,
  reclaimInput,
  revealInput,
  seatKeyInput,
} from './entitlements-schemas.js';
import { createCrudRoutes } from './crud-routes.js';
import {
  OPT_OUT,
  errorResponse,
  itamAccess,
  itamApi,
  maybeDecide,
} from './http.js';

const docs = itamApi('ITAM entitlements');
const read = READ_ACTIONS.entitlements;

export const entitlementRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const entitlements = app.container.resolve(entitlementServiceToken);
    const history = app.container.resolve(historyServiceToken);

    const routes = createCrudRoutes({
      collection: 'entitlements',
      api: {
        docs,
        noun: 'entitlement',
        nouns: 'entitlements',
        name: 'Entitlement',
        names: 'Entitlements',
        command: 'entitlements',
        action: read,
      },
      service: entitlements,
      history,
      createSchema: entitlementSchema,
      // The kind is fixed at creation; the service rejects it on update.
      updateSchema: entitlementSchema.omit({ kind: true }).partial(),
      middleware: itamAccess(app.container),
      before: (routes, { decide, operationContext, operation }) => {
        routes.get(
          '/stats',
          docs.closedRead({
            summary: 'Count entitlements by state',
            operationId: 'getEntitlementStats',
            optOut: OPT_OUT.counts,
          }),
          async (context) => {
            try {
              return context.json({
                data: await entitlements.stats(
                  await decide(context, 'read'),
                  (name) => maybeDecide(context, name, 'read'),
                ),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.get(
          '/seats-of/:holderType/:holderId',
          docs.read({
            summary: 'List the seats a holder has',
            operationId: 'listHolderSeats',
            description: `The seats a person or a device holds; \`holderType\` is one of ${SEAT_HOLDER_TYPES.join(', ')}.`,
            errors: [400],
            command: 'entitlements seats-of',
            action: read,
          }),
          async (context) => {
            try {
              await decide(context, 'read');
              const holderType = context.req.param('holderType');
              if (
                !(SEAT_HOLDER_TYPES as readonly string[]).includes(holderType)
              ) {
                return context.json(
                  { code: 'VALIDATION', message: 'Unknown holder type' },
                  400,
                );
              }
              return context.json({
                data: await entitlements.seatsOf(
                  holderType as never,
                  context.req.param('holderId'),
                  (name) => maybeDecide(context, name, 'read'),
                ),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.get(
          '/:id/seats',
          docs.read({
            summary: "List an entitlement's seats",
            operationId: 'listEntitlementSeats',
            errors: [404],
            command: 'entitlements seats',
            action: read,
          }),
          async (context) => {
            try {
              const conditions = await decide(context, 'read');
              const entitlementId = context.req.param('id');
              if (!(await entitlements.get(entitlementId, conditions)))
                return context.json(
                  { code: 'NOT_FOUND', message: 'Record not found' },
                  404,
                );
              return context.json({
                data: {
                  seats: await entitlements.seats(entitlementId, (name) =>
                    maybeDecide(context, name, 'read'),
                  ),
                },
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.get(
          '/:id/purchases',
          docs.read({
            summary: "List an entitlement's purchases",
            operationId: 'listEntitlementPurchases',
            description:
              'The purchase order lines it was bought or renewed on.',
            errors: [404],
            command: 'entitlements purchases',
            action: read,
          }),
          async (context) => {
            try {
              const conditions = await decide(context, 'read');
              if (
                !(await entitlements.get(context.req.param('id'), conditions))
              )
                return context.json(
                  { code: 'NOT_FOUND', message: 'Record not found' },
                  404,
                );
              return context.json({
                data: await entitlements.purchases(
                  context.req.param('id'),
                  await maybeDecide(context, 'purchaseOrderLines', 'read'),
                ),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        // Adjusting the seat count is an update the record states a reason
        // for, so it is authorized as one: a role that could edit the field
        // can adjust the count.
        operation(
          'adjust-seats',
          'update',
          {
            summary: "Adjust an entitlement's seat count",
            operationId: 'adjustEntitlementSeats',
            body: adjustInput,
          },
          (context, entitlementId, body, conditions) =>
            entitlements.adjustSeats(
              entitlementId,
              adjustInput.parse(body),
              operationContext(context),
              conditions,
            ),
        );
        operation(
          'assign-seats',
          'assignSeat',
          {
            summary: "Assign an entitlement's seats",
            operationId: 'assignEntitlementSeats',
            body: assignInput,
          },
          (context, entitlementId, body, conditions) =>
            entitlements.assignSeats(
              entitlementId,
              assignInput.parse(body).seats,
              operationContext(context),
              conditions,
            ),
        );
        operation(
          'reclaim-seats',
          'assignSeat',
          {
            summary: "Reclaim an entitlement's seats",
            operationId: 'reclaimEntitlementSeats',
            body: reclaimInput,
          },
          (context, entitlementId, body, conditions) =>
            entitlements.reclaimSeats(
              entitlementId,
              reclaimInput.parse(body).seatIds,
              operationContext(context),
              conditions,
            ),
        );
        operation(
          'reveal-key',
          'viewKey',
          {
            summary: "Reveal an entitlement's product key",
            operationId: 'revealEntitlementKey',
            description:
              "The entitlement's key, or a seat's; every reveal is recorded in its history.",
            body: revealInput,
          },
          async (context, entitlementId, body, conditions) => ({
            productKey: await entitlements.revealKey(
              entitlementId,
              operationContext(context),
              conditions,
              revealInput.parse(body).seatId,
            ),
          }),
        );
        operation(
          'seat-key',
          'assignSeat',
          {
            summary: "Set a seat's product key",
            operationId: 'setEntitlementSeatKey',
            body: seatKeyInput,
          },
          (context, entitlementId, body, conditions) => {
            const input = seatKeyInput.parse(body);
            return entitlements.setSeatKey(
              entitlementId,
              input.seatId,
              input.productKey,
              operationContext(context),
              conditions,
            );
          },
        );
      },
    });

    router.route('/itam/entitlements', routes);
    return router;
  });
