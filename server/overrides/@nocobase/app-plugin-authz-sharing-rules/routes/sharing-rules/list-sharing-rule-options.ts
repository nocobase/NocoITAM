// Ejected from @nocobase/app-plugin-authz-sharing-rules@1.0.0-beta.26: server/routes/sharing-rules/list-sharing-rule-options.ts (sha256:34b18e5f921b) units: authorizationListSharingRuleOptions
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import type { AppApiRouteContribution } from '@nocobase/app-server/router';
import {
  getRules,
  SHARING_RULES_SETTINGS,
} from '@nocobase/app-plugin-authz-sharing-rules/server/route-kit';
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

const authorizationListSharingRuleOptions: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes(({ container }) => {
    if (!container.has(authorizationToken)) return new Hono();
    const host = container.resolve(authorizationToken);
    const api = getRules(host);
    if (!api) return new Hono();

    return new Hono().onError(settingsRouteError()).get(
      '/authorization/sharingRules/options',
      requireAuthorization(container),

      settingsGuard(SHARING_RULES_SETTINGS, 'read'),
      describeRoute({
        tags,
        summary: `List what a sharing rule can target`,
        operationId: 'authorizationListSharingRuleOptions',
        description: `The workspace catalogue narrowed to composites with data scopes, which is all a rule can target, with the subject types, record access definitions and collections the settings page offers. Requires \`settings:authorization.sharing-rules\` \`read\`.`,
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

export default authorizationListSharingRuleOptions;
