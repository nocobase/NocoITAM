import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';

import { historyServiceToken } from '../../providers/itam/history.js';
import { repairServiceToken } from '../../providers/itam/repairs.js';
import { READ_ACTIONS } from '../../providers/itam-agents/actions.js';
import {
  repairSchema,
  completeSchema,
  repairUpdateSchema,
} from './repairs-schemas.js';
import { createCrudRoutes } from './crud-routes.js';
import { itamAccess, itamApi, maybeDecide } from './http.js';

const docs = itamApi('ITAM repairs');

export const repairRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const repairs = app.container.resolve(repairServiceToken);
    const history = app.container.resolve(historyServiceToken);

    const routes = createCrudRoutes({
      collection: 'repairs',
      api: {
        docs,
        noun: 'repair',
        nouns: 'repairs',
        name: 'Repair',
        names: 'Repairs',
        command: 'repairs',
        action: READ_ACTIONS.repairs,
      },
      service: repairs,
      history,
      createSchema: repairSchema,
      updateSchema: repairUpdateSchema,
      middleware: itamAccess(app.container),
      before: (_routes, { operationContext, operation }) => {
        operation(
          'complete',
          'complete',
          {
            summary: 'Complete a repair',
            operationId: 'completeRepair',
            description:
              'Records how it ended; its owner or whoever may delete repairs may complete it.',
            body: completeSchema,
          },
          async (context, repairId, body, conditions) =>
            repairs.complete(
              repairId,
              completeSchema.parse(body),
              operationContext(context),
              conditions,
              // Whoever may delete repairs supervises them, and may close
              // one somebody else follows.
              {
                supervises: Boolean(
                  await maybeDecide(context, 'repairs', 'delete'),
                ),
              },
            ),
        );
      },
    });

    router.route('/itam/repairs', routes);
    return router;
  });
