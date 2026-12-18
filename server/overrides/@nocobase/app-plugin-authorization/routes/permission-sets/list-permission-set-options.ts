// Ejected from @nocobase/app-plugin-authorization@1.0.0-beta.46: server/routes/permission-sets/list-permission-set-options.ts (sha256:2aa306577867) units: authorizationListPermissionSetOptions
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import type { AppApiRouteContribution } from '@nocobase/app-server/router';
import {
  AuthorizationOptionsSchema,
  AUTHORIZATION_API_TAGS as tags,
  authorizationToken,
  requireAuthorization,
  settingsGuard,
  settingsRouteError,
  PERMISSION_SETS_SETTINGS,
} from '@nocobase/app-plugin-authorization/server/route-kit';
import {
  apiErrorResponses,
  dataResponse,
  describeRoute,
  defineApiRoutes,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';

// Application change (ITAM, 2026-12-18): the catalogue is read once and
// kept, not described Collection by Collection on every request.
import { cachedAuthorizationOptions } from '../../../../../providers/authorization-options.js';

const authorizationListPermissionSetOptions: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes(({ container }) => {
    const host = container.resolve(authorizationToken);

    return new Hono().onError(settingsRouteError()).get(
      '/authorization/permissionSets/options',
      requireAuthorization(container),

      settingsGuard(PERMISSION_SETS_SETTINGS, 'read'),
      describeRoute({
        tags,
        summary: 'List what a Permission Set can grant',
        operationId: 'authorizationListPermissionSetOptions',
        description:
          'The workspace catalogue: sections, subsections and the grantable resources in each, with the subject types, record access definitions and collections the Permission Set settings page offers. Requires `settings:authorization.permission-sets` `read`.',
        responses: {
          200: dataResponse(AuthorizationOptionsSchema),
          ...apiErrorResponses,
        },
      }),
      async (context) =>
        context.json({ data: await cachedAuthorizationOptions(host) }),
    );
  });

export default authorizationListPermissionSetOptions;
