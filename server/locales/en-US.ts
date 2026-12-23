import type { LocaleResource } from '@nocobase/i18n';

// The application's own server-side wording. It is empty because every string the server produces today belongs to a
// plugin's namespace; add keys here as the application starts producing its own, and use `overrides` to reword a
// plugin's.
const enUS = {
  // Every notification the register sends. They are keys rather than prose
  // because the message is written into somebody's inbox, and this
  // application does not write English into a record.
  notifications: {
    approvalRequested: 'Approval requested: {{title}}',
    commentMentioned: '{{actor}} mentioned you on {{title}}',
    commentReplied: '{{actor}} replied on {{title}}',
    approvalApproved: 'Approved: {{title}}',
    approvalRejected: 'Rejected: {{title}}',
    approvalBody: 'A request is waiting for your decision',
    approvalNoComment: 'The approver left no comment',
    auditStarted: 'Audit started: {{name}}',
    auditStartedBody: 'Planned until {{date}}',
    loanOverdue: 'Loan overdue: {{deviceNo}}',
    loanOverdueBody: 'Expected back on {{date}}',
    leaverRecovery: 'Recover from {{name}}',
    leaverRecoveryBody: '{{count}} of their holdings are yours to settle',
  },
  scheduler: {
    deviceSync: {
      title: 'Device sync',
      description:
        "Pulls the device list from the connected MDM platforms (Intune, Jamf Pro), updates each device's MDM details and links devices in the register by serial number. Does nothing when no platform is connected.",
    },
    leavers: {
      title: 'Employment status update',
      description:
        "Marks joiners as active once their first day has come, and people as left once their leave date has come. Runs before the daily maintenance, so that day's reminders list what leavers still hold.",
    },
    daily: {
      title: 'Daily asset maintenance',
      description:
        'Rolls the end dates of auto-renewing subscriptions forward, releases lapsed reservations and refreshes the reminders under Needs attention on the workbench.',
    },
    monthly: {
      title: 'Monthly asset depreciation',
      description:
        "Recalculates every device's book value and accumulated depreciation by its depreciation method.",
    },
    prune: {
      title: 'Clean up submission receipts',
      description:
        'Delete expired receipts used to prevent duplicate submissions.',
    },
  },
};

export type AppServerResource = LocaleResource<typeof enUS>;

export default enUS;
