import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import {
  readableFields,
  relatedFields,
  totalField,
  type ReadDecision,
} from './read-visibility.js';
import { compileAuthzScope, pickFields } from './authz-filter.js';
import {
  decodeRow,
  listCollection,
  type ListOptions,
  type ListResult,
  type Row,
} from './collection-query.js';
import { APPROVALS_COLLECTION } from './collections.js';
import {
  BusinessRuleError,
  RecordNotFoundError,
  ValidationError,
} from './errors.js';
import type { HistoryService } from './history.js';
import type { OperationContext } from './devices.js';

/**
 * One approval record per submitted request: pending → approved | rejected |
 * withdrawn. The approvals plugin decides (`approval-engine.ts`,
 * 2026-12-22); this is ITAM's own record of it, written in the same
 * transaction, which the lists, the to-dos, the lifecycles' guards and
 * 审批助手 read. The
 * submitter names the approver — one person who holds that approval, who may
 * be the submitter: a deployment with one Asset Manager has nobody else to
 * ask, and refusing that left their own requests undecidable (2026-09-27).
 */
export type ApprovalSubject = 'purchaseOrder' | 'disposal';
export type ApprovalDecision = 'approved' | 'rejected';

interface ApprovalRequest {
  /** Given where the approvals plugin has to know it (`approvalId`). */
  readonly id?: string;
  readonly subjectType: ApprovalSubject;
  readonly subjectId: string;
  readonly title: string;
  readonly amount?: number | null;
  /**
   * Who is being asked. The submitter picks one person who holds the
   * approval, so a request is addressed rather than routed: with none named
   * anyone who may approve can take it.
   */
  readonly approverId?: string | null;
}

/**
 * A rejection says why (2026-12-23), as the approvals plugin's own does:
 * its requester has to know what to change before asking again.
 */
export function requireReason(asked: {
  readonly action: string;
  readonly comment?: string;
}): void {
  if (asked.action === 'rejected' && !asked.comment?.trim())
    throw new ValidationError('Enter a comment to reject', 'comment');
}

export function awaitsApproval(row: Row, userId: string) {
  const approvers = Array.isArray(row.approverIds)
    ? (row.approverIds as string[])
    : [];
  // An addressed approval is waiting on whoever it names, even when
  // that is the requester: naming yourself has been allowed since
  // 2026-09-27, and hiding it here left the lone Asset Manager's own
  // request decidable only from the record page, with 待我审批
  // reporting nothing waiting. An approval that names nobody is
  // anybody's but its own requester's.
  return approvers.length === 0
    ? row.requestedById !== userId
    : approvers.includes(userId);
}

export interface ApprovalService {
  list(
    options: ListOptions,
    conditions: DatabaseAuthorizationConditions,
    read: ReadDecision,
  ): Promise<ListResult>;
  visibleForSubject(
    parent: DatabaseAuthorizationConditions,
    conditions: DatabaseAuthorizationConditions | undefined,
    subjectType: ApprovalSubject,
    subjectId: string,
  ): Promise<readonly Row[]>;
  /** Approvals the caller may decide now; `null` asks for every pending one. */
  pendingFor(
    userId: string | null,
    conditions: DatabaseAuthorizationConditions,
    projection: 'workbench' | ReadDecision,
  ): Promise<readonly Row[]>;
  forSubject(
    subjectType: ApprovalSubject,
    subjectId: string,
    connection?: DatabaseConnection,
  ): Promise<readonly Row[]>;
  request(
    input: ApprovalRequest,
    context: OperationContext,
    connection: DatabaseConnection,
  ): Promise<Row>;
  withdraw(
    subjectType: ApprovalSubject,
    subjectId: string,
    context: OperationContext,
    connection: DatabaseConnection,
  ): Promise<void>;
  /** An administrator ended the approval, whoever asked for it. */
  terminate(
    subjectType: ApprovalSubject,
    subjectId: string,
    context: OperationContext,
    connection: DatabaseConnection,
  ): Promise<void>;
  /** Only after the purchase order lifecycle has authorized cancellation. */
  cancelForPurchaseOrder(
    orderId: string,
    context: OperationContext,
    connection: DatabaseConnection,
  ): Promise<void>;
  decide(
    id: string,
    decision: ApprovalDecision,
    comment: string | undefined,
    context: OperationContext,
    connection: DatabaseConnection,
  ): Promise<Row>;
  /**
   * Told once a request's transaction has committed (2026-10-16): the work
   * agents review it for its approver (`itam/approval-review.ts`). Set by
   * the agents' provider; a failure in it never reaches the request. The
   * context says who asked and from where: the demo's requests come with
   * their reviews already written (`sourceType: 'demo'`).
   */
  onRequested?: (approval: Row, context: OperationContext) => void;
  /** Told once a decision or a withdrawal has committed: a review waiting on it is over. */
  onSettled?: (approval: Row) => void;
}

export const approvalServiceToken: ServiceToken<ApprovalService> =
  createServiceToken<ApprovalService>('itam/approval-service');

const JSON_FIELDS = ['approverIds'] as const;

/**
 * What an approval and its notifications call a request: its number and its
 * own description (2026-10-16). It used to append the reason or method's
 * enum key, which read as untranslated English (PO-000032 newHire).
 */
export function requestTitle(number: unknown, description: unknown): string {
  const text =
    typeof description === 'string' ? description.trim().split('\n')[0] : '';
  const short = text.length > 40 ? `${text.slice(0, 40)}…` : text;
  return short ? `${String(number)} ${short}` : String(number);
}

export function createApprovalService(
  database: DatabaseManager,
  history: HistoryService,
): ApprovalService {
  const definition = APPROVALS_COLLECTION;
  const decode = (row: Row): Row => decodeRow(row, { jsonFields: JSON_FIELDS });

  // Each hook runs after the transaction that wrote the row commits, so
  // whatever it starts reads the request as it now stands.
  const announce = (
    connection: DatabaseConnection,
    hook: 'onRequested' | 'onSettled',
    approval: Row,
    context?: OperationContext,
  ): void =>
    connection.afterCommit(() => {
      try {
        if (hook === 'onRequested') {
          if (context) service.onRequested?.(approval, context);
        } else service.onSettled?.(approval);
      } catch {
        // A listener's failure is its own.
      }
    });

  const requirePending = async (
    subjectType: ApprovalSubject,
    subjectId: string,
    connection: DatabaseConnection,
  ): Promise<Row> => {
    const open = await connection.query
      .selectFrom('approvals')
      .selectAll()
      .where('subjectType', '=', subjectType)
      .where('subjectId', '=', subjectId)
      .where('status', '=', 'pending')
      .executeTakeFirst<Row>();
    if (!open)
      throw new BusinessRuleError('No pending approval', 'NOT_PENDING');
    return open;
  };

  const markWithdrawn = async (
    open: Row,
    context: OperationContext,
    connection: DatabaseConnection,
  ): Promise<void> => {
    const changes = {
      status: 'withdrawn',
      decidedById: context.actorId,
      decidedAt: new Date(),
    };
    const result = await connection.query
      .updateTable('approvals')
      .set(changes)
      .where('id', '=', String(open.id))
      .where('status', '=', 'pending')
      .execute();
    if (result.updatedCount !== 1)
      throw new BusinessRuleError('No pending approval', 'NOT_PENDING');
    announce(connection, 'onSettled', { ...decode(open), ...changes });
  };

  /** Withdrawn, and said on the record's timeline: it is a draft again. */
  const settleWithdrawn = async (
    open: Row,
    context: OperationContext,
    connection: DatabaseConnection,
  ): Promise<void> => {
    await markWithdrawn(open, context, connection);
    await history.record(
      {
        subjectType:
          open.subjectType === 'purchaseOrder' ? 'purchaseOrders' : 'disposals',
        subjectId: String(open.subjectId),
        type: 'approvalWithdrawn',
        summary: 'Approval withdrawn',
        payload: { approvalId: open.id },
        ...context,
      },
      connection,
    );
  };

  // The amount is a copy of the subject total. Both grants must permit it.
  const project = (
    row: Row,
    fields: ReadonlySet<string>,
    parent?: ReadonlySet<string>,
  ) => {
    const result = { ...pickFields(row, [...fields]) };
    const total = totalField(
      row.subjectType === 'purchaseOrder' ? 'purchaseOrders' : 'disposals',
    );
    if (!total || !parent?.has(total)) delete result.amount;
    return result;
  };
  const visibleRows = async (
    rows: readonly Row[],
    conditions: DatabaseAuthorizationConditions,
    read: ReadDecision,
  ) => {
    const fields = readableFields('approvals', conditions);
    const parents = async (type: ApprovalSubject, collection: string) =>
      relatedFields(
        database,
        read,
        collection,
        rows
          .filter(
            (row) =>
              row.subjectType === type &&
              row.subjectId &&
              row.amount != null &&
              fields.has('amount'),
          )
          .map((row) => String(row.subjectId)),
      );
    const [orders, disposals] = await Promise.all([
      parents('purchaseOrder', 'purchaseOrders'),
      parents('disposal', 'disposals'),
    ]);
    return rows.map((row) =>
      project(
        row,
        fields,
        (row.subjectType === 'purchaseOrder' ? orders : disposals).get(
          String(row.subjectId),
        ),
      ),
    );
  };

  const service: ApprovalService = {
    async list(options, conditions, read) {
      // Membership, counts and ordering must not disclose an amount that
      // the per-row projection below could hide for either kind of subject.
      const parents = ['purchaseOrders', 'disposals'];
      const grants = new Map(
        await Promise.all(
          parents.map(async (name) => [name, await read(name)] as const),
        ),
      );
      const queryAmount = parents.every((name) => {
        const grant = grants.get(name);
        return (
          grant?.scope === true &&
          readableFields(name, grant).has(totalField(name)!)
        );
      });
      const page = await listCollection(
        database,
        queryAmount
          ? definition
          : { ...definition, sensitiveFields: ['amount'] },
        options,
        conditions,
        {
          jsonFields: JSON_FIELDS,
        },
      );
      return {
        ...page,
        data: await visibleRows(page.data, conditions, async (name) =>
          grants.get(name),
        ),
      };
    },

    async visibleForSubject(parent, conditions, subjectType, subjectId) {
      if (!conditions) return [];
      const fields = readableFields('approvals', conditions);
      const parentFields = readableFields(
        subjectType === 'purchaseOrder' ? 'purchaseOrders' : 'disposals',
        parent,
      );
      const rows = await database
        .query()
        .selectFrom('approvals')
        .selectAll()
        .where('subjectType', '=', subjectType)
        .where('subjectId', '=', subjectId)
        .where((eb) => compileAuthzScope(eb, conditions.scope))
        .orderBy('requestedAt', 'desc')
        .execute<Row>();
      return rows.map((row) => project(decode(row), fields, parentFields));
    },

    async pendingFor(userId, conditions, projection) {
      const pending = database.query().selectFrom('approvals');
      const rows = await (
        projection === 'workbench'
          ? pending.select([
              'subjectType',
              'subjectId',
              'requestedById',
              'approverIds',
            ])
          : pending.selectAll()
      )
        .where((eb) => compileAuthzScope(eb, conditions.scope))
        .where('status', '=', 'pending')
        .orderBy('requestedAt', 'asc')
        .execute<Row>();
      const waiting = rows
        .map(decode)
        .filter((row) => userId === null || awaitsApproval(row, userId));
      return projection === 'workbench'
        ? waiting
        : visibleRows(waiting, conditions, projection);
    },

    async forSubject(subjectType, subjectId, connection) {
      const rows = await (connection ? connection.query : database.query())
        .selectFrom('approvals')
        .selectAll()
        .where('subjectType', '=', subjectType)
        .where('subjectId', '=', subjectId)
        .orderBy('requestedAt', 'desc')
        .execute<Row>();
      return rows.map(decode);
    },

    async request(input, context, connection) {
      // Every request names who decides it: an open request anyone could
      // pick up was one nobody was told about.
      if (!input.approverId)
        throw new ValidationError('Choose an approver', 'approverId');
      const open = await connection.query
        .selectFrom('approvals')
        .select('id')
        .where('subjectType', '=', input.subjectType)
        .where('subjectId', '=', input.subjectId)
        .where('status', '=', 'pending')
        .executeTakeFirst();
      if (open)
        throw new BusinessRuleError(
          'An approval is already pending',
          'APPROVAL_PENDING',
        );
      const id = input.id ?? crypto.randomUUID();
      const values = {
        id,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
        title: input.title,
        amount: input.amount ?? null,
        status: 'pending',
        requestedById: context.actorId,
        requestedAt: new Date(),
        approverIds: [input.approverId],
        decidedById: null,
        decidedAt: null,
        comment: null,
      };
      await connection.query.insertInto('approvals').values(values).execute();
      await history.record(
        {
          subjectType:
            input.subjectType === 'purchaseOrder'
              ? 'purchaseOrders'
              : 'disposals',
          subjectId: input.subjectId,
          type: 'approvalRequested',
          summary: `Approval requested: ${input.title}`,
          payload: {
            approvalId: id,
            amount: input.amount,
            approverId: input.approverId,
          },
          ...context,
        },
        connection,
      );
      announce(connection, 'onRequested', decode(values), context);
      return decode(values);
    },

    async withdraw(subjectType, subjectId, context, connection) {
      const open = await requirePending(subjectType, subjectId, connection);
      if (open.requestedById !== context.actorId) {
        throw new BusinessRuleError(
          'Only the requester can withdraw',
          'NOT_REQUESTER',
        );
      }
      await settleWithdrawn(open, context, connection);
    },

    async terminate(subjectType, subjectId, context, connection) {
      const open = await requirePending(subjectType, subjectId, connection);
      await settleWithdrawn(open, context, connection);
    },

    async cancelForPurchaseOrder(orderId, context, connection) {
      // The order already records the cancellation and its reason. A separate
      // approvalWithdrawn event would say the order went back to draft.
      const open = await requirePending('purchaseOrder', orderId, connection);
      await markWithdrawn(open, context, connection);
    },

    async decide(id, decision, comment, context, connection) {
      const approval = await connection.query
        .selectFrom('approvals')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst<Row>();
      if (!approval) throw new RecordNotFoundError('approvals', id);
      const row = decode(approval);
      if (row.status !== 'pending')
        throw new BusinessRuleError('Approval is not pending', 'NOT_PENDING');
      const approvers = Array.isArray(row.approverIds)
        ? (row.approverIds as string[])
        : [];
      if (approvers.length > 0 && !approvers.includes(context.actorId)) {
        throw new BusinessRuleError(
          'You are not an approver for this amount',
          'NOT_APPROVER',
        );
      }
      const result = await connection.query
        .updateTable('approvals')
        .set({
          status: decision,
          decidedById: context.actorId,
          decidedAt: new Date(),
          comment: comment ?? null,
        })
        .where('id', '=', id)
        .where('status', '=', 'pending')
        .execute();
      if (result.updatedCount !== 1)
        throw new BusinessRuleError('No pending approval', 'NOT_PENDING');
      await history.record(
        {
          subjectType:
            row.subjectType === 'purchaseOrder'
              ? 'purchaseOrders'
              : 'disposals',
          subjectId: String(row.subjectId),
          type:
            decision === 'approved' ? 'approvalApproved' : 'approvalRejected',
          summary: decision === 'approved' ? 'Approved' : 'Rejected',
          payload: { approvalId: id, comment },
          ...context,
        },
        connection,
      );
      const after = await connection.query
        .selectFrom('approvals')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst<Row>();
      announce(connection, 'onSettled', decode(after ?? row));
      return decode(after ?? row);
    },
  };
  return service;
}
