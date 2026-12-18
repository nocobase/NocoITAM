import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { lifecycleDescriptionView } from '@nocobase/lifecycle';
import { Hono } from 'hono';

import { historyServiceToken } from '../../providers/itam/history.js';
import {
  auditServiceToken,
  AUDIT_RESULTS,
} from '../../providers/itam/audits.js';
import { AUDIT_TASK_LIFECYCLE } from '../../lifecycles/audit-tasks.js';
import { lifecycleRuntimeToken } from '../../providers/itam/lifecycles.js';
import { READ_ACTIONS } from '../../providers/itam-agents/actions.js';
import {
  scopeSchema,
  taskSchema,
  countInput,
  unregisteredInput,
  resolveInput,
  cancelInput,
} from './audits-schemas.js';
import { createCrudRoutes } from './crud-routes.js';
import {
  OPT_OUT,
  errorResponse,
  itamAccess,
  itamApi,
  readJsonObject,
} from './http.js';

const docs = itamApi('ITAM stocktakes');

export const auditRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const audits = app.container.resolve(auditServiceToken);
    const history = app.container.resolve(historyServiceToken);
    const lifecycles = app.container.resolve(lifecycleRuntimeToken);

    const routes = createCrudRoutes({
      collection: 'auditTasks',
      api: {
        docs,
        noun: 'stocktake',
        nouns: 'stocktakes',
        name: 'Stocktake',
        names: 'Stocktakes',
        command: 'stocktakes',
        action: READ_ACTIONS.auditTasks,
      },
      service: audits,
      history,
      createSchema: taskSchema,
      updateSchema: taskSchema.partial(),
      middleware: itamAccess(app.container),
      before: (routes, { decide, operationContext, operation }) => {
        // 设置 → 流程 → 盘点 (2026-10-19): the lifecycle as its flowchart
        // draws it, from source; nothing about any one stocktake.
        routes.get(
          '/lifecycle',
          docs.closedRead({
            summary: 'Describe the stocktake lifecycle',
            operationId: 'getStocktakeLifecycle',
            optOut: OPT_OUT.lifecycle,
          }),
          async (context) => {
            try {
              await decide(context, 'read');
              return context.json({
                data: lifecycleDescriptionView(
                  lifecycles,
                  AUDIT_TASK_LIFECYCLE,
                ),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        // A POST that only reads: how many devices a scope would list,
        // asked while a stocktake is being created.
        routes.post(
          '/preview-scope',
          docs.write({
            summary: "Count a stocktake scope's devices",
            operationId: 'previewStocktakeScope',
            description:
              'How many devices a new stocktake with this scope would expect; needs the right to create stocktakes.',
            body: scopeSchema,
          }),
          async (context) => {
            try {
              await decide(context, 'create');
              const scope = scopeSchema.parse(await readJsonObject(context));
              return context.json({
                data: { expected: await audits.previewScope(scope) },
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.get(
          '/:id/items',
          docs.read({
            summary: "List a stocktake's items",
            operationId: 'listStocktakeItems',
            description:
              'Each device the stocktake expects or found, with what was counted.',
            parameters: [
              {
                name: 'result',
                in: 'query',
                description: 'Only the items with this count result.',
                schema: { type: 'string', enum: [...AUDIT_RESULTS] },
              },
            ],
            errors: [404],
            command: 'stocktakes items',
            action: READ_ACTIONS.auditTasks,
          }),
          async (context) => {
            try {
              const conditions = await decide(context, 'read');
              if (!(await audits.get(context.req.param('id'), conditions)))
                return context.json(
                  { code: 'NOT_FOUND', message: 'Record not found' },
                  404,
                );
              const result = new URL(context.req.url).searchParams.get(
                'result',
              );
              return context.json({
                data: await audits.items(
                  context.req.param('id'),
                  result &&
                    (AUDIT_RESULTS as readonly string[]).includes(result)
                    ? result
                    : undefined,
                ),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        operation(
          'start',
          'start',
          { summary: 'Start a stocktake', operationId: 'startStocktake' },
          (context, taskId, _body, conditions) =>
            audits.start(taskId, operationContext(context), conditions),
        );
        operation(
          'count',
          'count',
          {
            summary: "Record a stocktake's counts",
            operationId: 'countStocktakeItems',
            body: countInput,
          },
          (context, taskId, body, conditions) =>
            audits.count(
              taskId,
              countInput.parse(body).items,
              operationContext(context),
              conditions,
            ),
        );
        operation(
          'add-unregistered',
          'count',
          {
            summary: 'Add an unregistered item to a stocktake',
            operationId: 'addStocktakeUnregisteredItem',
            description:
              'Something found during the count that the register does not have.',
            body: unregisteredInput,
          },
          (context, taskId, body, conditions) =>
            audits.addUnregistered(
              taskId,
              unregisteredInput.parse(body),
              operationContext(context),
              conditions,
            ),
        );
        operation(
          'finish',
          'finish',
          { summary: 'Finish a stocktake', operationId: 'finishStocktake' },
          (context, taskId, _body, conditions) =>
            audits.finish(taskId, operationContext(context), conditions),
        );
        operation(
          'resolve',
          'resolve',
          {
            summary: "Resolve a stocktake's differences",
            operationId: 'resolveStocktakeItems',
            body: resolveInput,
          },
          (context, taskId, body, conditions) =>
            audits.resolve(
              taskId,
              resolveInput.parse(body).items,
              operationContext(context),
              conditions,
            ),
        );
        operation(
          'cancel',
          'cancel',
          {
            summary: 'Cancel a stocktake',
            operationId: 'cancelStocktake',
            body: cancelInput,
          },
          (context, taskId, body, conditions) =>
            audits.cancel(
              taskId,
              cancelInput.parse(body).reason,
              operationContext(context),
              conditions,
            ),
        );
      },
    });

    router.route('/itam/audits', routes);
    return router;
  });
