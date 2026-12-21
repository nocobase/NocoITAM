import defaultConfigs from './config/index.js';
import { createAppClientConfig } from '@nocobase/app-client';
import { defineAppRuntime } from '@nocobase/app-client/runtime';

import { headerActionOverrides, headerActions } from './header-actions.js';
import locales from './locales/index.js';
import ejectedOverrides from './overrides/index.js';
import plugins from './plugins.js';
import reactProviders from './react-providers.js';
import routeComponentOverrides from './route-overrides.js';
import { createApplicationRoutes } from './routes.js';
import serviceProviders from './service-provider.js';
import { userMenuItemOverrides, userMenuItems } from './user-menu.js';

// Application change: the Agents plugin's Runtimes settings page lists
// only the runners, and ITAM connects none (Asset Steward and the work
// agents are ITAM's own). Its Agent page is left out too (2026-12-11, shown
// for part of that day): Asset Steward's page (/agents/assistant) picks its
// models, which are the plugin's Chat Agents (2026-12-21), as NocoCRM's does.
const excludedRouteIds = [
  '@nocobase/app-plugin-agents:agents',
  '@nocobase/app-plugin-agents:runtimes',
];

const appRuntime = defineAppRuntime({
  packageName: 'itam',
  createAppConfig: createAppClientConfig,
  defaultConfigs,
  serviceProviders,
  locales,
  reactProviders,
  routes: () => createApplicationRoutes(),
  plugins,
  headerActions,
  headerActionOverrides,
  excludedRouteIds,
  // Plugin pages this application took over: those `nocobase plugin eject`
  // copied (the module is generated) and ITAM's hand-written ones
  // (route-overrides.ts).
  routeComponentOverrides: [...ejectedOverrides, ...routeComponentOverrides],
  userMenuItems,
  userMenuItemOverrides,
});

export default appRuntime;
