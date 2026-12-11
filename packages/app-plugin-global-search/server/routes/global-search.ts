import {
  authenticationToken,
  type AuthEnv,
} from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorHandler,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';
import { z } from 'zod';

import { globalSearchToken } from '../tokens.js';
import { RecordGroupSchema, SearchQuery } from './schemas.js';

/**
 * `/api/globalSearch/records` answers the search box as it is typed: every
 * registered group asked at once, each deciding what the caller may read,
 * the ones that found nothing left out. Signed in only; each group decides
 * its own authorization.
 */
export const globalSearchRoutes: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes(({ container }) => {
    const router = new Hono();
    const routes = new Hono<AuthEnv>();
    const registry = container.resolve(globalSearchToken);

    routes.onError(apiErrorHandler);
    routes.use('*', container.resolve(authenticationToken).required());
    // The groups decide through the authorization context when the
    // application has one.
    if (container.has(authorizationToken))
      routes.use('*', container.resolve(authorizationToken).middleware());

    routes.get(
      '/records',
      describeRoute({
        tags: ['GlobalSearch'],
        summary: 'Search the records the caller may read',
        description:
          'Each group the application registered answers its first matches and their total; a group the caller may not read, or that found nothing, is left out.',
        operationId: 'globalSearchListRecords',
        responses: {
          '200': dataResponse(z.array(RecordGroupSchema)),
          ...apiErrorResponses,
        },
      }),
      apiValidator('query', SearchQuery),
      async (context) => {
        const { q, groups: only, limit } = context.req.valid('query');
        const data = await registry.search(
          { userId: context.get('auth')!.user.id, request: context },
          q,
          {
            ...(only
              ? { groups: only.split(',').map((key) => key.trim()) }
              : {}),
            limit,
          },
        );
        return context.json({ data });
      },
    );

    router.route('/globalSearch', routes);
    return router;
  });
