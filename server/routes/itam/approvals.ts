import type { AuthorizationEnv } from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';

import { approvalServiceToken } from '../../providers/index.js';
import { READ_ACTIONS } from '../../providers/itam-agents/actions.js';
import {
  LIST_QUERY,
  itamAccess,
  itamApi,
  pageResponse,
  errorResponse,
  parseListOptions,
  principalId,
  decideCollection,
  maybeDecide,
} from './http.js';

/** `/api/itam/approvals`: the caller's queue and the approval history. */
const docs = itamApi('ITAM approvals');

export const approvalRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const routes = new Hono<AuthorizationEnv>();
    const approvals = app.container.resolve(approvalServiceToken);
    routes.use('*', ...itamAccess(app.container));

    routes.get(
      '/',
      docs.read({
        summary: 'List approvals',
        operationId: 'listApprovals',
        description:
          'The approval steps of purchase orders and disposals the reader may read: who decided what, and when.',
        parameters: LIST_QUERY,
        response: pageResponse(),
        command: 'approvals list',
        action: READ_ACTIONS.approvals,
      }),
      async (context) => {
        try {
          const conditions = await decideCollection(
            context,
            'approvals',
            'read',
          );
          return context.json(
            await approvals.list(
              parseListOptions(context),
              conditions,
              (name) => maybeDecide(context, name, 'read'),
            ),
          );
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.get(
      '/pending',
      docs.closedRead({
        summary: 'List the approvals waiting on the reader',
        operationId: 'listPendingApprovals',
        optOut:
          "The signed-in person's own approval queue; Asset Steward reads what waits on them through its `itam context` command.",
      }),
      async (context) => {
        try {
          const conditions = await decideCollection(
            context,
            'approvals',
            'read',
          );
          return context.json({
            data: await approvals.pendingFor(
              principalId(context),
              conditions,
              (name) => maybeDecide(context, name, 'read'),
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    router.route('/itam/approvals', routes);
    return router;
  });
