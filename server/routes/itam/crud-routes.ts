import { readableFields } from '../../providers/itam/read-visibility.js';
import type {
  AuthorizationEnv,
  DatabaseAuthorizationConditions,
  DatabaseAuthorizationParams,
} from '@nocobase/app-plugin-authorization/server';
import { apiValidator } from '@nocobase/app-server/router';
import { Hono, type MiddlewareHandler } from 'hono';

import type { ZodObject, ZodRawShape } from 'zod';

import type {
  ListOptions,
  ListResult,
  Row,
} from '../../providers/itam/collection-query.js';
import type {
  DeleteImpact,
  DeleteOptions,
} from '../../providers/itam/errors.js';
import type { HistoryService } from '../../providers/itam/history.js';
import type { OperationContext } from '../../providers/itam/devices.js';
import {
  LIST_QUERY,
  TABLE_QUERY,
  OPT_OUT,
  decideFor,
  errorResponse,
  requireDeleteTarget,
  visibleImpact,
  deleteError,
  historyQuery,
  historyResponse,
  isUnrestricted,
  operationContextOf,
  pageResponse,
  parseListOptions,
  readJsonObject,
  recordResponse,
  type ItamApi,
  type ItamContext,
  type ItamRouteDoc,
  maybeDecide,
} from './http.js';

/**
 * How a domain's generic routes are declared (2026-12-11): the words its
 * summaries, operation ids and commands are made of, and the business action
 * its reads need on the command line. Its list, record and history are open
 * to Asset Steward; delete-impact and every write are not.
 */
interface CrudApi {
  readonly docs: ItamApi;
  /** In a summary: `device`, `purchase order`. */
  readonly noun: string;
  readonly nouns: string;
  /** In an operation id: `Device`, `PurchaseOrder`. */
  readonly name: string;
  readonly names: string;
  /** The command's first word: `devices`, `purchase-orders`. */
  readonly command: string;
  /** What reading needs on the command line (`providers/itam-agents/actions.ts`). */
  readonly action: string;
}

/**
 * The CRUD surface every ITAM domain exposes: list, get, history,
 * delete-impact, create, update, delete. Domain-specific operations are
 * registered on the returned router by the caller.
 */
interface CrudService {
  list(
    options: ListOptions,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<ListResult>;
  get(
    id: string,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row | undefined>;
  create(
    input: Row,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row>;
  update(
    id: string,
    input: Row,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row>;
  deleteImpact(id: string, options?: DeleteOptions): Promise<DeleteImpact>;
  delete(
    id: string,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
    options?: DeleteOptions,
  ): Promise<void>;
}

export interface CrudRoutesOptions {
  readonly collection: string;
  readonly api: CrudApi;
  readonly service: CrudService;
  readonly history: HistoryService;
  readonly createSchema: ZodObject<ZodRawShape>;
  readonly updateSchema?: ZodObject<ZodRawShape>;
  /**
   * Create-time inputs that are relations, not fields of the collection
   * (a disposal's `deviceIds`): validated by the schema, applied by the
   * service, but not part of the field-level authorization decision, which
   * only knows the collection's registered fields.
   */
  readonly relationInputs?: readonly string[];
  // Authentication and authorization middleware; typed loosely because the
  // two plugins declare different Hono environments for the same context.
  readonly middleware: readonly MiddlewareHandler<any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** Replaces the generic list when the service needs the caller (e.g. "mine" views). */
  readonly list?: (
    context: ItamContext,
    options: ListOptions,
    conditions: DatabaseAuthorizationConditions,
  ) => Promise<ListResult>;
  /** Paths registered before the generic `/:id` routes, e.g. `/stats`. */
  readonly before?: (
    routes: Hono<AuthorizationEnv>,
    helpers: CrudHelpers,
  ) => void;
}

interface CrudHelpers {
  readonly decide: (
    context: ItamContext,
    action: string,
    params?: DatabaseAuthorizationParams,
  ) => Promise<DatabaseAuthorizationConditions>;
  readonly operationContext: (context: ItamContext) => OperationContext;
  readonly operation: (
    path: string,
    action: string,
    doc: ItamRouteDoc,
    run: (
      context: ItamContext,
      id: string,
      body: Record<string, unknown>,
      conditions: DatabaseAuthorizationConditions,
    ) => Promise<unknown>,
  ) => void;
}

export function createOperation(
  routes: Hono<AuthorizationEnv>,
  docs: ItamApi,
  decide: CrudHelpers['decide'],
): CrudHelpers['operation'] {
  return (path, action, doc, run) => {
    routes.post(`/:id/${path}`, docs.write(doc), async (context) => {
      try {
        const body =
          context.req.header('content-length') === '0' ||
          !context.req.header('content-type')
            ? {}
            : await readJsonObject(context);
        const conditions = await decide(context, action);
        return context.json({
          data: await run(context, context.req.param('id'), body, conditions),
        });
      } catch (error) {
        return errorResponse(context, error);
      }
    });
  };
}

export function createCrudRoutes(
  options: CrudRoutesOptions,
): Hono<AuthorizationEnv> {
  const routes = new Hono<AuthorizationEnv>();
  routes.use(
    '*',
    ...(options.middleware as MiddlewareHandler<AuthorizationEnv>[]),
  );

  const { api } = options;
  const { docs } = api;
  const a = (noun: string) => (/^[aeiou]/.test(noun) ? 'an' : 'a');
  const one = `${a(api.noun)} ${api.noun}`;

  const decide: CrudHelpers['decide'] = async (context, action, params) =>
    decideFor(context, options.collection, action, params);

  const operationContext: CrudHelpers['operationContext'] = (context) =>
    operationContextOf(context);
  const operation = createOperation(routes, docs, decide);
  const helpers: CrudHelpers = { decide, operationContext, operation };

  routes.get(
    '/',
    docs.read({
      summary: `List ${api.nouns}`,
      operationId: `list${api.names}`,
      description: `The ${api.nouns} the reader may read, one page at a time.`,
      parameters: [...LIST_QUERY, ...TABLE_QUERY],
      response: pageResponse(),
      command: `${api.command} list`,
      action: api.action,
    }),
    async (context) => {
      try {
        const conditions = await decide(context, 'read');
        const list = parseListOptions(context, options.collection);
        return context.json(
          options.list
            ? await options.list(context, list, conditions)
            : await options.service.list(list, conditions),
        );
      } catch (error) {
        return errorResponse(context, error);
      }
    },
  );

  options.before?.(routes, helpers);

  routes.get(
    '/:id',
    docs.read({
      summary: `Get ${one}`,
      operationId: `get${api.name}`,
      response: recordResponse(),
      errors: [404],
      command: `${api.command} get`,
      action: api.action,
    }),
    async (context) => {
      try {
        const conditions = await decide(context, 'read');
        const record = await options.service.get(
          context.req.param('id'),
          conditions,
        );
        return record
          ? context.json({ data: record })
          : context.json(
              { code: 'NOT_FOUND', message: 'Record not found' },
              404,
            );
      } catch (error) {
        return errorResponse(context, error);
      }
    },
  );

  routes.get(
    '/:id/history',
    docs.read({
      summary: `List ${one}'s history`,
      operationId: `list${api.name}History`,
      description: `What happened to the ${api.noun} and which fields changed, newest first.`,
      response: historyResponse(),
      errors: [404],
      command: `${api.command} history`,
      action: api.action,
    }),
    apiValidator('query', historyQuery),
    async (context) => {
      try {
        const conditions = await decide(context, 'read');
        const id = context.req.param('id');
        if (!(await options.service.get(id, conditions))) {
          return context.json(
            { code: 'NOT_FOUND', message: 'Record not found' },
            404,
          );
        }
        const subject = { subjectType: options.collection, subjectId: id };
        return context.json(
          await options.history.timeline(subject, {
            ...context.req.valid('query'),
            fields: readableFields(subject.subjectType, conditions),
            allFields: conditions.fieldAccess?.output === '*',
            read: (name) => maybeDecide(context, name, 'read'),
          }),
        );
      } catch (error) {
        return errorResponse(context, error);
      }
    },
  );

  routes.get(
    '/:id/delete-impact',
    docs.closedRead({
      summary: `Show what deleting ${one} affects`,
      operationId: `get${api.name}DeleteImpact`,
      optOut: OPT_OUT.deleteImpact,
    }),
    async (context) => {
      try {
        const id = context.req.param('id');
        await requireDeleteTarget(context, options.collection, id, (grant) =>
          options.service.get(id, grant),
        );
        const impact = await options.service.deleteImpact(id, {
          unrestricted: await isUnrestricted(context),
        });
        return context.json({ data: await visibleImpact(context, impact) });
      } catch (error) {
        return errorResponse(context, error);
      }
    },
  );

  routes.post(
    '/',
    docs.write({
      summary: `Create ${one}`,
      operationId: `create${api.name}`,
      body: options.createSchema,
      response: recordResponse(),
      created: true,
      errors: [409],
    }),
    async (context) => {
      try {
        const input = options.createSchema
          .strict()
          .parse(await readJsonObject(context)) as Row;
        const conditions = await decide(context, 'create', {
          fields: {
            input: Object.keys(input).filter(
              (key) => !options.relationInputs?.includes(key),
            ),
          },
        });
        return context.json(
          {
            data: await options.service.create(
              input,
              operationContext(context),
              conditions,
            ),
          },
          201,
        );
      } catch (error) {
        return errorResponse(context, error);
      }
    },
  );

  const updateSchema = options.updateSchema ?? options.createSchema.partial();
  routes.patch(
    '/:id',
    docs.write({
      summary: `Update ${one}`,
      operationId: `update${api.name}`,
      body: updateSchema,
      response: recordResponse(),
      errors: [409],
    }),
    async (context) => {
      try {
        const schema = updateSchema;
        const input = schema
          .strict()
          .parse(await readJsonObject(context)) as Row;
        if (Object.keys(input).length === 0) {
          return context.json(
            { code: 'VALIDATION', message: 'Nothing to update' },
            400,
          );
        }
        const conditions = await decide(context, 'update', {
          fields: { input: Object.keys(input) },
        });
        return context.json({
          data: await options.service.update(
            context.req.param('id'),
            input,
            operationContext(context),
            conditions,
          ),
        });
      } catch (error) {
        return errorResponse(context, error);
      }
    },
  );

  routes.delete(
    '/:id',
    docs.write({
      summary: `Delete ${one}`,
      operationId: `delete${api.name}`,
      errors: [409],
    }),
    async (context) => {
      try {
        const conditions = await decide(context, 'delete');
        await options.service.delete(
          context.req.param('id'),
          operationContext(context),
          conditions,
          { unrestricted: await isUnrestricted(context) },
        );
        return context.json({ data: { deleted: 1 } });
      } catch (error) {
        return deleteError(context, error);
      }
    },
  );

  return routes;
}
