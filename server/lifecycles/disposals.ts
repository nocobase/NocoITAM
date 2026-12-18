import {
  defineEffect,
  defineLifecycle,
  type GuardVerdict,
  type Lifecycle,
  type LifecycleRecord,
  type ParameterGroup,
  type TransitionContext,
} from '@nocobase/lifecycle';

import {
  approvalRequest,
  approvalTransitions,
  involvedOnly,
  people,
  raisedIt,
  text,
  touched,
} from './approval.js';
import { LIFECYCLE_DEFINITION_FIELD } from './definition-field.js';

import { requestTitle } from '../providers/itam/approvals.js';
import {
  approverRangeGroup,
  DEFAULT_APPROVER_RANGE,
  type ApproverRangeParameters,
} from './approver-range.js';
import type { Row } from '../providers/itam/collection-query.js';
import type { ItamNotifier } from '../providers/itam/notifier.js';

/**
 * A disposal's lifecycle (2026-10-18, the first record lifecycle): draft → pendingApproval → approved →
 * executed, rejected as the side exit, and withdrawal back to draft. The
 * runtime writes the state, its version and the log entry in the disposal
 * service's own transaction, and refuses a stale or concurrent decision; the
 * service does what a transition carries along in that same transaction —
 * the approval request, reclaiming what the devices hold, moving the
 * devices, the timeline — and tells people after commit through the
 * effects below, which are retried.
 *
 * The names below are stored with every log entry and effect run: never
 * rename the lifecycle, a state, a transition or an effect casually (see
 * `.agents/skills/nocobase-app-development/references/lifecycle.md`,
 * "Changing a definition in production").
 */

export const DISPOSAL_LIFECYCLE = 'disposals';

export type DisposalState =
  'draft' | 'pendingApproval' | 'approved' | 'rejected' | 'executed';

interface DisposalRecord extends LifecycleRecord {
  readonly status: DisposalState;
  readonly disposalNo?: unknown;
  readonly description?: unknown;
  readonly ownerId?: unknown;
  readonly createdById?: unknown;
  readonly deviceCount?: unknown;
}

interface DisposalLifecycleServices {
  /**
   * The disposal's approval requests, newest first, read through the
   * transition's own transaction while one is decided (a guard reading
   * through the database manager would wait forever on SQLite's single
   * connection).
   */
  approvals(disposalId: string): Promise<readonly Row[]>;
  readonly notifier: ItamNotifier;
}

export interface DisposalTypes {
  record: DisposalRecord;
  state: DisposalState;
  parameters: ApproverRangeParameters;
  services: DisposalLifecycleServices;
}

/** 设置 → 流程 → 报废: whom a submitter may pick as the approver. */
export const disposalApproverRange: ParameterGroup =
  approverRangeGroup('disposalApprovers');

type Context = TransitionContext<DisposalTypes>;

const ownerOnly = (context: Context): GuardVerdict =>
  raisedIt(context) || {
    code: 'NOT_OWNER',
    message: 'Only the owner can submit or withdraw this request',
  };

const titleOf = (record: DisposalRecord): string =>
  requestTitle(record.disposalNo, record.description);

/** The approver it waits on is told, once the request is in. */
const notifyApprover = defineEffect<DisposalTypes>({
  name: 'disposals.notifyApprover',
  retry: { attempts: 5, backoffMs: 5_000, factor: 3 },
  timeoutMs: 60_000,
  async run({ record, input, services, idempotencyKey }) {
    await services.notifier.deliver({
      key: idempotencyKey,
      ...approvalRequest(input, titleOf(record)),
      url: `/disposals/${text(record.id)}`,
      source: { type: 'disposal', referenceId: text(record.id) },
    });
  },
});

/** Whoever asked is told how it was decided, in the approver's words. */
const notifyDecision = defineEffect<DisposalTypes>({
  name: 'disposals.notifyDecision',
  retry: { attempts: 5, backoffMs: 5_000, factor: 3 },
  timeoutMs: 60_000,
  async run({ record, input, to, services, idempotencyKey }) {
    await services.notifier.deliver({
      key: idempotencyKey,
      to: people(input, 'requestedById'),
      actorId: text(input.decidedById),
      title: {
        key:
          to === 'approved'
            ? 'notifications.approvalApproved'
            : 'notifications.approvalRejected',
        params: { title: titleOf(record) },
      },
      // The approver's own sentence, passed through as written.
      body: { text: text(input.comment) },
      url: `/disposals/${text(record.id)}`,
      source: { type: 'disposal', referenceId: text(record.id) },
    });
  },
});

/** What carrying it out writes onto the disposal with its state. */
const EXECUTION_FIELDS = [
  'disposedAt',
  'proceeds',
  'expenses',
  'currency',
  'recipientVendorId',
  'recipientName',
  'dataWipe',
  'wipeMethod',
  'executedById',
] as const;

export const disposalLifecycle: Lifecycle<DisposalTypes> =
  defineLifecycle<DisposalTypes>({
    name: DISPOSAL_LIFECYCLE,
    // Identity of a version of the process (lifecycle 0.1.0-beta.6,
    // 2026-11-23): its key is its name, this is version 1, and each record
    // names the definition that created it in `lifecycleDefinition`
    // (202611230001_lifecycle_definition_bindings). Never change these.
    key: DISPOSAL_LIFECYCLE,
    version: 1,
    collection: DISPOSAL_LIFECYCLE,
    definitionField: LIFECYCLE_DEFINITION_FIELD,
    initial: 'draft',
    parameters: { approverRange: DEFAULT_APPROVER_RANGE },
    // Frozen into each record's snapshot when it is created (lifecycle
    // 0.1.0-beta.6, 2026-11-23; read live before).
    parameterConfiguration: {
      groups: [disposalApproverRange],
    },
    states: [
      'draft',
      'pendingApproval',
      'approved',
      'rejected',
      { name: 'executed', final: true },
    ],
    transitions: {
      submit: {
        title: 'Submit',
        from: ['draft', 'rejected'],
        to: 'pendingApproval',
        guard: (context) => {
          const owner = ownerOnly(context);
          if (owner !== true) return owner;
          return (
            Number(context.record.deviceCount ?? 0) > 0 || {
              code: 'NO_DEVICES',
              message: 'Add at least one device before submitting',
              kind: 'precondition',
            }
          );
        },
        set: touched,
      },
      ...approvalTransitions(ownerOnly, notifyDecision),
      execute: {
        title: 'Execute',
        from: 'approved',
        to: 'executed',
        guard: involvedOnly(
          'Only the owner or the approver can carry out this disposal',
        ),
        accept: [...EXECUTION_FIELDS],
        set: touched,
      },
    },
    onEnter: { pendingApproval: [notifyApprover] },
  });
