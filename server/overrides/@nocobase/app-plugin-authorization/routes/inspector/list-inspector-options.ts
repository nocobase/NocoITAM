// Ejected from @nocobase/app-plugin-authorization@1.0.0-beta.46: server/routes/inspector/list-inspector-options.ts (sha256:c2787bd1e58a) units: authorizationListInspectorOptions
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import type { AppApiRouteContribution } from '@nocobase/app-server/router';
import {
  apiErrorResponses,
  dataResponse,
  describeRoute,
  defineApiRoutes,
} from '@nocobase/app-server/router';
import {
  AUTHORIZATION_API_TAGS as tags,
  AuthorizationOptionsSchema,
  authorizationToken,
  requireAuthorization,
  inspectorGuard,
  settingsRouteError,
} from '@nocobase/app-plugin-authorization/server/route-kit';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';

// Application change (ITAM, 2026-12-18): the catalogue is read once and
// kept, not described Collection by Collection on every request; and it
// lists every registered Collection, which the plugin's leaves out when it is
// registered connection-qualified (`main.devices`), as this application's are
// (`withRegisteredCollections`).
import { cachedAuthorizationOptions } from '../../../../../providers/authorization-options.js';

const authorizationListInspectorOptions: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes(({ container }) => {
    const host = container.resolve(authorizationToken);
    const database = container.resolve(databaseManagerToken);

    return new Hono().onError(settingsRouteError()).get(
      '/authorization/inspector/options',
      requireAuthorization(container),

      inspectorGuard,
      describeRoute({
        tags,
        summary: 'List what the permission inspector can check',
        operationId: 'authorizationListInspectorOptions',
        description:
          'The workspace catalogue the inspector picks resources and actions from. Requires an unrestricted role.',
        responses: {
          200: dataResponse(AuthorizationOptionsSchema),
          ...apiErrorResponses,
        },
      }),
      async (context) =>
        context.json({
          data: await cachedAuthorizationOptions(host, { inspector: database }),
        }),
    );
  });

export default authorizationListInspectorOptions;
