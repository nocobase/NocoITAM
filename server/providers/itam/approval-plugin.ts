import { randomUUID } from 'node:crypto';

import {
  approvalFunctionsToken,
  approvalManagementToken,
  approvalEngineToken,
  approvalExtensionsToken,
} from '@nocobase/app-plugin-approvals/server/tokens';
import {
  ApprovalFlowsError,
  defineApprovalFunction,
} from '@nocobase/app-plugin-approvals/server';
import type { ApprovalExtensionRegistry } from '@nocobase/app-plugin-approvals/server/spi';
import { userScopeServiceToken } from '@nocobase/app-plugin-users/server';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import type { ServiceContainer } from '@nocobase/service-provider';
import { z } from 'zod';

import {
  runningMove,
  type ApprovalEnginePort,
  type ApprovalMove,
  type ApprovalMoveAction,
  type ApprovalNotAdopted,
} from './approval-engine.js';
import { dateDocument, near } from './approval-dates.js';
import { approvalServiceToken, type ApprovalSubject } from './approvals.js';
import { parseDbDateTime } from './dates.js';
import { disposalServiceToken } from './disposals.js';
import { lockRows } from './locks.js';
import { BusinessRuleError } from './errors.js';
import { procurementServiceToken } from './procurement.js';

/**
 * ITAM on the approvals plugin (2026-12-22). A purchase order's and a
 * disposal's approval is a flow of the plugin's, defined in `approvals/`;
 * its document names the record by its number (`refKey`), which people read
 * under 审批管理: every field shows there, so none holds an internal id. The keys are stored with every
 * document: never rename them.
 */
export const APPROVAL_KEYS: Readonly<Record<ApprovalSubject, string>> = {
  purchaseOrder: 'purchase-order',
  disposal: 'disposal',
};

/** The person the submitter chose, read from the request. Stored in flows. */
export const CHOSEN_APPROVER = 'itam.chosenApprover';
export const chosenApproverParams: z.ZodType<{ field: string }> =
  z.strictObject({ field: z.string().min(1) });

const subjectOf = (key: string): ApprovalSubject | undefined =>
  (Object.keys(APPROVAL_KEYS) as ApprovalSubject[]).find(
    (subject) => APPROVAL_KEYS[subject] === key,
  );

const NUMBERED: Readonly<
  Record<ApprovalSubject, { readonly table: string; readonly column: string }>
> = {
  purchaseOrder: { table: 'purchaseOrders', column: 'orderNo' },
  disposal: { table: 'disposals', column: 'disposalNo' },
};

/** The records' numbers, unique to each kind and never changed or reused. */
async function numbersOf(
  connection: DatabaseConnection,
  subject: ApprovalSubject,
  ids: readonly string[],
): Promise<readonly string[]> {
  const { table, column } = NUMBERED[subject];
  const rows = await connection.query
    .selectFrom(table)
    .select(column)
    .where('id', 'in', [...ids])
    .execute<Record<string, unknown>>();
  return rows.map((row) => String(row[column]));
}

async function idOf(
  connection: DatabaseConnection,
  subject: ApprovalSubject,
  number: string,
): Promise<string | undefined> {
  const { table, column } = NUMBERED[subject];
  const row = await connection.query
    .selectFrom(table)
    .select('id')
    .where(column, '=', number)
    .executeTakeFirst<{ id: string }>();
  return row?.id;
}

interface OpenApproval {
  readonly documentId: string;
  /** Taken back to its applicant and not ended yet: `takeBack` stopped halfway. */
  readonly returned: boolean;
  readonly taskId: string | undefined;
  readonly revision: number;
}

/** The record's approval now under way, and the actor's open task on it. */
async function openApproval(
  connection: DatabaseConnection,
  move: Pick<ApprovalMove, 'subjectType' | 'subjectId' | 'actorId'>,
): Promise<OpenApproval | undefined> {
  const [number] = await numbersOf(connection, move.subjectType, [
    move.subjectId,
  ]);
  if (!number) return undefined;
  const document = await connection.query
    .selectFrom('approvalFlowDocuments')
    .select(['id', 'status'])
    .where('approvalKey', '=', APPROVAL_KEYS[move.subjectType])
    .where('refKey', '=', number)
    .where('status', 'in', ['running', 'returned'])
    .orderBy('id', 'desc')
    .executeTakeFirst<{ id: string | number; status: string }>();
  if (!document) return undefined;
  const run = await connection.query
    .selectFrom('approvalFlowRuns')
    .select(['id', 'revision'])
    .where('documentId', '=', document.id)
    .where('status', '=', 'running')
    .executeTakeFirst<{ id: string | number; revision: number }>();
  const task = run
    ? await connection.query
        .selectFrom('approvalFlowTasks')
        .select('id')
        .where('runId', '=', run.id)
        .where('assigneeId', '=', move.actorId)
        .where('status', '=', 'pending')
        .executeTakeFirst<{ id: string | number }>()
    : undefined;
  return {
    documentId: String(document.id),
    returned: document.status === 'returned',
    taskId: task ? String(task.id) : undefined,
    revision: Number(run?.revision ?? 0),
  };
}

/** Removes documents of the plugin's with everything it keeps of them. */
async function removeDocuments(
  connection: DatabaseConnection,
  documents: readonly (string | number)[],
): Promise<void> {
  if (documents.length === 0) return;
  const runs = (
    await connection.query
      .selectFrom('approvalFlowRuns')
      .select('id')
      .where('documentId', 'in', [...documents])
      .execute<{ id: string | number }>()
  ).map((row) => row.id);
  const recordIds = documents.map(String);
  // The start's receipt names no run; left behind, starting under the same
  // request id would answer with the document removed here.
  const receipts = (
    await connection.query
      .selectFrom('approvalFlowTransitions')
      .select('requestKey')
      .where('recordId', 'in', recordIds)
      .execute<{ requestKey: string | null }>()
  ).flatMap(({ requestKey }) => (requestKey ? [requestKey] : []));
  if (receipts.length > 0)
    await connection.query
      .deleteFrom('approvalFlowRequests')
      .where('requestId', 'in', receipts)
      .execute();
  if (runs.length > 0)
    for (const table of [
      'approvalFlowEvents',
      'approvalFlowRequests',
      'approvalFlowTasks',
      'approvalFlowNodeRuns',
    ])
      await connection.query
        .deleteFrom(table)
        .where('runId', 'in', runs)
        .execute();
  for (const table of ['approvalFlowEffectRuns', 'approvalFlowTransitions'])
    await connection.query
      .deleteFrom(table)
      .where('recordId', 'in', recordIds)
      .execute();
  await connection.query
    .deleteFrom('approvalFlowRuns')
    .where('documentId', 'in', [...documents])
    .execute();
  await connection.query
    .deleteFrom('approvalFlowDocuments')
    .where('id', 'in', [...documents])
    .execute();
}

export function pluginApprovals(
  container: ServiceContainer,
  direct: ApprovalEnginePort,
): ApprovalEnginePort {
  const engine = () => container.resolve(approvalEngineToken);
  const connection = () => container.resolve(databaseManagerToken).connection();

  /** Asks the plugin, and answers with the record's own refusal if any. */
  const ask = async (
    move: ApprovalMove,
    operation: () => Promise<unknown>,
    documentId?: string,
  ): Promise<void> => {
    const running: { move: ApprovalMove; refusal?: unknown } = { move };
    try {
      await runningMove.run(running, operation);
    } catch (error) {
      throw (
        running.refusal ?? (await asRule(error, move, connection, documentId))
      );
    }
  };

  /**
   * Ends an approval its requester takes back (2026-12-24). Since Approvals
   * 3.0.0-beta.3 the plugin's withdrawal only returns the document to its
   * applicant, to change and resubmit; cancelling it is what ends it and runs
   * the hook the record moves in. ITAM changes the record and asks with a new
   * document, so it does both. The record moves in the second step alone:
   * stopped between the two, it still waits and the next withdrawal ends it.
   */
  const takeBack = async (
    move: ApprovalMove,
    documentId: string,
    returned: boolean,
  ): Promise<void> => {
    const actor = { id: move.actorId };
    if (!returned)
      await ask(
        move,
        () => engine().withdraw({ documentId, actor, requestId: randomUUID() }),
        documentId,
      );
    await ask(move, () =>
      engine().cancel({ documentId, actor, requestId: randomUUID() }),
    );
  };

  const start = async (
    move: ApprovalMove,
    request: NonNullable<ApprovalMove['request']>,
  ): Promise<void> => {
    const [number] = await numbersOf(connection(), move.subjectType, [
      move.subjectId,
    ]);
    // Gone meanwhile: the record's own rules say so.
    if (!number) return refuse(direct, move);
    // The list shows the number under the title, so the title goes without.
    const title = request.title.startsWith(`${number} `)
      ? request.title.slice(number.length + 1)
      : request.title;
    return ask(move, () =>
      engine().start({
        key: APPROVAL_KEYS[move.subjectType],
        actor: { id: move.actorId },
        // Named by the approval: `adoptExisting` knows it by that, and two
        // servers opening it at once open one.
        requestId: request.approvalId,
        submit: true,
        refKey: number,
        values: {
          number,
          title,
          amount: String(request.amount),
          approver: request.approverId,
        },
      }),
    );
  };

  /**
   * Opens a document for an approval that has none, changing nothing on the
   * record; one still waiting must not have been decided meanwhile.
   */
  const open = (
    approval: ExistingApproval,
    applicantId: string,
    approverId: string,
  ) =>
    start(
      {
        ...moveOf(approval, 'submit', applicantId),
        apply: async (transaction) => {
          await lockRows(transaction, NUMBERED[approval.subjectType].table, [
            approval.subjectId,
          ]);
          if (approval.status !== 'pending') return;
          const waiting = await transaction.query
            .selectFrom('approvals')
            .select('id')
            .where('id', '=', approval.id)
            .where('status', '=', 'pending')
            .executeTakeFirst<{ id: string }>();
          if (!waiting) throw changedMeanwhile();
        },
      },
      {
        approvalId: approval.id,
        title: approval.title,
        amount: Number(approval.amount ?? 0),
        approverId,
      },
    );

  /**
   * A request that `adoptExisting` could not give a document (its approver
   * had been unavailable, say): one is opened in its requester's name for
   * the approver now deciding, so the plugin decides it like any other.
   */
  const adopt = async (move: ApprovalMove): Promise<boolean> => {
    const found = (
      await container
        .resolve(approvalServiceToken)
        .forSubject(move.subjectType, move.subjectId)
    ).find((approval) => approval.status === 'pending');
    const pending = found && existingOf(found);
    const approvers = pending?.approverIds;
    const approverId = move.actorId;
    // Whom it names decides it; one that names nobody is anyone's.
    if (
      !pending ||
      (approvers && approvers.length > 0 && !approvers.includes(approverId))
    )
      return false;
    try {
      await open(pending, pending.requestedById, approverId);
    } catch (error) {
      // Whoever asked has left: the approver still decides it.
      if (!isNotSubmitter(error)) throw error;
      await open(pending, approverId, approverId);
    }
    return true;
  };

  /** Opens the document an approval lacks, takes it as far, and dates it. */
  const bring = async (
    approval: ExistingApproval,
    known: string | undefined,
  ): Promise<void> => {
    const { status, requestedAt, decidedAt, decidedById } = approval;
    const waiting = status === 'pending';
    const [asked, ...others] = approval.approverIds;
    const decided = status === 'approved' || status === 'rejected';
    // The flow asks one person; a request naming nobody, or several, is
    // whoever decides it first's.
    const approverId = decided ? decidedById : others.length ? null : asked;
    if (!known) {
      if (!approverId) return;
      await open(approval, approval.requestedById, approverId);
    }
    const documentId =
      known ??
      (
        await connection()
          .query.selectFrom('approvalFlowTransitions')
          .select('recordId')
          .where('requestKey', '=', approval.id)
          .where('transition', '=', 'submit')
          .executeTakeFirst<{ recordId: string }>()
      )?.recordId;
    if (!documentId) return;
    const dated = (until?: Date) =>
      container
        .resolve(databaseManagerToken)
        .transaction((transaction) =>
          dateDocument(transaction, documentId, requestedAt, until),
        );
    const run = await connection()
      .query.selectFrom('approvalFlowRuns')
      .select(['id', 'revision', 'status'])
      .where('documentId', '=', documentId)
      .executeTakeFirst<{
        id: string | number;
        revision: number;
        status: string;
      }>();
    if (!run) return;
    if (waiting) {
      if (run.status === 'running') await dated();
      return;
    }
    if (run.status === 'running' || run.status === 'returned') {
      await dated();
      try {
        await settle(approval, documentId, run);
      } catch (error) {
        // Whoever decided it is gone, say. Left open, it would be waiting
        // on somebody for ever.
        await container
          .resolve(databaseManagerToken)
          .transaction((transaction) =>
            removeDocuments(transaction, [documentId]),
          );
        throw error;
      }
    }
    await dated(decidedAt ?? requestedAt);
  };

  /** Ends a past approval's document as the approval itself ended. */
  const settle = async (
    approval: ExistingApproval,
    documentId: string,
    run: {
      readonly id: string | number;
      readonly revision: number;
      readonly status: string;
    },
  ): Promise<void> => {
    const { status, requestedById } = approval;
    if (status !== 'approved' && status !== 'rejected') {
      const move = moveOf(approval, 'withdrawn', requestedById);
      return takeBack(move, documentId, run.status === 'returned');
    }
    const actor = { id: approval.decidedById ?? '' };
    const task = await connection()
      .query.selectFrom('approvalFlowTasks')
      .select('id')
      .where('runId', '=', run.id)
      .where('assigneeId', '=', actor.id)
      .where('status', '=', 'pending')
      .executeTakeFirst<{ id: string | number }>();
    if (!task) throw changedMeanwhile();
    return ask(moveOf(approval, status, actor.id), () =>
      engine().act(
        String(task.id),
        status === 'approved' ? 'approve' : 'reject',
        actor,
        {
          requestId: randomUUID(),
          revision: Number(run.revision),
          // Rejecting takes a comment since 2026-12-23; one rejected before
          // without any is shown as having none.
          ...(approval.comment?.trim()
            ? { comment: approval.comment }
            : status === 'rejected'
              ? { comment: '—' }
              : {}),
        },
      ),
    );
  };

  return {
    async adoptExisting() {
      const { query } = connection();
      const approvals = await query
        .selectFrom('approvals')
        .selectAll()
        .where('subjectType', 'in', Object.keys(APPROVAL_KEYS))
        .orderBy('requestedAt', 'asc')
        .execute<Record<string, unknown>>();
      if (approvals.length === 0) return [];
      const documents = new Map(
        (
          await query
            .selectFrom('approvalFlowTransitions')
            .select(['requestKey', 'recordId'])
            .where('transition', '=', 'submit')
            .execute<{ requestKey: string; recordId: string }>()
        ).map((row) => [row.requestKey, row.recordId]),
      );
      const runs = new Map(
        (
          await query
            .selectFrom('approvalFlowRuns')
            .select(['documentId', 'status', 'startedAt', 'endedAt'])
            .execute<Run>()
        ).map((row) => [String(row.documentId), row]),
      );
      const failed: ApprovalNotAdopted[] = [];
      for (const row of approvals) {
        const approval = existingOf(row);
        const documentId = documents.get(approval.id);
        const run = documentId ? runs.get(documentId) : undefined;
        if (run && inStep(approval, run)) continue;
        try {
          await bring(approval, documentId);
        } catch (error) {
          const { subjectType, subjectId } = approval;
          failed.push({ subjectType, subjectId, error });
        }
      }
      return failed;
    },
    async loadForDelete(connection, subject, id, load) {
      if (connection.dialect === 'sqlite') return load();
      // The plugin claims the run revision before act, withdraw, cancel
      // and terminate invoke the ITAM hook. Never wait for that run while
      // holding the order or disposal that the hook needs.
      const [number] = await numbersOf(connection, subject, [id]);
      if (!number) return load();
      const versions = () =>
        connection.query
          .selectFrom('approvalFlowRuns')
          .innerJoin(
            'approvalFlowDocuments',
            'approvalFlowDocuments.id',
            'approvalFlowRuns.documentId',
          )
          .select([
            'approvalFlowRuns.id as id',
            'approvalFlowRuns.revision as revision',
          ])
          .where(
            'approvalFlowDocuments.approvalKey',
            '=',
            APPROVAL_KEYS[subject],
          )
          .where('approvalFlowDocuments.refKey', '=', number)
          .orderBy('approvalFlowRuns.id', 'asc')
          .execute<{ id: string | number; revision: number }>();
      const before = await versions();
      await lockRows(
        connection,
        'approvalFlowRuns',
        before.map((row) => String(row.id)),
      );
      const record = await load();
      // A submission can introduce a new run while we wait for the record.
      // Refuse a stale delete instead of acquiring another lock out of order.
      const after = await versions();
      if (
        before.length !== after.length ||
        before.some(
          (row, i) =>
            row.id !== after[i]?.id || row.revision !== after[i]?.revision,
        )
      )
        throw changedMeanwhile();
      return record;
    },
    async forget(connection, subjectIds) {
      if (subjectIds.length === 0) return;
      const idsOf = (rows: readonly { id: string | number }[]) =>
        rows.map((row) => row.id);
      const documents: (string | number)[] = [];
      for (const subject of Object.keys(APPROVAL_KEYS) as ApprovalSubject[]) {
        const numbers = await numbersOf(connection, subject, subjectIds);
        if (numbers.length === 0) continue;
        documents.push(
          ...idsOf(
            await connection.query
              .selectFrom('approvalFlowDocuments')
              .select('id')
              .where('approvalKey', '=', APPROVAL_KEYS[subject])
              .where('refKey', 'in', [...numbers])
              .execute<{ id: string | number }>(),
          ),
        );
      }
      await removeDocuments(connection, documents);
    },
    async run(move) {
      if (move.past) return direct.run(move);
      if (move.action === 'submit') {
        if (!move.request?.approverId) return direct.run(move);
        return start(move, move.request);
      }
      const decides = move.action === 'approved' || move.action === 'rejected';
      let open = await openApproval(connection(), move);
      if (!open && decides && (await adopt(move)))
        open = await openApproval(connection(), move);
      // No approval runs. Taking the request back needs none; a decision the
      // record would still allow does.
      if (!open) return decides ? refuse(direct, move) : direct.run(move);
      const { documentId, returned, taskId, revision } = open;
      const actor = { id: move.actorId };
      const requestId = randomUUID();
      switch (move.action) {
        case 'withdrawn':
          try {
            // The record's own rules first: a refusal after the first step
            // would leave the approval taken back and the record waiting.
            await allowed(direct, move);
            return await takeBack(move, documentId, returned);
          } catch (error) {
            // Not the submitter: said in the record's own words.
            if (isNotSubmitter(error)) return refuse(direct, move);
            throw error;
          }
        case 'cancelled':
          return ask(move, () =>
            engine().terminate({
              documentId,
              // The order's own rule says who may cancel it; the plugin ends
              // an approval early for administrators alone.
              actor: { ...actor, admin: true },
              requestId,
              reason: move.comment ?? 'Cancelled',
            }),
          );
        default: {
          if (!taskId) return refuse(direct, move, documentId);
          const action = move.action === 'approved' ? 'approve' : 'reject';
          return ask(
            move,
            () =>
              engine().act(taskId, action, actor, {
                requestId,
                revision,
                ...(move.comment ? { comment: move.comment } : {}),
              }),
            documentId,
          );
        }
      }
    },
  };
}

interface ExistingApproval {
  readonly id: string;
  readonly subjectType: ApprovalSubject;
  readonly subjectId: string;
  readonly title: string;
  readonly amount: unknown;
  readonly status: string;
  readonly requestedById: string;
  readonly requestedAt: Date;
  readonly approverIds: readonly string[];
  readonly decidedById: string | null;
  readonly decidedAt: Date | null;
  readonly comment: string | null;
}

/** An `approvals` row, whose JSON and dates a driver may hand over as text. */
function existingOf(row: object): ExistingApproval {
  const raw = row as Omit<
    ExistingApproval,
    'approverIds' | 'requestedAt' | 'decidedAt'
  > &
    Record<'approverIds' | 'requestedAt' | 'decidedAt', unknown>;
  const approvers: unknown =
    typeof raw.approverIds === 'string'
      ? JSON.parse(raw.approverIds)
      : raw.approverIds;
  return {
    ...raw,
    requestedById: String(raw.requestedById),
    requestedAt: parseDbDateTime(raw.requestedAt),
    approverIds: Array.isArray(approvers) ? approvers.map(String) : [],
    decidedById: raw.decidedById ? String(raw.decidedById) : null,
    decidedAt: raw.decidedAt ? parseDbDateTime(raw.decidedAt) : null,
  };
}

/** A move that is history already: the record has made it. */
const moveOf = (
  { subjectType, subjectId }: ExistingApproval,
  action: ApprovalMoveAction,
  actorId: string,
): ApprovalMove => ({
  subjectType,
  subjectId,
  action,
  actorId,
  apply: () => Promise.resolve(),
});

interface Run {
  readonly documentId: string | number;
  readonly status: string;
  readonly startedAt: unknown;
  readonly endedAt: unknown;
}

/**
 * Whether the plugin's side already says what the approval does. Those it
 * decided itself are within a moment of it, never worth rewriting.
 */
function inStep(approval: ExistingApproval, run: Run): boolean {
  const moment = 60_000;
  if (!near(run.startedAt, approval.requestedAt, moment)) return false;
  if (approval.status === 'pending') return true;
  return (
    run.status !== 'running' &&
    run.status !== 'returned' &&
    (!approval.decidedAt || near(run.endedAt, approval.decidedAt, moment))
  );
}

const changedMeanwhile = () =>
  new BusinessRuleError(
    'The approval changed meanwhile; reload the page and try again',
    'CONFLICT',
  );

// Withdrawal returns the document before cancellation moves the business
// record back to draft. Check the original document even if it was resubmitted.
async function documentRefusal(
  connection: DatabaseConnection,
  documentId: string,
) {
  const document = await connection.query
    .selectFrom('approvalFlowDocuments')
    .select('status')
    .where('id', '=', documentId)
    .executeTakeFirst<{ status: string }>();
  return document?.status === 'running'
    ? changedMeanwhile()
    : new BusinessRuleError('No pending approval', 'NOT_PENDING');
}

/** What the plugin refuses, in the shape ITAM's routes and pages know. */
async function asRule(
  error: unknown,
  move: ApprovalMove,
  connection: () => DatabaseConnection,
  documentId?: string,
): Promise<unknown> {
  if (!(error instanceof ApprovalFlowsError)) return error;
  switch (error.code) {
    case 'APPROVAL_DISABLED':
      return new BusinessRuleError(
        'This approval is turned off; ask an administrator to enable it',
        'APPROVAL_DISABLED',
      );
    case 'NO_ASSIGNEE':
    case 'ASSIGNEE_UNAVAILABLE':
      return new BusinessRuleError(
        'The approver is not available; choose someone else',
        'APPROVER_UNAVAILABLE',
      );
    case 'DOCUMENT_NOT_FOUND':
    case 'TASK_NOT_FOUND':
    case 'DOCUMENT_CHANGED':
    case 'TASK_NOT_PENDING':
    case 'INVALID_DOCUMENT_STATE': {
      // The plugin may refuse before the hook runs. After rollback, check
      // whether the open approval actually ended or was only revised.
      if (move.action === 'submit') return changedMeanwhile();
      if (documentId) return documentRefusal(connection(), documentId);
      const current = await connection()
        .query.selectFrom(NUMBERED[move.subjectType].table)
        .select('status')
        .where('id', '=', move.subjectId)
        .executeTakeFirst<{ status: string }>();
      return current?.status === 'pendingApproval'
        ? changedMeanwhile()
        : new BusinessRuleError('No pending approval', 'NOT_PENDING');
    }
    case 'APPROVAL_BUSY':
      return changedMeanwhile();
    default:
      return error;
  }
}

const isNotSubmitter = (error: unknown): boolean =>
  error instanceof ApprovalFlowsError && error.code === 'NOT_INITIATOR';

/**
 * A move the approval does not take is one the record's rules refuse too.
 * They are run for their answer only: were they to allow it, it is undone,
 * since a record must never move without its approval.
 */
async function refuse(
  direct: ApprovalEnginePort,
  move: ApprovalMove,
  documentId?: string,
): Promise<void> {
  await direct.run({
    ...move,
    apply: async (connection) => {
      await move.apply(connection);
      if (documentId) throw await documentRefusal(connection, documentId);
      throw changedMeanwhile();
    },
  });
}

/**
 * Whether the record's own rules let the move through: throws their refusal
 * and otherwise changes nothing.
 */
async function allowed(
  direct: ApprovalEnginePort,
  move: ApprovalMove,
): Promise<void> {
  const undone = new Error('Undone: the move was only tried');
  try {
    await direct.run({
      ...move,
      apply: async (connection) => {
        await move.apply(connection);
        throw undone;
      },
    });
  } catch (error) {
    if (error !== undone) throw error;
  }
}

/**
 * Keeps a withdrawal on the record's own page (2026-12-24): withdrawn on the
 * plugin's pages or API, a document only goes back to its applicant, which
 * runs no hook, so nothing would tell the record and it would wait for ever.
 */
const keepWithdrawalOnRecord =
  (
    container: ServiceContainer,
  ): NonNullable<ApprovalExtensionRegistry['requestGate']> =>
  async (c, next) => {
    const id =
      c.req.method === 'POST' &&
      /\/approvalFlows\/documents\/(\d+)\/withdraw$/u.exec(c.req.path)?.[1];
    if (id) {
      const document = await container
        .resolve(databaseManagerToken)
        .connection()
        .query.selectFrom('approvalFlowDocuments')
        .select('approvalKey')
        .where('id', '=', id)
        .executeTakeFirst<{ approvalKey: string }>();
      if (document && subjectOf(document.approvalKey))
        throw new ApprovalFlowsError(
          'WITHDRAW_NOT_ALLOWED',
          'Withdraw this request on its own page',
        );
    }
    await next();
  };

/**
 * Registers the function the flows in `approvals/` call. It belongs in a
 * provider's `register()`: since Approvals 3.0.0-beta.2 the build checks the
 * hooks against the functions registered by then, without booting anything
 * (2026-12-23).
 */
export function registerItamApprovalFunctions(
  container: ServiceContainer,
): void {
  if (!container.has(approvalFunctionsToken)) return;
  // Read when the plugin's routes are built, so it is set here, not at boot.
  if (container.has(approvalExtensionsToken))
    container.resolve(approvalExtensionsToken).requestGate =
      keepWithdrawalOnRecord(container);
  container.resolve(approvalFunctionsToken).register(
    defineApprovalFunction({
      name: 'itam.settleApproval',
      title: 'Settle a purchase order or a disposal',
      readOnly: false,
      args: z.strictObject({
        approvalKey: z.string(),
        number: z.string(),
        outcome: z.enum([
          'submitted',
          'approved',
          'rejected',
          'withdrawn',
          'terminated',
        ]),
      }),
      result: z.null(),
      async run(context, { approvalKey, number, outcome }) {
        const subject = subjectOf(approvalKey);
        const subjectId =
          subject && (await idOf(context.transaction, subject, number));
        const running = runningMove.getStore();
        if (running && !subjectId && subject === running.move.subjectType) {
          running.refusal = changedMeanwhile();
          throw running.refusal;
        }
        if (
          running &&
          subjectId &&
          running.move.subjectId === subjectId &&
          running.move.subjectType === subject
        ) {
          try {
            await running.move.apply(context.transaction);
          } catch (error) {
            running.refusal = error;
            throw error;
          }
          return null;
        }
        // Ended by an administrator on the plugin's own page.
        if (outcome === 'terminated' && subject && subjectId) {
          const { actor } = context;
          const service =
            subject === 'disposal'
              ? container.resolve(disposalServiceToken)
              : container.resolve(procurementServiceToken);
          await service.terminateApproval(context.transaction, subjectId, {
            actorId: 'id' in actor ? actor.id : 'system',
          });
          return null;
        }
        // The record's page checks who may do this; the plugin's cannot.
        throw new BusinessRuleError(
          'Submit and decide this request on its own page',
          'USE_RECORD_PAGE',
        );
      },
    }),
  );
}

/** Registers how the flows in `approvals/` find the approver; released on shutdown. */
export function registerItamApprovals(container: ServiceContainer): () => void {
  if (!container.has(approvalFunctionsToken)) return () => undefined;
  // ITAM tells the approver and the requester itself, with a link to the
  // record (the lifecycles' effects), so the plugin sends none.
  if (container.has(approvalExtensionsToken))
    container.resolve(approvalExtensionsToken).noticeResolver = () => ({
      channels: [],
      byChannel: {},
    });
  return container.resolve(userScopeServiceToken).register({
    key: CHOSEN_APPROVER,
    title: 'The approver the submitter chose',
    params: chosenApproverParams,
    needs: ({ field }) => ({ variables: [`values.${field}`] }),
    resolve({ field }, { variables }) {
      const values = variables?.values as Record<string, unknown> | undefined;
      // A person field holds the person: `{ id, nickname }`.
      const chosen = values?.[field];
      const id =
        typeof chosen === 'object' && chosen !== null && 'id' in chosen
          ? chosen.id
          : chosen;
      return Promise.resolve(
        (typeof id === 'string' && id) || typeof id === 'number'
          ? [String(id)]
          : [],
      );
    },
  });
}

/**
 * A deployment's first start opens both approvals: the plugin leaves an
 * imported flow closed until an administrator enables it, and nothing could
 * be submitted meanwhile. Only a flow nobody has ever opened or closed — its
 * settings were never written — is opened, so closing one, or keeping an
 * older version, stays the administrator's.
 */
export async function openItamApprovals(
  container: ServiceContainer,
): Promise<void> {
  if (!container.has(approvalManagementToken)) return;
  const management = container.resolve(approvalManagementToken);
  const { query } = container.resolve(databaseManagerToken).connection();
  for (const key of Object.values(APPROVAL_KEYS)) {
    const flow = await query
      .selectFrom('approvalFlows')
      .select('lastVersionNo')
      .where('key', '=', key)
      .executeTakeFirst<{ lastVersionNo: number }>();
    const settings = await query
      .selectFrom('approvalFlowSettings')
      .select('revision')
      .where('key', '=', key)
      .executeTakeFirst<{ revision: number }>();
    if (!flow?.lastVersionNo || settings?.revision) continue;
    const { no, revision } = await management.version(key, flow.lastVersionNo);
    await management.activate(
      { id: 'system', canCode: false },
      key,
      no,
      revision,
      true,
    );
  }
}
