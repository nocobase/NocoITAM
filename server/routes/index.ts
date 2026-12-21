import type { Application } from '@nocobase/app-server/application';
import {
  defineRootRoutes,
  type AppRouteContribution,
} from '@nocobase/app-server/router';
import { pushManifest } from '@nocobase/app-plugin-notification-web-push/server';
import { Hono } from 'hono';

/**
 * The installation metadata `index.html` links, so the application can be added to a phone's home screen, which iOS
 * requires before a site may use browser push. It names the application after `client.app.title`, read on each
 * request so a configuration change applies on the next load.
 */
const manifest = defineRootRoutes<Application>((app) => {
  const router = new Hono();
  router.get('/manifest.webmanifest', (context) => {
    const title =
      app.config.get<string>('client.app.title')?.trim() || 'NocoITAM';
    context.header('Content-Type', 'application/manifest+json; charset=utf-8');
    context.header('Cache-Control', 'no-cache');
    return context.body(
      JSON.stringify(
        pushManifest(app.publicBasePath, {
          name: title,
          shortName: title,
          themeColor: '#047857',
          icons: [
            {
              src: 'assets/favicon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
            },
          ],
        }),
      ),
    );
  });
  return router;
});

import { aiRoutes } from './itam/ai.js';
import { agentCommandRoutes } from './itam/agent-commands.js';
import { agentRoutes } from './itam/agents.js';
import { approvalRoutes } from './itam/approvals.js';
import { commentRoutes } from './itam/comments.js';
import { deviceRoutes } from './itam/devices.js';
import { deviceSyncRoutes } from './itam/device-sync.js';
import { auditRoutes } from './itam/audits.js';
import { disposalRoutes } from './itam/disposals.js';
import { repairRoutes } from './itam/repairs.js';
import { reportRoutes } from './itam/reports.js';
import { userDirectoryRoutes } from './itam/users.js';
import { workbenchRoutes } from './itam/workbench.js';
import { noticeRoutes } from './itam/notices.js';
import {
  attachmentFileRoutes,
  attachmentLinkRoutes,
} from './itam/attachments.js';
import { purchaseOrderRoutes } from './itam/purchase-orders.js';
import { entitlementRoutes } from './itam/entitlements.js';
import { stockRoutes } from './itam/stock.js';
import { masterDataRoutes } from './itam/master-data.js';
import { settingsRoutes } from './itam/settings.js';

const routes: readonly AppRouteContribution<Application>[] = [
  manifest,
  settingsRoutes,
  userDirectoryRoutes,
  workbenchRoutes,
  noticeRoutes,
  reportRoutes,
  aiRoutes,
  agentCommandRoutes,
  agentRoutes,
  masterDataRoutes,
  deviceRoutes,
  deviceSyncRoutes,
  stockRoutes,
  entitlementRoutes,
  purchaseOrderRoutes,
  approvalRoutes,
  commentRoutes,
  repairRoutes,
  auditRoutes,
  disposalRoutes,
  attachmentLinkRoutes,
  ...attachmentFileRoutes,
];

export default routes;
