import type { AuthorizationEnv } from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';

import {
  asConditions,
  resourceIdOf,
} from '../../providers/itam/authz-resources.js';
import {
  exportAction,
  ITAM_SETTINGS_RESOURCE,
} from '../../providers/itam/collections.js';
import { settingsServiceToken } from '../../providers/index.js';
import { aiLanguageToken } from '../../providers/itam/ai-language.js';
import { shippedGuidance } from '../../providers/itam/business-guidance.js';
import {
  DEFAULT_ITAM_SETTINGS,
  type ItamSettingsKey,
} from '../../providers/itam/settings.js';
import {
  ItamRecord,
  errorResponse,
  itamAccess,
  itamApi,
  maybeDecide,
  principalId,
  readJsonObject,
  requireGrant,
} from './http.js';
import { ValidationError } from '../../providers/itam/errors.js';

/**
 * ITAM configuration. `GET /api/itam/settings` returns the whole document,
 * which every signed-in user may read: thresholds and numbering shape what
 * pages show. Writing needs the `update` grant on the settings resource.
 */
const SETTINGS_KEYS = new Set<string>(Object.keys(DEFAULT_ITAM_SETTINGS));

const docs = itamApi('ITAM settings');

export const settingsRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const routes = new Hono<AuthorizationEnv>();
    const settings = app.container.resolve(settingsServiceToken);

    routes.use('*', ...itamAccess(app.container));

    routes.get(
      '/',
      docs.closedRead({
        summary: 'Get the ITAM settings',
        operationId: 'getItamSettings',
        description:
          'The whole settings document: thresholds, numbering, the currency. Any signed-in person may read it.',
        optOut:
          'Configuration, not business data; Asset Steward reads the thresholds and currency it needs through its `itam context` command.',
      }),
      async (context) => {
        const fallbackFields: string[] = [];
        const data = await settings.all((path) => fallbackFields.push(path));
        return context.json({ data, meta: { fallbackFields } });
      },
    );

    // Database grants carry policies and are absent from the client's
    // permission snapshot, so pages ask here which collection actions the
    // caller holds. The answer only drives what to show; every request is
    // still authorized on its own.
    // The Collection's own actions; everything else is a business operation.
    const CRUD_ACTIONS = new Set(['read', 'create', 'update', 'delete']);
    routes.get(
      '/permissions',
      docs.closedRead({
        summary: 'Check which actions the reader holds on a Collection',
        operationId: 'checkItamPermissions',
        description:
          'For the pages to decide what to show; every request is still authorized on its own. Asked about `update`, `meta.updateFields` names the fields an update may carry, or `*`.',
        parameters: [
          {
            name: 'collection',
            in: 'query',
            required: true,
            schema: { type: 'string' },
          },
          {
            name: 'actions',
            in: 'query',
            required: true,
            description: 'Comma-separated, at most 32.',
            schema: { type: 'string' },
          },
        ],
        errors: [400],
        optOut:
          "The pages' own check of which buttons to show, not business data.",
      }),
      async (context) => {
        const url = new URL(context.req.url);
        const collection = url.searchParams.get('collection') ?? '';
        const actions = (url.searchParams.get('actions') ?? '')
          .split(',')
          .map((action) => action.trim())
          .filter(Boolean)
          .slice(0, 32);
        if (!/^[a-zA-Z]+$/.test(collection) || actions.length === 0) {
          return context.json(
            {
              code: 'VALIDATION',
              message: 'collection and actions are required',
            },
            400,
          );
        }
        const authz = context.get('authz');
        // Database decisions are "conditional" (they carry a record filter and
        // field sets), which `can()` reports as false; treat any non-deny as
        // held. A business operation is asked for on its own resource, the way
        // the route that performs it does (`decideFor` in `http.ts`).
        // A role may update a record and still not write some of its fields:
        // which ones it may, so a page offers no editor the update refuses.
        let update: ReturnType<typeof asConditions>;
        const results = await Promise.all(
          actions.map(async (action) => {
            if (action === 'export')
              return Boolean(
                await maybeDecide(
                  context,
                  collection,
                  exportAction(collection),
                ),
              );
            const decision = await authz.authorize(
              CRUD_ACTIONS.has(action)
                ? {
                    resource: {
                      type: 'database.collection',
                      id: `main.${collection}`,
                    },
                    action,
                  }
                : {
                    resource: {
                      type: 'resource',
                      id: resourceIdOf(collection),
                    },
                    action,
                  },
            );
            if (action === 'update') update = asConditions(decision);
            return decision.effect !== 'deny';
          }),
        );
        return context.json({
          data: Object.fromEntries(
            actions.map((action, index) => [action, results[index] ?? false]),
          ),
          ...(update
            ? { meta: { updateFields: update.fieldAccess?.input ?? '*' } }
            : {}),
        });
      },
    );

    routes.get(
      '/defaultGuidance',
      docs.closedRead({
        summary: 'Get the shipped business guidance',
        operationId: 'getItamDefaultGuidance',
        description:
          'The text an installation starts with, in the AI language: what restoring the default saves. Needs the right to change the ITAM settings.',
        optOut:
          'Configuration for the settings page; agents already read the guidance in force.',
      }),
      requireGrant(ITAM_SETTINGS_RESOURCE, 'update'),
      (context) =>
        context.json({
          data: {
            guidance: shippedGuidance(
              app.container.resolve(aiLanguageToken).current(),
            ),
          },
        }),
    );

    routes.put(
      '/:key',
      docs.write({
        summary: 'Change an ITAM setting',
        operationId: 'setItamSetting',
        description: `\`key\` is one of ${[...SETTINGS_KEYS].join(', ')}; the body is that setting's value. Needs the right to change the ITAM settings.`,
        body: ItamRecord,
      }),
      requireGrant(ITAM_SETTINGS_RESOURCE, 'update'),
      async (context) => {
        const key = context.req.param('key');
        try {
          if (!SETTINGS_KEYS.has(key)) {
            throw new ValidationError('Unknown settings key', 'key');
          }
          const value = await readJsonObject(context);
          const saved = await settings.set(
            key as ItamSettingsKey,
            value,
            principalId(context),
          );
          // New thresholds show on the workbench at once: 需要关注 is
          // computed when read, so there is nothing to recompute here.
          return context.json({ data: saved });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    router.route('/itam/settings', routes);
    return router;
  });
