import type { AuthorizationEnv } from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';

import { noticesOf } from '../../providers/itam/notices.js';
import { errorResponse, itamAccess, itamApi, principalId } from './http.js';

const docs = itamApi('ITAM notices');

/**
 * `/api/itam/notices?ids=…`: the records the reader's own in-app
 * notifications open (`providers/itam/notices.ts`), for the inbox. Signed
 * in is all it asks: it answers only about the caller's own items, and the
 * record is loaded afterwards under the caller's own grants.
 */
export const noticeRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const routes = new Hono<AuthorizationEnv>();
    const database = app.container.resolve(databaseManagerToken);

    // The identity only: no collection is read through it.
    routes.use('*', ...itamAccess(app.container));

    routes.get(
      '/',
      docs.closedRead({
        summary: "Get the records the reader's notifications open",
        operationId: 'listNoticeRecords',
        parameters: [
          {
            name: 'ids',
            in: 'query',
            description: 'The notifications, comma-separated ids.',
            schema: { type: 'string' },
          },
        ],
        optOut:
          "The inbox page's own lookup for the signed-in person's notifications, not a business list.",
      }),
      async (context) => {
        try {
          const ids = (context.req.query('ids') ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean);
          return context.json({
            data: await noticesOf(database, principalId(context), ids),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    router.route('/itam/notices', routes);
    return router;
  });
