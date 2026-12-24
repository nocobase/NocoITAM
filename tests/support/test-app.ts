import { AuthorizationDeniedError } from '@nocobase/authorization/core';
import path from 'node:path';

import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import type { Application } from '@nocobase/app-server/application';
import { createSeeder, databaseManagerToken } from '@nocobase/db';
import { ServiceContainer } from '@nocobase/service-provider';
import { Hono, type MiddlewareHandler } from 'hono';

import {
  databaseActionOf,
  ITAM_RESOURCES,
} from '../../server/providers/itam/authz-resources.js';
import { findItamCollection } from '../../server/providers/itam/collections.js';
import importExport from '@nocobase/app-plugin-import-export/server';
import globalSearch from '@nocobase/app-plugin-global-search/server';
import ItamProvider from '../../server/providers/itam/index.js';
import { registerItamImportExport } from '../../server/providers/itam/import-export.js';
import { registerItamGlobalSearch } from '../../server/providers/itam/global-search.js';
import { requireTestUser } from './test-auth.js';
import { createTestDatabase, type TestDatabase } from './test-database.js';

/**
 * A container with an in-memory database, the ITAM services, and test
 * doubles for authentication and authorization. Requests identify themselves
 * with `x-test-user` and `x-test-role`; the authorization double grants by
 * role so route tests cover the 401 / 403 / 200 boundary without the plugin's
 * own permission tables.
 */
type TestRole =
  | 'peopleAndReminders'
  | 'devicesOnly'
  | 'hiddenRepairCost'
  | 'oneDevice'
  | 'parentsOnly'
  | 'masked'
  | 'outsideAssets'
  | 'scoped'
  | 'hiddenFile'
  | 'employee'
  | 'support'
  | 'manager'
  | 'noCost'
  | 'root'
  | 'noRelated'
  | 'outsideRelated'
  | 'limitedDetails'
  | 'outsideParent';

const related = new Set(['main.approvals', 'main.repairs', 'main.disposals']);

// Employees hold no collection grants of their own in this double; their
// pages read through the programmatic scope instead.
/** The actions a Collection owns; every other one is a business operation. */
const CRUD_ACTIONS = new Set(['read', 'create', 'update', 'delete']);

const ROLE_GRANTS: Readonly<
  Record<TestRole, (resource: string, action: string) => boolean>
> = {
  employee: () => false,
  // IT support is the asset manager minus deciding a request and
  // destroying a record, as the seeds derive it (`minusApprovalAndDeletion`).
  // It used to grant only `read`, which never matched the seeded role.
  support: (_resource, action) => action !== 'approve' && action !== 'delete',
  manager: () => true,
  peopleAndReminders: (resource) =>
    ['main.people', 'main.reminders'].includes(resource),
  devicesOnly: (resource) =>
    ['main.devices', 'main.reminders', 'main.people'].includes(resource),
  hiddenRepairCost: () => true,
  oneDevice: () => true,
  parentsOnly: (id) =>
    ![
      'main.stockHoldings',
      'main.entitlementSeats',
      'main.auditItems',
    ].includes(id),
  masked: () => true,
  outsideAssets: () => true,
  scoped: () => true,
  hiddenFile: () => true,
  // A manager's grants whose reads leave out each collection's cost fields
  // (`costFields` in `collections.ts`): no seeded role reads that way since
  // IT support was given the costs (2026-10-05), but a permission set an
  // administrator writes may, and the narrowing is still the routes' job.
  noCost: () => true,
  noRelated: (resource, action) => action === 'read' && !related.has(resource),
  outsideRelated: (_, action) => action === 'read',
  outsideParent: (_, action) => action === 'read',
  limitedDetails: (_, action) => action === 'read',
  // The platform's administrator set: unrestricted, which the snapshot says
  // (`isUnrestricted` in `server/routes/itam/http.ts`).
  root: () => true,
};

/** What a `read` decision lets this role see of a collection. */
const readOutput = (role: TestRole, resourceId: string): '*' | string[] => {
  if (role === 'hiddenRepairCost' && resourceId === 'main.repairs')
    return findItamCollection('repairs')!.fields.filter(
      (key) => key !== 'cost',
    );
  if (role === 'masked') {
    const definition = findItamCollection(resourceId.replace(/^main\./, ''));
    const hidden = [
      'name',
      'account',
      'deviceNo',
      'serialNo',
      'unitPrice',
      'cost',
      'quantity',
      'deviceId',
      'stockItemId',
      'categoryId',
      'modelId',
      'departmentId',
      'assigneeId',
      'holderId',
    ];
    return definition?.fields.filter((key) => !hidden.includes(key)) ?? [];
  }
  if (role === 'hiddenFile' && resourceId === 'main.attachmentLinks')
    return ['id'];
  if (role !== 'noCost' && role !== 'limitedDetails') return '*';
  const definition = findItamCollection(resourceId.replace(/^main\./, ''));
  if (!definition) return '*';
  const hidden = new Set(
    role === 'limitedDetails'
      ? [
          'account',
          'faultDescription',
          'amount',
          'approverIds',
          'method',
          'comment',
        ]
      : (definition.costFields ?? []),
  );
  return definition.fields.filter((field) => !hidden.has(field));
};

/** Users the programmatic authorization scope treats as managers. */
const MANAGER_USERS: Set<string> = new Set(['mia', 'ann']);

/**
 * One notification as the services sent it, flattened to what the assertions
 * care about. The plugin takes a message per channel since template beta.43;
 * ITAM sends the in-app one, so the recipient and text are read from there.
 */
interface SentNotification {
  readonly idempotencyKey: string;
  readonly to: { readonly type: string; readonly id: string };
  readonly content: { readonly title?: string; readonly body: string };
}

interface NotificationSendInput {
  readonly idempotencyKey: string;
  readonly messages?: {
    readonly 'in-app'?: {
      readonly to: string;
      readonly title?: string;
      readonly body: string;
    };
  };
}

/** A route contribution the test app mounts under `/api`. */
export interface TestRouteContribution {
  createRouter(app: Application): Hono | Promise<Hono>;
}

export interface TestApp {
  readonly container: ServiceContainer;
  readonly db: TestDatabase;
  readonly app: Application;
  /** Every in-app notification the services sent, in order. */
  readonly notifications: SentNotification[];
  request(
    path: string,
    init?: RequestInit & { readonly user?: string; readonly role?: TestRole },
  ): Promise<Response>;
  mount(contribution: TestRouteContribution, prefix?: string): Promise<void>;
  destroy(): Promise<void>;
}

export async function createTestApp(
  options: { seeds?: boolean } = {},
): Promise<TestApp> {
  const db = await createTestDatabase();
  if (options.seeds) {
    // Seeds read the deployment locale; tests want the English names
    // regardless of the developer's config.yml.
    process.env.APP_DEFAULT_LOCALE ??= 'en-US';
    await createSeeder({
      database: db.database,
      packageName: 'itam',
      directory: path.resolve(process.cwd(), 'database/main/seeds'),
    }).run();
  }

  const container = new ServiceContainer();
  container.instance(databaseManagerToken, db.database);
  const notifications: SentNotification[] = [];
  container.instance(notificationServiceToken, {
    send: async (input: NotificationSendInput) => {
      const message = input.messages?.['in-app'];
      notifications.push({
        idempotencyKey: input.idempotencyKey,
        to: { type: 'user', id: message?.to ?? '' },
        content: { title: message?.title, body: message?.body ?? '' },
      });
      return {
        notificationId: String(notifications.length),
        idempotencyKey: input.idempotencyKey,
        deduplicated: false,
        status: 'completed',
        deliveries: [],
      };
    },
  } as never);

  container.instance(authenticationToken, {
    required: () => requireTestUser,
    optional: () => (async (_context, next) => next()) as MiddlewareHandler,
  } as never);

  const scopeFor = (user: string, role: TestRole) => {
    const allowed = ROLE_GRANTS[role] ?? ROLE_GRANTS.employee;
    const decide = (request: {
      resource: { type: string; id: string };
      action: string;
      params?: { fields?: { input?: readonly string[] | '*' } };
    }) =>
      actionBelongsToResource(request.resource, request.action) &&
      allowed(request.resource.id, request.action) &&
      inputFieldsRegistered(request.resource.id, request.params)
        ? {
            effect: 'conditional',
            reasons: [],
            conditions: {
              type: 'database',
              collection: request.resource.id,
              action: request.action,
              // The plugin's condition shape since template beta.43: a
              // scope (`true` or a filter AST) and the readable fields,
              // with the input / output split under `fieldAccess`.
              scope:
                (role === 'outsideAssets' &&
                  [
                    'main.devices',
                    'main.entitlements',
                    'main.stockItems',
                    'main.models',
                  ].includes(request.resource.id)) ||
                (role === 'outsideRelated' &&
                  related.has(request.resource.id)) ||
                (role === 'outsideParent' &&
                  ['main.purchaseOrders', 'main.disposals'].includes(
                    request.resource.id,
                  ))
                  ? {
                      kind: 'filter',
                      version: 1,
                      collection: request.resource.id,
                      root: {
                        kind: 'condition',
                        path: ['id'],
                        operator: '$eq',
                        value: 'outside',
                      },
                    }
                  : (role === 'oneDevice' &&
                        request.resource.id === 'main.devices') ||
                      role === 'employee' ||
                      (role === 'scoped' &&
                        request.resource.id !== 'main.attachmentLinks')
                    ? {
                        kind: 'filter',
                        version: 1,
                        collection: request.resource.id,
                        root: {
                          kind: 'group',
                          logic: 'and',
                          items: [
                            {
                              kind: 'condition',
                              path: [
                                role === 'scoped' || role === 'oneDevice'
                                  ? 'id'
                                  : 'requesterUserId',
                              ],
                              operator: '$eq',
                              value: user,
                            },
                          ],
                        },
                      }
                    : true,
              fields: [],
              // A grant states one field list per action, so a write
              // decision says nothing about what may be read back: the
              // real plugin reports no output for it. Mirroring that is
              // what makes a route that decides without `decideWith`
              // (which merges the caller's `read` grant) return an empty
              // record here rather than only in the browser.
              fieldAccess: {
                input: '*',
                output:
                  request.action === 'read'
                    ? readOutput(role, request.resource.id)
                    : [],
              },
              allFields: true,
            },
          }
        : { effect: 'deny', reasons: [] };
    return {
      identity: { principal: { type: 'user', id: user }, subjects: [] },
      authorize: async (request: {
        resource: { type: string; id: string };
        action: string;
        params?: {
          fields?: { input?: readonly string[] | '*' };
          operation?: unknown;
        };
      }) => {
        // An operation's grants never join its Collection's since
        // authorization 3.0, so asking the Collection for one is refused.
        if (request.params?.operation) return { effect: 'deny', reasons: [] };
        if (request.resource.type !== 'resource') return decide(request);
        // Its own decision carries the conditions of the Collection it works on.
        if (decide(request).effect === 'deny')
          return { effect: 'deny', reasons: [] };
        const target = {
          resource: {
            type: 'database.collection',
            id: request.resource.id.replace(/^itam\./, 'main.'),
          },
          action: databaseActionOf(request.action),
        };
        return {
          effect: 'conditional',
          reasons: [],
          conditions: {
            type: 'resource',
            checks: [{ ...target, decision: decide(target) }],
          },
        };
      },
      can: async (request: {
        resource: { type: string; id: string };
        action: string;
      }) => allowed(request.resource.id, request.action),
      snapshot: async () => ({
        unrestricted: role === 'root',
        permissions: [],
      }),
      // A settings item (`requireGrant` in `server/routes/itam/http.ts`):
      // refused with the plugin's own error, whose response is the 403.
      require: async (request: {
        resource: { type: string; id: string };
        action: string;
      }) => {
        if (!allowed(request.resource.id, request.action))
          throw new AuthorizationDeniedError({ effect: 'deny', reasons: [] });
      },
    };
  };
  /**
   * A Collection owns `read`, `create`, `update` and `delete` and nothing
   * else: since template beta.43 the real authorizer answers any other action
   * on one with `UNKNOWN_DATABASE_RESOURCE_OR_ACTION`. A business operation
   * (`assign`, `issue`, `approve`…) is asked for on the resource
   * declared for it in `server/providers/itam/authz-resources.ts`. Mirroring both halves
   * here is what makes a route that asks the wrong one fail in tests rather
   * than in the browser.
   */
  const actionBelongsToResource = (
    resource: { type: string; id: string },
    action: string,
  ): boolean => {
    if (resource.type === 'resource')
      return (
        ITAM_RESOURCES.some((declared) => declared.id === resource.id) &&
        (findItamCollection(
          resource.id.replace(/^itam\./, ''),
        )?.actions.includes(action) ??
          false)
      );
    return CRUD_ACTIONS.has(action);
  };

  // The real authorizer decides field by field and only knows a collection's
  // registered fields, so an input key that is not one (a relation such as
  // `deviceIds`) is denied outright. Mirror that so routes cannot pass one.
  const inputFieldsRegistered = (
    resourceId: string,
    params: { fields?: { input?: readonly string[] | '*' } } | undefined,
  ): boolean => {
    const input = params?.fields?.input;
    if (!Array.isArray(input)) return true;
    const definition = findItamCollection(resourceId.replace(/^main\./, ''));
    if (!definition) return true;
    return input.every((field) => definition.fields.includes(field));
  };
  const authzMiddleware: MiddlewareHandler = async (context, next) => {
    const user = context.req.header('x-test-user') ?? 'anonymous';
    const role = (context.req.header('x-test-role') ?? 'employee') as TestRole;
    context.set('authz', scopeFor(user, role));
    await next();
  };
  // Programmatic scopes (AI actions run outside a request): users named in
  // MANAGER_USERS are managers, everyone else an employee.
  container.instance(authorizationToken, {
    middleware: () => authzMiddleware,
    subjects: { resolveFor: async () => [] },
    for: (identity: { principal: { id: string } }) =>
      scopeFor(
        identity.principal.id,
        MANAGER_USERS.has(identity.principal.id) ? 'manager' : 'employee',
      ),
  } as never);

  const app = { container } as unknown as Application;
  new ItamProvider(app).register();
  // The import-export plugin and ITAM's collections on it, which the providers'
  // boot registers in the application and its shutdown releases, as destroy does.
  for (const Provider of importExport.serviceProviders ?? [])
    new Provider(app).register();
  const releaseImportExport = registerItamImportExport(container);
  // The global search plugin and ITAM's groups on it, the same way.
  for (const Provider of globalSearch.serviceProviders ?? [])
    new Provider(app).register();
  const releaseGlobalSearch = registerItamGlobalSearch(container);

  const root = new Hono();
  root.onError((error, context) => {
    // An error that carries its own response (the authorization plugin's
    // denial) answers with it, as the application server does.
    if ('getResponse' in error && typeof error.getResponse === 'function')
      return (error as { getResponse(): Response }).getResponse();
    console.error(error);
    return context.json({ code: 'INTERNAL', message: String(error) }, 500);
  });
  return {
    container,
    db,
    app,
    notifications,
    async mount(contribution, prefix = '/api') {
      root.route(prefix, await contribution.createRouter(app));
    },
    async request(requestPath, init = {}) {
      const { user, role, headers, ...rest } = init;
      return root.request(requestPath, {
        ...rest,
        headers: {
          ...(headers as Record<string, string> | undefined),
          ...(user ? { 'x-test-user': user } : {}),
          ...(role ? { 'x-test-role': role } : {}),
        },
      });
    },
    destroy: async () => {
      releaseImportExport();
      releaseGlobalSearch();
      await db.destroy();
    },
  };
}

export const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/** The global search plugin's route, `/api/globalSearch/records`, which ITAM's lists answer. */
export const globalSearchRoutes: TestRouteContribution = (globalSearch.routes ??
  [])[0] as TestRouteContribution;

/** The import-export plugin's routes, `/api/importExport/*`, which ITAM's CSV import and export run on. */
export const importExportRoutes: TestRouteContribution = (importExport.routes ??
  [])[0] as TestRouteContribution;
