import { appEdition } from '#lib/edition';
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
import databaseExplorer from '@nocobase/app-plugin-database-explorer/client';
import users from '@nocobase/app-plugin-users/client';
import notificationInApp from '@nocobase/app-plugin-notification-in-app/client';
import i18n from '@nocobase/app-plugin-i18n/client';
import notification from '@nocobase/app-plugin-notification/client';
import webPush, {
  setAppBadge,
} from '@nocobase/app-plugin-notification-web-push/client';
import scheduler from '@nocobase/app-plugin-scheduler/client';
import file from '@nocobase/app-plugin-file/client';
import config from '@nocobase/app-plugin-config/client';
import agents from '@nocobase/app-plugin-agents/client';
import demoMode from '@nocobase/app-plugin-demo-mode/client';
import importExport from '@nocobase/app-plugin-import-export/client';
import globalSearch from '@nocobase/app-plugin-global-search/client';
import tableViews from '@nocobase/app-plugin-table-views/client';
import approvals from '@nocobase/app-plugin-approvals/client';

const auditLabels = defineClientPlugin({
  packageName: '@nocobase/audit',
  locales: auditLocales,
});

// Array order is contribution order. A plugin is enabled by appearing in this
// list; removing its entry and its import disables it.
const clientPlugins: AppClientPlugins = defineClientPlugins([
  // client/pages/auth/login.tsx shows every authenticator in use, so nothing is declared here. Once the page renders
  // fixed entries instead, name them with `signInButtons` and `signInMethods` for System settings › Authentication.
  authentication(),
  // The Roles and permissions pages list this application's pages and business objects.
  authorization({
    pageCatalog: permissionPageCatalog,
    pageTitles: pagePermissionTitles,
  }),
  defaultAccess(),
  sharingRules(),
  restrictionRules(),
  databaseExplorer(),
  users(),
  // Application change (ITAM, 2026-12-21): the template's Department plugin is
  // left out. Its `departments` Collection has the name of ITAM's own, whose
  // members are employees, most of them without an account.
  apiKeys(),
  i18n(),
  auditLabels(),
  // Application change (2026-12-22, as NocoCRM): the header's bell is the
  // plugin's own; its inbox page is ITAM's /inbox route (client/routes.ts),
  // the plugin's page without the empty 待处理 tab, so the plugin's route is
  // left out. ITAM adds what its notices are about (client/service-provider.ts).
  notificationInApp({
    inboxRoute: false,
    // The unread count also shows on the installed app's icon; without a revision it applies at once.
    appBadge: (count) => void setAppBadge('/', count),
  }),
  notification(),
  // Browser push devices under Personal settings › Notifications; push stays off until VAPID keys are set.
  webPush(),
  file(),
  // System settings › Appearance.
  config(),
  scheduler(),
  // Application change (ITAM, 2026-12-22, the owner's choice): the template's
  // Mail plugin (mailboxes in the application) is not registered; ITAM had its
  // pages off and nothing used it. Sending email (password reset, email
  // notifications) is the framework's mailers, not this plugin.
  // System settings › Plugins, and in Community applications, Edition and support.
  foundation({ edition: appEdition }),
  // The plugin's own ✦ button, panel and conversation pages (2026-12-11;
  // until then copies of ITAM's own). ITAM adds its plan cards and tool lines
  // to the panel (layouts/agent-chat.tsx); `chatPath` keeps the conversation
  // pages' addresses as they were.
  agents({ chatPath: '/agent-chat' }),
  demoMode(),
  importExport(),
  globalSearch(),
  tableViews(),
  approvals(),
]);

export default clientPlugins;
