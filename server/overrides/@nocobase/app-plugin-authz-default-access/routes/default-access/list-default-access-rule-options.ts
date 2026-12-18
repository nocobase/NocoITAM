// Ejected from @nocobase/app-plugin-authz-default-access@1.0.0-beta.27: server/routes/default-access/list-default-access-rule-options.ts (sha256:fa4a9f7098af) units: authorizationListDefaultAccessRuleOptions
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import type { AppApiRouteContribution } from '@nocobase/app-server/router';
import {
  getRules,
  translateDefaultAccessError,
  DEFAULT_ACCESS_SETTINGS,
} from '@nocobase/app-plugin-authz-default-access/server/route-kit';
import {
  apiErrorResponses,
  dataResponse,
  describeRoute,
  defineApiRoutes,
} from '@nocobase/app-server/router';
import { AUTHORIZATION_API_TAGS as tags } from '@nocobase/app-plugin-authorization/server/extension';
import {
  AuthorizationOptionsSchema,
  authorizationToken,
  requireAuthorization,
  settingsGuard,
  settingsRouteError,
} from '@nocobase/app-plugin-authorization/server/route-kit';
import { Hono } from 'hono';

// Application change (ITAM, 2026-12-18): the catalogue is read once and
// kept, not described Collection by Collection on every request.
import { cachedAuthorizationOptions } from '../../../../../providers/authorization-options.js';

const authorizationListDefaultAccessRuleOptions: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes(({ container }) => {
    if (!container.has(authorizationToken)) return new Hono();
    const host = container.resolve(authorizationToken);
    const api = getRules(host);
    if (!api) return new Hono();

    return new Hono()
      .onError(settingsRouteError(translateDefaultAccessError))
      .get(
        '/authorization/defaultAccess/options',
        requireAuthorization(container),

        settingsGuard(DEFAULT_ACCESS_SETTINGS, 'read'),
        describeRoute({
          tags,
          summary: `List what a default access rule can target`,
          operationId: 'authorizationListDefaultAccessRuleOptions',
          description: `The workspace catalogue narrowed to composites with data scopes, which is all a rule can target, with the subject types, record access definitions and collections the settings page offers. Requires \`settings:authorization.default-access\` \`read\`.`,
          responses: {
            200: dataResponse(AuthorizationOptionsSchema),
            ...apiErrorResponses,
          },
        }),
        async (context) =>
          context.json({
            data: await cachedAuthorizationOptions(host, { rules: true }),
          }),
      );
  });

export default authorizationListDefaultAccessRuleOptions;
