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
 * A purchase order's lifecycle (2026-10-19, after the disposals'): draft → pendingApproval → approved →
 * ordered → partiallyReceived → completed, rejected as the side exit of the
 * decision, withdrawal back to draft, and cancelled from any step before
 * goods arrive. The runtime writes the state, its version and the log entry
 * in the procurement service's own transaction and refuses a stale or
 * concurrent move; the service writes what a move carries along — the
 * approval, the received devices, stock and seats, the timeline — in that
 * same transaction, and the approver and the owner are told through the
 * effects below, which are retried.
 *
 * Receiving is two transitions, because receiving more of an order already
 * partly received changes nothing about where it stands: `receivePartly`
 * moves an ordered order to partially received, and `complete` moves it on
 * once every line is in. The service fires whichever the lines call for.
 *
 * The names below are stored with every log entry and effect run: never
 * rename the lifecycle, a state, a transition or an effect casually.
 */

export const PURCHASE_ORDER_LIFECYCLE = 'purchaseOrders';

export type PurchaseOrderState =
  | 'draft'
  | 'pendingApproval'
  | 'approved'
  | 'rejected'
  | 'ordered'
  | 'partiallyReceived'
  | 'completed'
  | 'cancelled';

interface PurchaseOrderRecord extends LifecycleRecord {
  readonly status: PurchaseOrderState;
  readonly orderNo?: unknown;
  readonly description?: unknown;
  readonly ownerId?: unknown;
  readonly createdById?: unknown;
}

interface PurchaseOrderLifecycleServices {
  /**
   * The order's approval requests, newest first, read through the
   * transition's own transaction while one is decided.
   */
  approvals(orderId: string): Promise<readonly Row[]>;
  /** How many lines the order has, read the same way. */
  lineCount(orderId: string): Promise<number>;
  readonly notifier: ItamNotifier;
}

export interface PurchaseOrderTypes {
  record: PurchaseOrderRecord;
  state: PurchaseOrderState;
  parameters: ApproverRangeParameters;
  services: PurchaseOrderLifecycleServices;
}

/** 设置 → 流程 → 采购: whom a submitter may pick as the approver. */
export const purchaseOrderApproverRange: ParameterGroup = approverRangeGroup(
  'purchaseOrderApprovers',
);

type Context = TransitionContext<PurchaseOrderTypes>;

const ownerOnly = (context: Context): GuardVerdict =>
  raisedIt(context) || {
    code: 'NOT_OWNER',
    message: 'Only the owner can edit, submit or withdraw this request',
  };

const titleOf = (record: PurchaseOrderRecord): string =>
  requestTitle(record.orderNo, record.description);

/** The approver it waits on is told, once the request is in. */
const notifyApprover = defineEffect<PurchaseOrderTypes>({
  name: 'purchaseOrders.notifyApprover',
  retry: { attempts: 5, backoffMs: 5_000, factor: 3 },
  timeoutMs: 60_000,
  async run({ record, input, services, idempotencyKey }) {
    await services.notifier.deliver({
      key: idempotencyKey,
      ...approvalRequest(input, titleOf(record)),
      url: `/purchases/${text(record.id)}`,
      source: { type: 'purchaseOrder', referenceId: text(record.id) },
    });
  },
});

/** The owner is told how it was decided, in the approver's words. */
const notifyDecision = defineEffect<PurchaseOrderTypes>({
  name: 'purchaseOrders.notifyDecision',
  retry: { attempts: 5, backoffMs: 5_000, factor: 3 },
  timeoutMs: 60_000,
  async run({ record, input, to, services, idempotencyKey }) {
    await services.notifier.deliver({
      key: idempotencyKey,
      to: people(input, 'ownerId'),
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
      url: `/purchases/${text(record.id)}`,
      source: { type: 'purchaseOrder', referenceId: text(record.id) },
    });
  },
});

export const purchaseOrderLifecycle: Lifecycle<PurchaseOrderTypes> =
  defineLifecycle<PurchaseOrderTypes>({
    name: PURCHASE_ORDER_LIFECYCLE,
    // Identity of a version of the process (lifecycle 0.1.0-beta.6,
    // 2026-11-23): its key is its name, this is version 1, and each record
    // names the definition that created it in `lifecycleDefinition`
    // (202611230001_lifecycle_definition_bindings). Never change these.
    key: PURCHASE_ORDER_LIFECYCLE,
    version: 1,
    collection: PURCHASE_ORDER_LIFECYCLE,
    definitionField: LIFECYCLE_DEFINITION_FIELD,
    initial: 'draft',
    parameters: { approverRange: DEFAULT_APPROVER_RANGE },
    // Frozen into each record's snapshot when it is created (lifecycle
    // 0.1.0-beta.6, 2026-11-23; read live before).
    parameterConfiguration: {
      groups: [purchaseOrderApproverRange],
    },
    states: [
      'draft',
      'pendingApproval',
      'approved',
      'rejected',
      'ordered',
      'partiallyReceived',
      { name: 'completed', final: true },
      { name: 'cancelled', final: true },
    ],
    transitions: {
      submit: {
        title: 'Submit',
        from: ['draft', 'rejected'],
        to: 'pendingApproval',
        guard: async (context) => {
          const owner = ownerOnly(context);
          if (owner !== true) return owner;
          return (
            (await context.services.lineCount(text(context.record.id))) > 0 || {
              code: 'NO_LINES',
              message: 'Add at least one line before submitting',
              kind: 'precondition',
            }
          );
        },
        set: touched,
      },
      ...approvalTransitions(ownerOnly, notifyDecision),
      // Placing the order is the buyer's step: the grant decides who.
      order: {
        title: 'Order',
        from: 'approved',
        to: 'ordered',
        accept: ['orderedAt', 'expectedAt'],
        set: touched,
      },
      receivePartly: {
        title: 'Receive part',
        from: 'ordered',
        to: 'partiallyReceived',
        set: touched,
      },
      complete: {
        title: 'Receive all',
        from: ['ordered', 'partiallyReceived'],
        to: 'completed',
        accept: ['receivedAt'],
        set: touched,
      },
      // Not from rejected: that order waits on nothing, and its owner's move
      // is to fix it and ask again. Not once goods have arrived.
      cancel: {
        title: 'Cancel',
        from: ['draft', 'pendingApproval', 'approved', 'ordered'],
        to: 'cancelled',
        guard: involvedOnly(
          'Only the owner or the approver can cancel this order',
        ),
        validate: (input) =>
          text(input.cancelReason).trim()
            ? null
            : [{ field: 'cancelReason', message: 'A reason is required' }],
        accept: ['cancelReason'],
        set: touched,
      },
    },
    onEnter: { pendingApproval: [notifyApprover] },
  });
