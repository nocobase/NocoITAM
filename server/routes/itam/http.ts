import {
  pagination,
  checkListBounds,
} from '../../providers/itam/list-limits.js';
import { outputFields } from '../../providers/itam/authz-filter.js';
import {
  authenticationToken,
  type AuthEnv,
} from '@nocobase/app-plugin-authentication';
import {
  agentsToken,
  runIdentityOf,
} from '@nocobase/app-plugin-agents/server/tokens';
import {
  authorizationToken,
  type AuthorizationEnv,
  type DatabaseAuthorizationConditions,
  type DatabaseAuthorizationParams,
} from '@nocobase/app-plugin-authorization/server';
import {
  ApiError,
  apiErrorHandler,
  apiErrorResponses,
  cliRoute,
  dataResponse,
  declaredRouteActionOf,
  describeRoute,
  resolver,
  routeAcceptsScheme,
  type ApiResponseObject,
  type DescribeRouteOptions,
  type OpenAPIV3_1,
} from '@nocobase/app-server/router';
import { parseViewQuery } from '@nocobase/app-plugin-table-views/server';
import { resolveViewFilters } from '@nocobase/app-plugin-table-views/shared';
import type { ServiceContainer } from '@nocobase/service-provider';
import type { Context, MiddlewareHandler } from 'hono';
import { z, type ZodError, type ZodType } from 'zod';

import {
  BusinessRuleError,
  DeleteBlockedError,
  type DeleteImpact,
  type DeleteReference,
  DuplicateValueError,
  RecordNotFoundError,
  UnauthorizedFieldsError,
  ValidationError,
} from '../../providers/itam/errors.js';
import {
  decideWith,
  type Authorize,
} from '../../providers/itam/authz-resources.js';
import { listSourceOf } from '../../providers/itam/list-tables.js';
import type { ListOptions } from '../../providers/itam/master-data.js';

/** Shared HTTP plumbing for the ITAM routes: decisions, query parsing, errors. */
export type ItamContext = Context<AuthorizationEnv>;

export class ForbiddenError extends Error {
  readonly code = 'FORBIDDEN' as const;
}

/**
 * The conditions one request works under: the Collection's own actions
 * directly, a business operation through the resource declared for it. The
 * decision itself is `decideWith` in `providers/itam/authz-resources.ts`,
 * which the AI tools share.
 */
export async function decideFor(
  context: ItamContext,
  collection: string,
  action: string,
  params?: DatabaseAuthorizationParams,
): Promise<DatabaseAuthorizationConditions> {
  const authz = context.get('authz');
  // The plugin's `authorize` is overloaded per resource type; this decision
  // spans two of them, so it is taken through the common shape.
  const authorize = authz.authorize.bind(authz) as unknown as Authorize;
  const conditions = await decideWith(authorize, collection, action, params);
  if (!conditions) throw new ForbiddenError('Not allowed');
  return conditions;
}

/**
 * Refuses a caller who does not hold `action` on `resource` outright — for a
 * settings item, which has no record scope. `require` throws the plugin's
 * `AuthorizationDeniedError`, whose own response is the 403. (The plugin's
 * `guard` middleware, which this replaced, went with authorization
 * 0.2.0-beta.21.)
 */
export const requireGrant =
  (
    resource: { readonly type: string; readonly id: string },
    action: string,
  ): MiddlewareHandler<AuthorizationEnv> =>
  async (context, next) => {
    await context.get('authz').require({ resource, action });
    await next();
  };

// Keep the history default of 30 and the same ceiling as ITAM lists.
const MAX_HISTORY_PAGE_SIZE = 200;
const positiveInteger = (fallback: number) =>
  z.coerce
    .number()
    .catch(fallback)
    .default(fallback)
    .transform((n) => Math.max(1, Math.trunc(n)));

export const historyPageSchema = z.object({
  page: positiveInteger(1).meta({ type: 'integer', minimum: 1, default: 1 }),
  pageSize: positiveInteger(30)
    .transform((size) => Math.min(MAX_HISTORY_PAGE_SIZE, size))
    .meta({
      type: 'integer',
      minimum: 1,
      maximum: MAX_HISTORY_PAGE_SIZE,
      default: 30,
    }),
});

export function historyPage({
  page,
  pageSize,
}: z.infer<typeof historyPageSchema>) {
  return {
    limit: pageSize,
    offset: Math.min(Number.MAX_SAFE_INTEGER, (page - 1) * pageSize),
  };
}

export const historyQuery = historyPageSchema
  .extend({
    kind: z
      .enum(['all', 'events', 'changes'])
      .catch('all')
      .default('all')
      .meta({
        description: 'Events, field changes, or both merged (the default).',
      }),
  })
  .transform(({ kind, ...page }) => ({ ...historyPage(page), kind }));

/** Decides an action on another collection than the route's own (related lists). */
export async function decideCollection(
  context: ItamContext,
  collection: string,
  action: string,
): Promise<DatabaseAuthorizationConditions> {
  return decideFor(context, collection, action);
}

/**
 * The same decision, answered with `undefined` rather than a refusal.
 *
 * For a handler that reads several collections to answer one question and
 * leaves out the ones this caller may not read: refusing the whole request
 * because one of them is beyond them would make the answer depend on the
 * widest grant anybody holds.
 */
export async function maybeDecide(
  context: ItamContext,
  collection: string,
  action: string,
): Promise<DatabaseAuthorizationConditions | undefined> {
  const authz = context.get('authz');
  const authorize = authz.authorize.bind(authz) as unknown as Authorize;
  return (await decideWith(authorize, collection, action)) ?? undefined;
}

/**
 * The context a service writes history with. Each call opens one operation:
 * the id it carries is what lets the timeline fold an event's own field
 * changes into it, so a handler builds it once and passes it down.
 */
export function operationContextOf(
  context: ItamContext,
  extra: Readonly<Record<string, unknown>> = {},
): { readonly actorId: string; readonly operationId: string } & Readonly<
  Record<string, unknown>
> {
  return {
    actorId: principalId(context),
    operationId: crypto.randomUUID(),
    ...extra,
  };
}

/**
 * The caller holds the platform's administrator set, `root` (2026-10-30):
 * the authorization core permits it everything without a grant, and it may
 * delete a record past the business rules that keep a record with a life
 * recorded — only another record still depending on it stops it.
 */
export async function isUnrestricted(context: ItamContext): Promise<boolean> {
  return (await context.get('authz').snapshot()).unrestricted;
}

export function principalId(context: ItamContext): string {
  return context.get('authz').identity.principal.id;
}

/**
 * The query of a list. With `collection`, one of the main lists, it also
 * reads what the reader's table settings send: `conditions` and `orderBy`,
 * refused with 400 when they name a field that list does not offer.
 */
export function parseListOptions(
  context: ItamContext,
  collection?: string,
): ListOptions {
  const url = new URL(context.req.url);
  const params = url.searchParams;
  // `filter={"status":"inUse"}` as the command line sends an object, beside
  // the page's `filter[status]=inUse`; a value that is no object is ignored.
  const filter: Record<string, string | string[]> = jsonFilter(
    params.get('filter'),
  );
  for (const [key, value] of params.entries()) {
    const match = /^filter\[(.+)]$/.exec(key);
    if (!match) continue;
    const field = match[1];
    const existing = filter[field];
    if (existing === undefined) filter[field] = value;
    else if (Array.isArray(existing)) existing.push(value);
    else filter[field] = [existing, value];
  }
  const ids = params
    .getAll('ids')
    .flatMap((item) => item.split(','))
    .filter(Boolean);
  checkListBounds(ids, filter);
  return {
    ...pagination(
      numberParam(params.get('page')),
      numberParam(params.get('pageSize')),
    ),
    sort: params.get('sort') ?? undefined,
    order: params.get('order') === 'desc' ? 'desc' : 'asc',
    q: params.get('q') ?? undefined,
    filter,
    ids: ids.length ? ids : undefined,
    ...(collection ? tableQuery(collection, params) : {}),
  };
}

function tableQuery(
  collection: string,
  params: URLSearchParams,
): Pick<ListOptions, 'conditions' | 'orderBy'> {
  const source = listSourceOf(collection);
  if (!source) return {};
  const query = parseViewQuery(source, {
    filter: params.get('conditions') ?? undefined,
    orderBy: params.get('orderBy') ?? undefined,
  });
  return {
    conditions: resolveViewFilters(source, query.filters),
    orderBy: query.sort,
  };
}

function jsonFilter(value: string | null): Record<string, string | string[]> {
  const filter = Object.create(null) as Record<string, string | string[]>;
  if (!value) return filter;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return filter;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    return filter;
  for (const [field, item] of Object.entries(parsed)) {
    if (Array.isArray(item)) filter[field] = item.map(String);
    else if (item !== null && typeof item !== 'object')
      filter[field] = String(item);
  }
  return filter;
}

function numberParam(value: string | null): number | undefined {
  if (value === null) return undefined;
  return Number(value);
}

export async function readJsonObject(
  context: ItamContext,
): Promise<Record<string, unknown>> {
  const body: unknown = await context.req.json().catch(() => undefined);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('Request body must be a JSON object', 'body');
  }
  return body as Record<string, unknown>;
}

/** Maps domain errors to responses; anything else is rethrown. */
export function errorResponse(context: ItamContext, error: unknown): Response {
  if (
    error instanceof ForbiddenError ||
    error instanceof UnauthorizedFieldsError
  ) {
    return context.json(
      {
        code: 'FORBIDDEN',
        message: error.message,
        ...(error instanceof UnauthorizedFieldsError
          ? { fields: error.fields }
          : {}),
      },
      403,
    );
  }
  if (error instanceof RecordNotFoundError) {
    return context.json({ code: 'NOT_FOUND', message: error.message }, 404);
  }
  if (error instanceof DuplicateValueError) {
    return context.json(
      { code: 'DUPLICATE', message: error.message, field: error.field },
      409,
    );
  }
  if (error instanceof DeleteBlockedError) {
    return context.json(
      { code: 'DELETE_BLOCKED', message: error.message, impact: error.impact },
      409,
    );
  }
  if (error instanceof BusinessRuleError) {
    return context.json(
      { code: 'BUSINESS_RULE', message: error.message, rule: error.rule },
      422,
    );
  }
  if (error instanceof ValidationError) {
    return context.json(
      { code: 'VALIDATION', message: error.message, field: error.field },
      400,
    );
  }
  if (isZodError(error)) {
    return context.json(
      {
        code: 'VALIDATION',
        message: 'Invalid input',
        issues: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      400,
    );
  }
  throw error;
}

function isZodError(error: unknown): error is ZodError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'issues' in error &&
    Array.isArray(error.issues) &&
    (error as { name?: unknown }).name === 'ZodError'
  );
}

// --- Who may call a route, and how it is declared (2026-12-11) -------------

export function itamAuthentication(
  container: ServiceContainer,
): MiddlewareHandler<AuthEnv> {
  const auth = container.resolve(authenticationToken);
  const scoped = auth.required({ scopedKeys: true });
  const unscoped = auth.required();
  return (context, next) =>
    routeAcceptsScheme(context, 'runToken')
      ? scoped(context, next)
      : unscoped(context, next);
}

/**
 * The authentication and authorization every `/api/itam/*` route runs behind,
 * deciding per route from its own declaration (`describeRoute`):
 *
 * - a read declared with `runToken` (`itamApi(...).read`) admits scoped
 *   credentials — an agent's run token, a scoped API key — and a run only
 *   when its agent holds the action the route names (as the commands of
 *   `agent-commands.ts` do; the Agents plugin only filters what it offers);
 * - every other route keeps refusing them: a run token is answered
 *   `403 CREDENTIAL_NOT_ACCEPTED`, a scoped API key `403 SCOPED_KEY_FORBIDDEN`.
 *
 * Whatever the credential, the handler still decides with the person's own
 * grants (`decideFor`), so opening a read to a run never widens it.
 */
export function itamAccess(container: ServiceContainer): MiddlewareHandler[] {
  const run: MiddlewareHandler<AuthEnv> = async (context, next) => {
    const identity = runIdentityOf(context.get('auth'));
    if (!identity) return next();
    const action = declaredRouteActionOf(context);
    const allowed =
      action && container.has(agentsToken)
        ? await container.resolve(agentsToken).gate.allowed(identity)
        : new Set<string>();
    if (action && allowed.has(action)) return next();
    return apiErrorHandler(
      new ApiError({
        status: 'PERMISSION_DENIED',
        reason: 'ACTION_NOT_ALLOWED',
        domain: 'itam',
        message: `This agent may not ${action ?? 'call this route'}.`,
        metadata: { action: action ?? '' },
      }),
      context,
    );
  };
  return [
    itamAuthentication(container),
    container.resolve(authorizationToken).middleware() as MiddlewareHandler,
    run,
  ];
}

/** A read open to Asset Steward: a person's session or API key, or a run. */
const AGENT_READ_SECURITY: OpenAPIV3_1.SecurityRequirementObject[] = [
  { cookieAuth: [] },
  { apiKeyAuth: [] },
  { runToken: [] },
];

/** An ITAM record as the reader may see it. */
export const ItamRecord = z.record(z.string(), z.unknown()).meta({
  ref: 'ItamRecord',
  description:
    'An ITAM record with the fields the reader may read; a reference id often has its `…Name` beside it.',
});

/** What a list answers: one page of records and how many there are in all. */
const ItamPage = z
  .object({
    data: z.array(ItamRecord),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  })
  .meta({ ref: 'ItamPage' });

/** A record's history, newest first: events and field changes. */
const ItamHistoryPage = z
  .object({
    data: z.array(ItamRecord),
    total: z.number().int(),
  })
  .meta({ ref: 'ItamHistoryPage' });

/** A JSON response whose whole body is `schema` (ITAM's lists are not `{ data, meta }`). */
const bodyResponse = (
  schema: ZodType,
  description = 'OK',
): ApiResponseObject => ({
  description,
  content: { 'application/json': { schema: resolver(schema) } },
});

export const pageResponse = (): ApiResponseObject =>
  bodyResponse(ItamPage, 'One page of records');
export const historyResponse = (): ApiResponseObject =>
  bodyResponse(ItamHistoryPage, "One page of the record's history");
export const recordResponse = (): ApiResponseObject => dataResponse(ItamRecord);

/** A parameter as `describeRoute` takes it. */
export type RouteParameter = NonNullable<
  DescribeRouteOptions['parameters']
>[number];

const query = (
  name: string,
  description: string,
  schema: Extract<RouteParameter, { in: string }>['schema'],
): RouteParameter => ({ name, in: 'query', description, schema });

/** The query a list reads (`parseListOptions`). */
export const LIST_QUERY: readonly RouteParameter[] = [
  query('page', 'The page, from 1.', { type: 'integer', minimum: 1 }),
  query('pageSize', 'Rows per page.', { type: 'integer', minimum: 1 }),
  query('sort', 'The field to sort by.', { type: 'string' }),
  query('order', 'The sort direction.', {
    type: 'string',
    enum: ['asc', 'desc'],
  }),
  query('q', 'Free text, matched word by word.', { type: 'string' }),
  query(
    'filter',
    'Exact values by field, as `filter[status]=inUse` (repeat for several) or as one JSON object, `filter={"status":["inUse","onLoan"]}`; a date range is `field:gte` / `field:lte`.',
    { type: 'object', additionalProperties: true },
  ),
  query('ids', 'Only these records, comma-separated ids.', { type: 'string' }),
];

/** What a main list reads besides, from the reader's table settings. */
export const TABLE_QUERY: readonly RouteParameter[] = [
  query(
    'conditions',
    'Conditions that all hold beside `filter`, as a JSON list: `[{"field":"seatCount","op":"gte","value":10}]`. Operators: `eq`, `ne`, `gte`, `lte`, `empty`, `notEmpty`, and `within` for a range of days.',
    { type: 'string' },
  ),
  query(
    'orderBy',
    'Several sorts in place of `sort` and `order`: `status,updatedAt desc`.',
    { type: 'string' },
  ),
];

/**
 * The body of the errors ITAM's handlers answer themselves (`errorResponse`):
 * not the standard error body, which authentication and authorization answer.
 */
const ItamError = z
  .object({
    code: z.enum([
      'VALIDATION',
      'FORBIDDEN',
      'NOT_FOUND',
      'DUPLICATE',
      'DELETE_BLOCKED',
      'BUSINESS_RULE',
    ]),
    message: z.string(),
    field: z.string().optional(),
    fields: z.array(z.string()).optional(),
    rule: z.string().optional(),
    impact: z.unknown().optional(),
    issues: z
      .array(z.object({ path: z.string(), message: z.string() }))
      .optional(),
  })
  .meta({ ref: 'ItamError' });

const ITAM_ERRORS = {
  400: 'The input is invalid (`VALIDATION`).',
  404: 'No such record the reader may see (`NOT_FOUND`).',
  409: 'A value is already taken (`DUPLICATE`) or other records still depend on it (`DELETE_BLOCKED`).',
  422: 'A business rule refuses it (`BUSINESS_RULE`), such as a status it cannot move from.',
} as const;

type ErrorStatus = keyof typeof ITAM_ERRORS;

export interface ItamRouteDoc {
  readonly summary: string;
  readonly operationId: string;
  readonly description?: string;
  /** The JSON body the handler validates. */
  readonly body?: ZodType;
  /** The query (or path) parameters the handler reads. */
  readonly parameters?: readonly RouteParameter[];
  /** The success response; `{ data }` of anything when left out. */
  readonly response?: ApiResponseObject;
  /** Answered `201` rather than `200`. */
  readonly created?: boolean;
  /** ITAM's own error statuses beyond 403 (writes always list 400, 404 and 422). */
  readonly errors?: readonly ErrorStatus[];
}

/**
 * The declarations of one area of `/api/itam` (`tag`), a helper per kind of
 * route; the decision each GET makes about agents is in its own declaration,
 * where `pnpm nocobase openapi check` reads it:
 *
 * - `read`: a record read Asset Steward may make for the person it works
 *   for — `runToken` beside a session and an API key, and a command named
 *   `command` that needs the business action `action` (see
 *   `providers/itam-agents/actions.ts`);
 * - `closedRead`: any other GET, with the reason it stays closed to agents;
 * - `write`: everything else, closed to agents.
 *
 * Only reads are on the command line; the rest stay off it (`cliRoute(false)`):
 * a person changes records in the pages, and Asset Steward proposes a plan.
 */
export function itamApi(tag: string) {
  const declaration = (
    doc: ItamRouteDoc,
    errors: readonly ErrorStatus[] = [],
  ) => ({
    tags: [tag],
    summary: doc.summary,
    operationId: doc.operationId,
    ...(doc.description ? { description: doc.description } : {}),
    ...(doc.parameters ? { parameters: [...doc.parameters] } : {}),
    ...(doc.body
      ? {
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: resolver(doc.body, 'input') },
            },
          },
        }
      : {}),
    responses: {
      [doc.created ? '201' : '200']: doc.response ?? dataResponse(z.unknown()),
      ...apiErrorResponses,
      ...Object.fromEntries(
        [...new Set([...errors, ...(doc.errors ?? [])])].map((status) => [
          String(status),
          bodyResponse(ItamError, ITAM_ERRORS[status]),
        ]),
      ),
    },
  });
  return {
    read: (
      doc: ItamRouteDoc & { readonly action: string; readonly command: string },
    ) =>
      describeRoute({
        ...declaration(doc),
        security: AGENT_READ_SECURITY,
        ...cliRoute({ command: doc.command, action: doc.action }),
      }),
    closedRead: (doc: ItamRouteDoc & { readonly optOut: string }) =>
      describeRoute({
        ...declaration(doc),
        ...cliRoute(false),
        'x-agent-read-opt-out': doc.optOut,
      }),
    write: (doc: ItamRouteDoc) =>
      describeRoute({
        ...declaration(doc, [400, 404, 422]),
        ...cliRoute(false),
      }),
  };
}

export type ItamApi = ReturnType<typeof itamApi>;

/** Why the GETs most areas share stay closed to agents. */
export const OPT_OUT = {
  deleteImpact:
    'Part of deleting a record, which a person confirms in the page; agents do not delete.',
  counts:
    "The list page's tab and filter counts; Asset Steward counts through its `itam stats` command.",
  approvers: 'The approval flow settings, read by the settings page alone.',
} as const;

// Counts are computed across all dependencies so even a hidden reference
// blocks deletion. A count is safe only if the whole group is readable.
export async function visibleImpact(
  context: ItamContext,
  impact: DeleteImpact,
) {
  const visible = async (entries: readonly DeleteReference[]) => {
    const result: DeleteReference[] = [];
    for (const entry of entries) {
      const access = await maybeDecide(context, entry.collection, 'read');
      if (
        access?.scope === true &&
        outputFields(['id', entry.field], access).length === 2
      )
        result.push(entry);
    }
    return result;
  };
  return {
    ...impact,
    references: await visible(impact.references),
    ...(impact.parts ? { parts: await visible(impact.parts) } : {}),
  };
}
export async function deleteError(context: ItamContext, error: unknown) {
  return errorResponse(
    context,
    error instanceof DeleteBlockedError
      ? new DeleteBlockedError(await visibleImpact(context, error.impact))
      : error,
  );
}
export async function requireDeleteTarget(
  context: ItamContext,
  collection: string,
  id: string,
  get: (grant: DatabaseAuthorizationConditions) => Promise<unknown>,
) {
  const grant = await decideFor(context, collection, 'delete');
  const read = await decideFor(context, collection, 'read');
  if (
    !outputFields(['id'], read).length ||
    !(await get(grant)) ||
    (read.scope !== true && !(await get(read)))
  )
    throw new RecordNotFoundError(collection, id);
}
