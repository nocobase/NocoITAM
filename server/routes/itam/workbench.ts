import type { AuthorizationEnv } from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  apiValidator,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';
import { z } from 'zod';

import {
  maintenanceServiceToken,
  workbenchServiceToken,
} from '../../providers/index.js';

import { REMINDER_KINDS } from '../../providers/itam/maintenance.js';
import {
  itamAccess,
  itamApi,
  decideCollection,
  maybeDecide,
  errorResponse,
  principalId,
  type ItamContext,
} from './http.js';

/**
 * `/api/itam/workbench`: "my work" for the signed-in user and the rule-layer
 * reminders (needs `read` on `reminders`). The search box is the global
 * search plugin's, which `providers/itam/global-search.ts` registers with.
 */
const docs = itamApi('ITAM workbench');
const WORKBENCH_OPT_OUT =
  "The signed-in person's workbench; Asset Steward reads what needs attention through its `itam context` command and the views of `itam search`.";

export const workbenchRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const routes = new Hono<AuthorizationEnv>();
    const maintenance = app.container.resolve(maintenanceServiceToken);
    const workbench = app.container.resolve(workbenchServiceToken);

    routes.use('*', ...itamAccess(app.container));
    const decider =
      (context: ItamContext) => async (collection: string, action: string) => {
        try {
          return await decideCollection(context, collection, action);
        } catch {
          return undefined;
        }
      };

    routes.get(
      '/my-work',
      docs.closedRead({
        summary: "Get the reader's work",
        operationId: 'getMyWork',
        description:
          "The to-do cards of the workbench; `scope=mine` narrows the team queue to the reader's part.",
        parameters: [
          {
            name: 'scope',
            in: 'query',
            schema: { type: 'string', enum: ['all', 'mine'] },
          },
          {
            name: 'countsOnly',
            in: 'query',
            schema: { type: 'boolean' },
            description:
              'Omit record previews and progress for navigation counts.',
          },
        ],
        optOut: WORKBENCH_OPT_OUT,
      }),
      apiValidator(
        'query',
        z.object({
          scope: z.string().optional(),
          countsOnly: z.enum(['true', 'false']).optional(),
        }),
      ),
      async (context) => {
        try {
          const { scope, countsOnly } = context.req.valid('query');
          return context.json({
            data: await workbench.myWork(
              principalId(context),
              decider(context),
              {
                scope: scope === 'mine' ? 'mine' : 'all',
                countsOnly: countsOnly === 'true',
              },
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.get(
      '/reminders',
      docs.closedRead({
        summary: 'Count the reminders',
        operationId: 'countReminders',
        description:
          'How many records each reminder of the workbench lists; needs read on reminders.',
        optOut: WORKBENCH_OPT_OUT,
      }),
      async (context) => {
        try {
          await decideCollection(context, 'reminders', 'read');
          return context.json({
            data: await maintenance.reminderCounts(undefined, (name) =>
              maybeDecide(context, name, 'read'),
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.get(
      '/reminders/:kind',
      docs.closedRead({
        summary: 'List the records of a reminder',
        operationId: 'listReminders',
        description: `\`kind\` is one of ${REMINDER_KINDS.join(', ')}.`,
        optOut: WORKBENCH_OPT_OUT,
      }),
      async (context) => {
        try {
          await decideCollection(context, 'reminders', 'read');
          const kind = z.enum(REMINDER_KINDS).parse(context.req.param('kind'));
          return context.json({
            data: await maintenance.reminders(kind, undefined, (name) =>
              maybeDecide(context, name, 'read'),
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    router.route('/itam/workbench', routes);
    return router;
  });
