import {
  pagination,
  checkListBounds,
} from '../../providers/itam/list-limits.js';
import {
  authenticationToken,
  userAdministrationServiceToken,
} from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono, type Context } from 'hono';

import type { ApprovalSubject } from '../../providers/itam/approvals.js';
import {
  errorResponse,
  itamApi,
  principalId,
  type ItamContext,
} from './http.js';
import {
  approverDirectoryToken,
  type ApproverCandidate,
} from '../../providers/itam/approvers.js';

const docs = itamApi('ITAM users');
const PICKER_OPT_OUT =
  "The record forms' people pickers and name lookups; Asset Steward names people through `itam search` and the `…Name` beside each reference id.";
const idsQuery = {
  name: 'ids',
  in: 'query' as const,
  description:
    'Read these users back by id, comma-separated: a name lookup rather than a candidate list.',
  schema: { type: 'string' as const },
};
const qQuery = {
  name: 'q',
  in: 'query' as const,
  description: 'Free text matched against the name.',
  schema: { type: 'string' as const },
};

/** The kinds of request that are approved, as the picker names them. */
const APPROVAL_SUBJECTS: ReadonlySet<string> = new Set([
  'purchaseOrder',
  'disposal',
]);

/**
 * `/api/itam/users`: the people a record may name — its 负责人, an audit's
 * executors — and a name directory for the user ids records already carry.
 * Any signed-in user may ask; it exposes the id, the name, the username and
 * whether the account is disabled — what a person's 关联登录用户 shows, so
 * the sign-in reads as the one it is (2026-10-05) — never the e-mail or
 * anything else of the account. `/api/itam/users/approvers` narrows the candidates to the people
 * who may approve a kind of request, so the submitter picks one rather than
 * guessing.
 */
export const userDirectoryRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const auth = app.container.resolve(authenticationToken);
    const authorization = app.container.resolve(authorizationToken);
    // Who holds what, as the pickers offer people (`approvers.ts`).
    const directory = app.container.resolve(approverDirectoryToken);
    const leftUserIds = (userIds: readonly string[]) =>
      directory.leftUserIds(userIds);
    const rolesOf = () => directory.rolesOf();
    type Holder = ApproverCandidate;

    /**
     * Whom a name lookup asks for: `ids`, comma-separated or repeated, at
     * most ten thousand. Empty when the request is for candidates instead.
     */
    const pickerQuery = (context: Context, url: URL, paged = false) => {
      const ids = url.searchParams
        .getAll('ids')
        .flatMap((value) => value.split(','))
        .map((value) => value.trim())
        .filter(Boolean);
      try {
        checkListBounds(ids);
        return {
          ids,
          ...pagination(
            Number(paged ? (url.searchParams.get('page') ?? 1) : 1),
            Number(
              paged ? (url.searchParams.get('pageSize') ?? 20) : ids.length,
            ),
            100,
          ),
        };
      } catch (error) {
        return errorResponse(context as unknown as ItamContext, error);
      }
    };

    /**
     * The users these ids name, whoever they are: a record that already
     * names somebody — a 负责人, an approver, a repair's owner — reads back
     * whoever that is, even when they are no longer a candidate (they left
     * an approver range, lost a set, or never held one, like `root`).
     */
    const usersByIds = async (
      ids: readonly string[],
      options: { q?: string; pageSize?: number; page?: number } = {},
    ) => {
      const pageSize = options.pageSize ?? ids.length;
      if (!app.container.has(userAdministrationServiceToken))
        return { data: [], total: 0, page: 1, pageSize };
      const [page, roles] = await Promise.all([
        app.container.resolve(userAdministrationServiceToken).list({
          userIds: ids,
          ...(options.q ? { search: options.q } : {}),
          pageSize,
          page: options.page ?? 1,
        }),
        rolesOf(),
      ]);
      return {
        data: page.items.map((user) => ({
          id: user.id,
          name: user.name,
          username: user.username ?? null,
          disabled: Boolean(user.disabledAt),
          roles: roles.get(user.id) ?? [],
        })),
        total: page.total,
        page: page.page,
        pageSize: page.pageSize,
      };
    };

    /**
     * Who a record may name, or the names of the ids a record already holds.
     *
     * Picking somebody — a 负责人, a purchase order's or a disposal's
     * included, an audit's executors — offers the people in IT and nobody
     * else (2026-10-05): employees do not sign in, so an account belongs to
     * this register only through one of its permission sets, and "in IT" is
     * whoever holds a business operation of this application
     * (`itam.<collection>`) rather than a role name or a department. `root`
     * holds none, so the platform's administrator is not offered either; a
     * leaver is not offered, the way they cannot be assigned a device.
     *
     * Asked for `ids`, this is a name lookup and answers for anybody: a
     * record that already names somebody must read back whoever that is.
     */
    router.get(
      '/itam/users',
      auth.required(),
      docs.closedRead({
        summary: 'List the people a record may name',
        operationId: 'listItamUsers',
        description:
          'Whoever holds an ITAM business operation and has not left; asked for `ids`, the names of those users, whoever they are.',
        parameters: [
          idsQuery,
          qQuery,
          {
            name: 'filter[purchaseOwner]',
            in: 'query',
            description: 'Only active users who can update purchase orders.',
            schema: { type: 'boolean' },
          },
          {
            name: 'page',
            in: 'query',
            schema: { type: 'integer', minimum: 1 },
          },
          {
            name: 'pageSize',
            in: 'query',
            schema: { type: 'integer', minimum: 1, maximum: 100 },
          },
        ],
        optOut: PICKER_OPT_OUT,
      }),
      async (context) => {
        const url = new URL(context.req.url);
        const query = pickerQuery(context, url, true);
        if (query instanceof Response) return query;
        const { ids, page: pageNumber, pageSize } = query;
        const q = url.searchParams.get('q') ?? undefined;
        if (ids.length > 0)
          return context.json(
            await usersByIds(ids, { q, pageSize, page: pageNumber }),
          );
        if (!app.container.has(userAdministrationServiceToken))
          return context.json({ data: [], total: 0, page: 1, pageSize: 0 });
        const users = app.container.resolve(userAdministrationServiceToken);
        const empty = { data: [], total: 0, page: pageNumber, pageSize };
        const roles = await directory.rolesOf(
          url.searchParams.get('filter[purchaseOwner]') === 'true',
        );
        const left = await leftUserIds([...roles.keys()]);
        const candidates = [...roles.keys()].filter((id) => !left.has(id));
        if (candidates.length === 0) return context.json(empty);
        const page = await users.list({
          userIds: candidates,
          status: 'enabled',
          ...(q ? { search: q } : {}),
          pageSize,
          page: pageNumber,
        });
        const data = page.items.map((user) => ({
          id: user.id,
          name: user.name,
          username: user.username ?? null,
          disabled: false,
          roles: roles.get(user.id) ?? [],
        }));
        return context.json({
          data,
          total: page.total,
          page: page.page,
          pageSize: page.pageSize,
        });
      },
    );

    const holdersOf = (resource: string, action: string, q: string) =>
      directory.holders(resource, action, q);
    const listed = (data: Holder[]) => ({
      data,
      total: data.length,
      page: 1,
      pageSize: data.length,
    });

    router.get(
      '/itam/users/approvers',
      auth.required(),
      // Who is reading (`principalId`), so they are not offered themselves.
      authorization.middleware(),
      docs.closedRead({
        summary: 'List who may approve a request',
        operationId: 'listItamApprovers',
        description:
          "Narrowed by the kind's approver range; the reader only when nobody else may approve. Asked for `ids`, the names of those users, whoever they are, without `filter[subject]`.",
        parameters: [
          {
            name: 'filter[subject]',
            in: 'query',
            description:
              'The kind of request; required for the candidate list, not for an `ids` lookup.',
            schema: { type: 'string', enum: [...APPROVAL_SUBJECTS] },
          },
          {
            name: 'filter[recordId]',
            in: 'query',
            description:
              'A request already created: the range it was created under.',
            schema: { type: 'string' },
          },
          idsQuery,
          qQuery,
        ],
        optOut: PICKER_OPT_OUT,
      }),
      async (context) => {
        const url = new URL(context.req.url);
        // Asked for ids, this is a name lookup rather than a candidate list:
        // the approver a request already names reads back, the reader
        // included, whether or not they are still in the range, and with or
        // without `filter[subject]` — the reference lookup sends ids alone.
        const query = pickerQuery(context, url);
        if (query instanceof Response) return query;
        const { ids } = query;
        if (ids.length > 0) return context.json(await usersByIds(ids));
        const subject = url.searchParams.get('filter[subject]') ?? '';
        if (!APPROVAL_SUBJECTS.has(subject)) return context.json(listed([]));
        // Whoever holds the approval, narrowed by the kind's approver range
        // (设置 → 基本设置; disposals 2026-10-18, purchase orders 2026-10-19). The
        // reader is offered only when nobody else may approve (2026-10-30):
        // an Asset Manager who is the only one still asks themselves, as since
        // 2026-09-27, but with a colleague to ask, asks them.
        // For a request already created (`filter[recordId]`), the range
        // it was created under, which its submission is checked against
        // (2026-11-23); for a new one, the range as it stands.
        const range = await directory.rangeFor(
          subject as ApprovalSubject,
          url.searchParams.get('filter[recordId]') || undefined,
        );
        const candidates = await directory.approversFor(
          subject as ApprovalSubject,
          url.searchParams.get('q') ?? '',
          range,
        );
        const reader = principalId(context as unknown as ItamContext);
        const others = candidates.filter(
          (candidate) => candidate.id !== reader,
        );
        const anyOther = (
          await directory.approversFor(subject as ApprovalSubject, '', range)
        ).some((candidate) => candidate.id !== reader);
        return context.json(listed(anyOther ? others : candidates));
      },
    );

    // Who a repair may be made the responsibility of: whoever may finish
    // one, which the deployment's sets decide.
    router.get(
      '/itam/users/repair-owners',
      auth.required(),
      docs.closedRead({
        summary: 'List who a repair may be the responsibility of',
        operationId: 'listItamRepairOwners',
        description: 'Whoever may complete a repair.',
        parameters: [idsQuery, qQuery],
        optOut: PICKER_OPT_OUT,
      }),
      async (context) => {
        const url = new URL(context.req.url);
        // Asked for particular ids, this is a name lookup, not a candidate
        // list: the owner a repair already holds must read back even when
        // they are not a candidate now — `root` belongs to no permission set
        // of this application's, and a set may be changed after the fact.
        const query = pickerQuery(context, url);
        if (query instanceof Response) return query;
        const { ids } = query;
        if (ids.length > 0) return context.json(await usersByIds(ids));
        return context.json(
          listed(
            await holdersOf(
              'itam.repairs',
              'complete',
              url.searchParams.get('q') ?? '',
            ),
          ),
        );
      },
    );
    // Register the specific picker routes before the general user lookup.
    for (const [path, summary, operationId] of [
      [
        '/itam/users/repair-owners/:id',
        "Get a repair owner's name",
        'getItamRepairOwner',
      ],
      [
        '/itam/users/approvers/:id',
        "Get an approver's name",
        'getItamApprover',
      ],
      ['/itam/users/:id', "Get a user's name", 'getItamUser'],
    ] as const) {
      router.get(
        path,
        auth.required(),
        docs.closedRead({
          summary,
          operationId,
          errors: [404],
          optOut: PICKER_OPT_OUT,
        }),
        async (context) => {
          if (!app.container.has(userAdministrationServiceToken))
            return context.json(
              { code: 'NOT_FOUND', message: 'Not found' },
              404,
            );
          const user = await app.container
            .resolve(userAdministrationServiceToken)
            .get(context.req.param('id'));
          return user
            ? context.json({ data: { id: user.id, name: user.name } })
            : context.json({ code: 'NOT_FOUND', message: 'Not found' }, 404);
        },
      );
    }

    return router;
  });
