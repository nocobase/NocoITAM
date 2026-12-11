import foundation from '@nocobase/app-plugin-foundation/client';
import defaultAccess from '@nocobase/app-plugin-authz-default-access/client';
import sharingRules from '@nocobase/app-plugin-authz-sharing-rules/client';
import restrictionRules from '@nocobase/app-plugin-authz-restriction-rules/client';
import {
  defineClientPlugin,
  defineClientPlugins,
  type AppClientPlugins,
} from '@nocobase/app-client/plugins';
import auditLocales from '@nocobase/audit/locales';
import apiKeys from '@nocobase/app-plugin-api-keys/client';
import authentication from '@nocobase/app-plugin-authentication/client';
import authorization from '@nocobase/app-plugin-authorization/client';
import { pagePermissionTitles } from './pages/settings/page-permission-titles.js';
import { permissionPageCatalog } from './pages/settings/permission-catalog.js';
import { permissionWorkspaceSelection } from './pages/settings/permission-workspace.js';
import databaseExplorer from '@nocobase/app-plugin-database-explorer/client';
import users from '@nocobase/app-plugin-users/client';
import notificationInApp from '@nocobase/app-plugin-notification-in-app/client';
import i18n from '@nocobase/app-plugin-i18n/client';
import notification from '@nocobase/app-plugin-notification/client';
import scheduler from '@nocobase/app-plugin-scheduler/client';
import file from '@nocobase/app-plugin-file/client';
import mail from '@nocobase/app-plugin-mail/client';
import agents from '@nocobase/app-plugin-agents/client';
import demoMode from '@nocobase/app-plugin-demo-mode/client';
import importExport from '@nocobase/app-plugin-import-export/client';
import globalSearch from '@nocobase/app-plugin-global-search/client';

const auditLabels = defineClientPlugin({
  packageName: '@nocobase/audit',
  locales: auditLocales,
});

// Array order is contribution order. A plugin is enabled by appearing in this
// list; removing its entry and its import disables it.
const clientPlugins: AppClientPlugins = defineClientPlugins([
  authentication(),
  // The Roles and permissions pages list this application's pages and business objects.
  authorization({
    pageCatalog: permissionPageCatalog,
    workspace: permissionWorkspaceSelection,
    pageTitles: pagePermissionTitles,
  }),
  defaultAccess(),
  sharingRules(),
  restrictionRules(),
  databaseExplorer(),
  users(),
  apiKeys(),
  i18n(),
  auditLabels(),
  // Application change: ITAM's /inbox route (client/routes.ts) renders the
  // plugin's inbox page with ITAM's AI suggestions and notices, under its
  // menu entry with the count beside it, so the plugin's own route and header
  // button are left out (as NocoCRM, template 2.0).
  notificationInApp({ inboxRoute: false, headerButton: false }),
  notification(),
  file(),
  scheduler(),
  mail({ routes: { mail: false, mailTeam: false } }),
  foundation(),
  // Application change: Asset Steward's own panel and header button
  // (layouts/agent-chat.tsx) and conversation pages (/agent-chat) take the
  // place of the plugin's ✦, panel and /chat pages; System settings › AI and
  // Personal settings › Agent stay. The plugin holds the chat's state around
  // the layout, where ITAM's panel, button and dock read it; `chatPath` gives
  // its links to a conversation ITAM's page (as NocoCRM, template 2.0).
  agents({
    headerAction: false,
    panel: false,
    chatRoutes: false,
    chatPath: '/agent-chat',
  }),
  demoMode(),
  importExport(),
  globalSearch(),
]);

export default clientPlugins;
