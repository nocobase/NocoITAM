import type { PermissionWorkspaceSelection } from '@nocobase/app-plugin-authorization/client/settings';

/**
 * Configure this selection whenever the app adds a business feature. Give each action a localized description,
 * map each page's primary and related objects, and name additional scope slots with registered collection titles.
 * The authorization plugin reads it through its `workspace` option in `client/plugins.ts`; see
 * .agents/skills/nocobase-app-development/references/authorization.md for the role editor example.
 */

/**
 * ITAM's composites (server/providers/itam/authz-resources.ts): one
 * `itam.<collection>` per Collection with operations of its own, each listed
 * with all of them. tests/logic/itam-permission-workspace.test.ts holds this
 * list equal to the server's. ITAM's settings item (`itam.settings`) is
 * placed by the server (`authz.ui.place` in server/providers/itam/index.ts).
 */
const itamOperations: Readonly<Record<string, readonly string[]>> = {
  people: ['markLeft'],
  devices: [
    'assign',
    'return',
    'transfer',
    'loan',
    'reserve',
    'correctStatus',
    'export',
  ],
  stockItems: ['issue', 'stockIn', 'export'],
  entitlements: ['assignSeat', 'viewKey', 'export'],
  purchaseOrders: ['submit', 'approve', 'order', 'receive', 'export'],
  approvals: ['decide'],
  repairs: ['complete'],
  auditTasks: ['start', 'count', 'finish', 'resolve', 'cancel', 'export'],
  disposals: ['submit', 'approve', 'execute', 'export'],
};

export const permissionWorkspaceSelection: PermissionWorkspaceSelection = {
  // Application change (ITAM, 2026-10-24): ITAM's business operations; the
  // template's list starts empty.
  business: Object.entries(itamOperations).map(([collection, actions]) => ({
    type: 'composite',
    id: `itam.${collection}`,
    actions,
  })),
};
