import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { lifecycleDescriptionView } from '@nocobase/lifecycle';
import { Hono } from 'hono';

import { historyServiceToken } from '../../providers/itam/history.js';
import { repairServiceToken } from '../../providers/itam/repairs.js';
import { REPAIR_LIFECYCLE } from '../../lifecycles/repairs.js';
import { READ_ACTIONS } from '../../providers/itam-agents/actions.js';
import { lifecycleRuntimeToken } from '../../providers/itam/lifecycles.js';
import {
  repairSchema,
  completeSchema,
  repairUpdateSchema,
} from './repairs-schemas.js';
import { createCrudRoutes } from './crud-routes.js';
import {
  OPT_OUT,
  errorResponse,
  itamAccess,
  itamApi,
  maybeDecide,
} from './http.js';

const docs = itamApi('ITAM repairs');

export const repairRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const repairs = app.container.resolve(repairServiceToken);
    const history = app.container.resolve(historyServiceToken);
    const lifecycles = app.container.resolve(lifecycleRuntimeToken);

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
      before: (routes, { decide, operationContext, operation }) => {
        // 设置 → 流程 → 维修 (2026-10-19): the lifecycle as its flowchart
        // draws it, from source; nothing about any one repair.
        routes.get(
          '/lifecycle',
          docs.closedRead({
            summary: 'Describe the repair lifecycle',
            operationId: 'getRepairLifecycle',
            optOut: OPT_OUT.lifecycle,
          }),
          async (context) => {
            try {
              await decide(context, 'read');
              return context.json({
                data: lifecycleDescriptionView(lifecycles, REPAIR_LIFECYCLE),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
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
