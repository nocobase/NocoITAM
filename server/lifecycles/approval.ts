import type {
  GuardVerdict,
  JsonObject,
  LifecycleRecord,
} from '@nocobase/lifecycle';
import type { Row } from '../providers/itam/collection-query.js';
import { itamMessages } from '../providers/itam/notification-messages.js';

interface ApprovalContext {
  readonly actor: { readonly id: string };
  readonly record: LifecycleRecord & {
    readonly ownerId?: unknown;
    readonly createdById?: unknown;
  };
  readonly services: { approvals(id: string): Promise<readonly Row[]> };
}

export const text = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'bigint'
      ? String(value)
      : '';

const approverIdsOf = (approval: Row | undefined): readonly string[] =>
  Array.isArray(approval?.approverIds)
    ? (approval.approverIds as unknown[]).map(text)
    : [];

export const raisedIt = ({ record, actor }: ApprovalContext): boolean =>
  actor.id === text(record.ownerId) || actor.id === text(record.createdById);

/** Only the approver the request names decides it. */
const approverOnly = async ({
  record,
  actor,
  services,
}: ApprovalContext): Promise<GuardVerdict> => {
  const pending = (await services.approvals(text(record.id))).find(
    (approval) => approval.status === 'pending',
  );
  if (!pending)
    return {
      code: 'NOT_PENDING',
      message: 'No pending approval',
      kind: 'precondition',
    };
  const approvers = approverIdsOf(pending);
  return (
    approvers.length === 0 ||
    approvers.includes(actor.id) || {
      code: 'NOT_APPROVER',
      message: 'You are not an approver for this amount',
    }
  );
};

export const involvedOnly =
  (message: string) =>
  async (context: ApprovalContext): Promise<GuardVerdict> => {
    if (raisedIt(context)) return true;
    const trail = await context.services.approvals(text(context.record.id));
    return (
      trail.some(
        (approval) =>
          text(approval.decidedById) === context.actor.id ||
          approverIdsOf(approval).includes(context.actor.id),
      ) || {
        code: 'NOT_INVOLVED',
        message,
      }
    );
  };

export const touched = ({ now }: { readonly now: Date }) => ({
  updatedAt: now,
});

/**
 * Who a move concerns travels in its input, which the log keeps with it:
 * submitting names the approver it asks and who asks, deciding names whom
 * to tell and who decided. An effect reads them there rather than from the
 * approval table, which a retry later may find changed.
 */
export const people = (input: JsonObject, field: string): string[] => {
  const value = input[field];
  return (Array.isArray(value) ? value : [value]).map(text).filter(Boolean);
};

export function approvalRequest(
  input: JsonObject,
  subject: 'purchase' | 'disposal',
  title: string,
) {
  return {
    to: people(input, 'approverIds'),
    actorId: text(input.requestedById),
    ...itamMessages.approvalRequested({ subject, title }),
  };
}

// The caller supplies its own ownership verdict and decision notification.
export function approvalTransitions<Guard, Effect>(
  ownerOnly: Guard,
  notifyDecision: Effect,
) {
  return {
    withdraw: {
      title: 'Withdraw',
      from: 'pendingApproval',
      to: 'draft',
      guard: ownerOnly,
      set: touched,
    },
    approve: {
      title: 'Approve',
      from: 'pendingApproval',
      to: 'approved',
      guard: approverOnly,
      set: touched,
      effects: [notifyDecision],
    },
    reject: {
      title: 'Reject',
      from: 'pendingApproval',
      to: 'rejected',
      guard: approverOnly,
      set: touched,
      effects: [notifyDecision],
    },
  } as const;
}
