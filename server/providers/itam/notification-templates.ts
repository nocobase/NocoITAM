import type {
  NotificationI18nText,
  NotificationTemplateDefinition,
  NotificationTemplateView,
} from '@nocobase/app-plugin-notification/server';

import {
  itamMessages,
  type ItamMessage,
  type ItamNotificationKind,
} from './notification-messages.js';
import type { TranslatableText } from './notifier.js';

/**
 * ITAM's notifications in System settings → Notification management →
 * Notification templates (template 1.0.0-beta.92, 2026-11-10): each scenario
 * ITAM sends, with its trigger, recipients and a preview rendered by the same
 * builder the sending service calls (`notification-messages.ts`) on
 * synthetic values. Nothing here reads a record, resolves a user or sends.
 *
 * Every registered word is a translation key into the client's copy
 * (`admin.notificationTemplates` in client/locales/admin/, in every
 * language), which the Notification plugin's pages read in the reader's
 * language, with the English here as the fallback (template 2.0.0-beta.13,
 * 2026-12-09, as NocoCRM has it); a change here is made there too.
 *
 * Purchase orders, disposals and stocktakes joined on 2026-12-23. They have
 * categories of their own rather than the approvals plugin's Approvals, whose
 * templates ITAM never sends (`noticeResolver` in `approval-plugin.ts`).
 */
export interface ItamTemplateContext {
  /** Resolves a message in a language, as the notifier does in the deployment's. */
  readonly translate: (
    locale: string,
    text: TranslatableText,
  ) => string | Promise<string>;
  /** The languages the server's messages are written in, the deployment's first. */
  readonly locales: readonly string[];
  /** The in-app channel ITAM sends through, described without probing it. */
  readonly channels: () => NotificationTemplateView['channels'];
}

// A word of the client's copy, by its path under `admin.notificationTemplates`.
const worded = (path: string, defaultValue: string): NotificationI18nText => ({
  ns: 'itam',
  key: `admin.notificationTemplates.${path}`,
  defaultValue,
});
// `itam.loan-overdue` → `loanOverdue`, the item's key in the client's copy.
const itemKey = (id: string): string =>
  id
    .replace(/^itam\./, '')
    .replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

interface Scenario<Input> {
  readonly id: ItamNotificationKind;
  /** The directory's group (2026-11-10): what the notification is about. */
  readonly category:
    'Devices' | 'People' | 'Comments' | 'Purchases' | 'Disposals' | 'Audits';
  /** The item whose words, all but the name, it shares; its own by default. */
  readonly words?: string;
  readonly name: string;
  readonly trigger: string;
  readonly recipients: string;
  readonly businessRule: string;
  readonly variables: readonly { name: string; description: string }[];
  readonly build: (input: Input) => ItamMessage;
  /** Placeholders, shown as the template's shape. */
  readonly definition: Input;
  /** Fixed synthetic values: no real person, device or link. */
  readonly sample: Input;
}

/** A scenario with its input type closed over: the message for either example. */
interface ListedScenario extends Omit<
  Scenario<unknown>,
  'build' | 'definition' | 'sample'
> {
  readonly message: (example: 'definition' | 'sample') => ItamMessage;
}

const scenario = <Input>({
  build,
  definition,
  sample,
  ...rest
}: Scenario<Input>): ListedScenario => ({
  ...rest,
  message: (example) => build(example === 'sample' ? sample : definition),
});

const REQUEST_TITLE = {
  name: 'title',
  description: 'The request’s number and description.',
};
/** The three notifications of one kind of request: asked, approved, rejected. */
const approvalScenarios = (
  subject: 'purchase' | 'disposal',
  category: 'Purchases' | 'Disposals',
  label: string,
  sampleTitle: string,
): readonly ListedScenario[] => [
  scenario({
    id: `itam.${subject}-requested`,
    category,
    name: `${label} awaiting approval`,
    words: 'approvalRequested',
    trigger: 'A request is submitted for approval.',
    recipients: 'The approver the submitter chose.',
    businessRule: 'Once per submission.',
    variables: [REQUEST_TITLE],
    build: itamMessages.approvalRequested,
    definition: { subject, title: '{{title}}' },
    sample: { subject, title: sampleTitle },
  }),
  ...(['approved', 'rejected'] as const).map((outcome) =>
    scenario({
      id: `itam.${subject}-${outcome}`,
      category,
      name: `${label} ${outcome}`,
      words: outcome === 'approved' ? 'approvalApproved' : 'approvalRejected',
      trigger:
        outcome === 'approved'
          ? 'The approver approves the request.'
          : 'The approver rejects the request.',
      recipients: 'The request’s owner, unless they decided it themselves.',
      businessRule: 'Once per decision.',
      variables: [
        REQUEST_TITLE,
        {
          name: 'comment',
          description: 'The approver’s comment, in their own words.',
        },
      ],
      build: itamMessages.approvalDecided,
      definition: {
        subject,
        outcome,
        title: '{{title}}',
        comment: '{{comment}}',
      },
      sample: {
        subject,
        outcome,
        title: sampleTitle,
        comment:
          outcome === 'approved'
            ? 'Fine, please go ahead.'
            : 'Please add the reason and submit it again.',
      },
    }),
  ),
];

const SCENARIOS: readonly ListedScenario[] = [
  scenario({
    id: 'itam.loan-overdue',
    category: 'Devices',
    name: 'Loan overdue',
    trigger:
      'The daily overdue-loan check finds a device on loan past its expected return date.',
    recipients: 'The device’s owner (负责人).',
    businessRule:
      'Runs with the scheduled job; sent once per device and expected date.',
    variables: [
      { name: 'deviceNo', description: 'The device’s number.' },
      { name: 'date', description: 'The expected return date.' },
    ],
    build: itamMessages.loanOverdue,
    definition: { deviceNo: '{{deviceNo}}', date: '{{date}}' },
    sample: { deviceNo: 'DE-000123', date: '2026-01-15' },
  }),
  scenario({
    id: 'itam.leaver-recovery',
    category: 'People',
    name: 'Leaver recovery',
    trigger:
      'A person is marked as leaving while devices, stock or seats are still assigned to them.',
    recipients:
      'Each owner (负责人) of some of those holdings, about their own share; never the person who acted.',
    businessRule: 'Sent once per leaver and owner.',
    variables: [
      { name: 'name', description: 'The leaver’s name.' },
      {
        name: 'count',
        description:
          'How many of their holdings are the recipient’s to settle.',
      },
    ],
    build: itamMessages.leaverRecovery,
    definition: { name: '{{name}}', count: 0 },
    sample: { name: 'Alex Example', count: 3 },
  }),
  scenario({
    id: 'itam.comment-mentioned',
    category: 'Comments',
    name: 'Mentioned in a comment',
    trigger: 'A comment on a record names somebody with @.',
    recipients: 'The people the comment names, except its author.',
    businessRule: 'Sent once per comment.',
    variables: [
      { name: 'actor', description: 'The comment’s author.' },
      { name: 'title', description: 'The record commented on.' },
      {
        name: 'text',
        description: 'The comment, shortened; the author’s own words.',
      },
    ],
    build: itamMessages.commentMentioned,
    definition: { actor: '{{actor}}', title: '{{title}}', text: '{{text}}' },
    sample: {
      actor: 'Sam Example',
      title: 'DE-000123',
      text: 'Could you check the battery before it goes out again?',
    },
  }),
  scenario({
    id: 'itam.comment-replied',
    category: 'Comments',
    name: 'Reply in a comment thread',
    trigger: 'Somebody comments on a record others have commented on.',
    recipients:
      'Everyone earlier in the thread the comment does not name, except its author.',
    businessRule: 'Sent once per comment.',
    variables: [
      { name: 'actor', description: 'The comment’s author.' },
      { name: 'title', description: 'The record commented on.' },
      {
        name: 'text',
        description: 'The comment, shortened; the author’s own words.',
      },
    ],
    build: itamMessages.commentReplied,
    definition: { actor: '{{actor}}', title: '{{title}}', text: '{{text}}' },
    sample: {
      actor: 'Sam Example',
      title: 'DE-000123',
      text: 'Done, it holds a full charge now.',
    },
  }),
  ...approvalScenarios(
    'purchase',
    'Purchases',
    'Purchase order',
    'PO-000123 Laptops for the new office',
  ),
  ...approvalScenarios(
    'disposal',
    'Disposals',
    'Disposal',
    'DP-000123 Worn-out monitors',
  ),
  scenario({
    id: 'itam.audit-started',
    category: 'Audits',
    name: 'Audit started',
    trigger: 'An audit is started.',
    recipients: 'The people counting, except whoever started it.',
    businessRule: 'Once per audit and person.',
    variables: [
      { name: 'name', description: 'The audit’s name.' },
      { name: 'date', description: 'The planned end date.' },
    ],
    build: itamMessages.auditStarted,
    definition: { name: '{{name}}', date: '{{date}}' },
    sample: { name: 'Year-end audit', date: '2026-01-31' },
  }),
];

/** The directory entries; `register` each, keeping what it returns to release. */
export function itamNotificationTemplates(
  context: ItamTemplateContext,
): NotificationTemplateDefinition[] {
  return SCENARIOS.map((item) => {
    const key = itemKey(item.id);
    const word = (field: string, english: string) =>
      worded(`items.${item.words ?? key}.${field}`, english);
    return {
      id: item.id,
      contributor: 'NocoITAM',
      category: worded(
        `categories.${item.category.toLowerCase()}`,
        item.category,
      ),
      categoryKey: item.category.toLowerCase(),
      name: worded(`items.${key}.name`, item.name),
      trigger: word('trigger', item.trigger),
      recipients: word('recipients', item.recipients),
      businessRule: word('rule', item.businessRule),
      locales: context.locales,
      languagePolicy: worded(
        'itamLanguage',
        'Written in the deployment’s default language, whatever the reader’s interface language; a comment’s text passes through as its author wrote it.',
      ),
      variables: item.variables.map((variable) => ({
        name: variable.name,
        description: word(`variables.${variable.name}`, variable.description),
      })),
      channels: context.channels,
      render: async (locale, example) => {
        const message = item.message(example);
        return {
          title: await context.translate(locale, message.title),
          body: await context.translate(locale, message.body),
        };
      },
    };
  });
}
