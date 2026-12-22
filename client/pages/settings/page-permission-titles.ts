import type { PagePermissionTitles } from '@nocobase/app-plugin-authorization/client/settings';
import { demoSettingsRoutes } from '../../lib/itam/demo-routes.js';

/** Permission labels for application pages without navigation/breadcrumb titles (including overlays).
 * Keys are existing route names; values are application translation keys.
 * Do not add navigation/breadcrumbs or change authorization ids just to name a permission.
 */
export const pagePermissionTitles: PagePermissionTitles = {
  // Application change (ITAM, 2026-10-24): 设置's tabs all check the one
  // page grant `itam-settings` (client/routes.ts), which is named for all of
  // them, and so does the business guidance under AI (2026-12-22). The
  // receipt agent's tab went to the Agents page on 2026-12-11.
  ...Object.fromEntries(
    [
      'itam-settings',
      'itam-settings-reminders',
      'itam-settings-numbering',
      'itam-settings-mdm',
      'itam-settings-flows',
      'itam-settings-guidance',
      ...demoSettingsRoutes.map((route) => route.name),
    ].map((name) => [name, 'admin.pages.itamSettings']),
  ),
};
