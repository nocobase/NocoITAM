import { AsyncLocalStorage } from 'node:async_hooks';

import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { ApprovalSubject } from './approvals.js';

/**
 * How a request is decided (2026-12-22): the approvals plugin runs every
 * approval — who is asked, whose turn it is, the outcome — and what the
 * outcome does to the purchase order or disposal is ITAM's, applied inside
 * the plugin's own transaction. The services describe each move as an
 * `ApprovalMove`; the plugin's hook (`approvals/<key>/hooks/`) calls back
 * `apply` once the approval has taken it, so both commit or neither does.
 */
export type ApprovalMoveAction =
  'submit' | 'approved' | 'rejected' | 'withdrawn' | 'cancelled';

export interface ApprovalMove {
  readonly subjectType: ApprovalSubject;
  readonly subjectId: string;
  readonly action: ApprovalMoveAction;
  readonly actorId: string;
  /** What the approval shows of the record, given when it is submitted. */
  readonly request?: {
    /** The `approvals` row's id, which the plugin's document is found by. */
    readonly approvalId: string;
    readonly title: string;
    readonly amount: number;
    readonly approverId: string;
  };
  readonly comment?: string;
  /**
   * Written as history rather than asked of anyone: the demo's requests,
   * dated in the past, which the plugin would date today.
   */
  readonly past?: boolean;
  /** What it does to the record, in the approval's transaction. */
  apply(connection: DatabaseConnection): Promise<unknown>;
}

export interface ApprovalNotAdopted {
  readonly subjectType: ApprovalSubject;
  readonly subjectId: string;
  readonly error: unknown;
}

export interface ApprovalEnginePort {
  run(move: ApprovalMove): Promise<void>;
  /** Lock existing approval runs before the scoped, locking business read. */
  loadForDelete<T>(
    connection: DatabaseConnection,
    subject: ApprovalSubject,
    id: string,
    load: () => Promise<T>,
  ): Promise<T>;
  /**
   * Gives every approval of ITAM's without a document of the plugin's —
   * asked before the plugin decided them, or written by the demo — the one
   * it lacks, dated as it was (2026-12-23), so 审批管理 counts what ITAM
   * does. Changes nothing on the record. Answers with those it could not: a
   * waiting one gets its document when decided.
   */
  adoptExisting(): Promise<readonly ApprovalNotAdopted[]>;
  /**
   * Removes what the plugin keeps of records being deleted, with them; before
   * the records themselves, whose numbers name it.
   */
  forget(
    connection: DatabaseConnection,
    subjectIds: readonly string[],
  ): Promise<void>;
}

export const approvalEnginePortToken: ServiceToken<ApprovalEnginePort> =
  createServiceToken<ApprovalEnginePort>('itam/approval-engine');

/**
 * The move alone, in a transaction of its own: what the demo's history is
 * written with, and all a container without the plugin (the logic tests')
 * has.
 */
export function directApprovals(database: DatabaseManager): ApprovalEnginePort {
  return {
    run: async (move) => {
      await database.transaction((connection) => move.apply(connection));
    },
    loadForDelete: (_connection, _subject, _id, load) => load(),
    adoptExisting: () => Promise.resolve([]),
    forget: () => Promise.resolve(),
  };
}

interface RunningMove {
  readonly move: ApprovalMove;
  /** The refusal itself: the plugin reports a hook's failure without it. */
  refusal?: unknown;
}

/** The move the plugin is being asked to make, seen from inside its hook. */
export const runningMove: AsyncLocalStorage<RunningMove> =
  new AsyncLocalStorage<RunningMove>();
