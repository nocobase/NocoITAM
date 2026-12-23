import type { TranslatableText } from './notifier.js';

/**
 * The templates ITAM sends, by id (2026-12-23). Every send names one, which is
 * how the notification plugin counts a template's sends and filters the
 * delivery log. Stored with each send: never rename one.
 */
export type ItamNotificationKind =
  | 'itam.loan-overdue'
  | 'itam.leaver-recovery'
  | 'itam.comment-mentioned'
  | 'itam.comment-replied'
  | 'itam.purchase-requested'
  | 'itam.purchase-approved'
  | 'itam.purchase-rejected'
  | 'itam.disposal-requested'
  | 'itam.disposal-approved'
  | 'itam.disposal-rejected'
  | 'itam.audit-started';

/**
 * What ITAM puts in somebody's inbox, one builder per scenario (template
 * 1.0.0-beta.92, 2026-11-10). The sending services and the notification
 * templates directory (`notification-templates.ts`) build the same title and
 * body from these, so a preview shows exactly what is sent.
 */
export interface ItamMessage {
  /** The template it is sent as: counted, and filtered by, in the settings. */
  readonly kind: ItamNotificationKind;
  readonly title: TranslatableText;
  readonly body: TranslatableText;
}

export const itamMessages = {
  /** A device on loan past its expected return date, to its owner. */
  loanOverdue: (input: {
    readonly deviceNo: string;
    readonly date: string;
  }): ItamMessage => ({
    kind: 'itam.loan-overdue',
    title: {
      key: 'notifications.loanOverdue',
      params: { deviceNo: input.deviceNo },
    },
    body: {
      key: 'notifications.loanOverdueBody',
      params: { date: input.date },
    },
  }),

  /** A leaver's holdings to recover, to each owner of some of them. */
  leaverRecovery: (input: {
    readonly name: string;
    readonly count: number;
  }): ItamMessage => ({
    kind: 'itam.leaver-recovery',
    title: {
      key: 'notifications.leaverRecovery',
      params: { name: input.name },
    },
    body: {
      key: 'notifications.leaverRecoveryBody',
      params: { count: input.count },
    },
  }),

  /** A comment that names somebody, to the people it names. */
  commentMentioned: (input: {
    readonly actor: string;
    readonly title: string;
    readonly text: string;
  }): ItamMessage => ({
    kind: 'itam.comment-mentioned',
    title: {
      key: 'notifications.commentMentioned',
      params: { actor: input.actor, title: input.title },
    },
    // The commenter's own words, as written.
    body: { text: input.text },
  }),

  /** A comment in a thread, to the others in it it does not name. */
  commentReplied: (input: {
    readonly actor: string;
    readonly title: string;
    readonly text: string;
  }): ItamMessage => ({
    kind: 'itam.comment-replied',
    title: {
      key: 'notifications.commentReplied',
      params: { actor: input.actor, title: input.title },
    },
    body: { text: input.text },
  }),

  /** A purchase order or disposal waiting for a decision, to its approver. */
  approvalRequested: (input: {
    readonly subject: 'purchase' | 'disposal';
    readonly title: string;
  }): ItamMessage => ({
    kind: `itam.${input.subject}-requested`,
    title: {
      key: 'notifications.approvalRequested',
      params: { title: input.title },
    },
    body: { key: 'notifications.approvalBody', params: {} },
  }),

  /** How a purchase order or disposal was decided, to its owner. */
  approvalDecided: (input: {
    readonly subject: 'purchase' | 'disposal';
    readonly outcome: 'approved' | 'rejected';
    readonly title: string;
    readonly comment: string;
  }): ItamMessage => ({
    kind: `itam.${input.subject}-${input.outcome}`,
    title: {
      key:
        input.outcome === 'approved'
          ? 'notifications.approvalApproved'
          : 'notifications.approvalRejected',
      params: { title: input.title },
    },
    // The approver's own sentence, passed through as written. Approving needs
    // none, and the inbox refuses a message without a body (2026-12-23).
    body: input.comment.trim()
      ? { text: input.comment }
      : { key: 'notifications.approvalNoComment', params: {} },
  }),

  /** A stocktake that has started, to the people counting. */
  auditStarted: (input: {
    readonly name: string;
    readonly date: string;
  }): ItamMessage => ({
    kind: 'itam.audit-started',
    title: {
      key: 'notifications.auditStarted',
      params: { name: input.name },
    },
    body: {
      key: 'notifications.auditStartedBody',
      params: { date: input.date },
    },
  }),
} as const;
