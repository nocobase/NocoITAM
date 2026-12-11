import { authenticationToken } from '@nocobase/app-plugin-authentication';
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

import {
  globalSearchToken,
  type GlobalSearchRecordGroupResult,
} from '../tokens.js';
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
    const routes = new Hono();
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
        const wanted = only
          ? new Set(only.split(',').map((key) => key.trim()))
          : undefined;
        const groups = registry
          .groups()
          .filter((group) => !wanted || wanted.has(group.key));
        const found = await Promise.all(
          groups.map(async (group) => {
            const matches = await group.search(context, q, limit);
            return matches && matches.total > 0
              ? {
                  key: group.key,
                  total: matches.total,
                  rows: matches.rows.slice(0, limit),
                }
              : undefined;
          }),
        );
        const data: GlobalSearchRecordGroupResult[] = found.filter(
          (group) => group !== undefined,
        );
        return context.json({ data });
      },
    );

    router.route('/globalSearch', routes);
    return router;
  });
