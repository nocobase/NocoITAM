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

// Application change: the Agents plugin's Runtimes settings page lists
// only the runners, and ITAM connects none (Asset Steward and the work
// agents are ITAM's own). Its Agent page stays (2026-12-11): since Agents
// 2.0 it is where the Chat Agents the chat answers through are added,
// enabled and made the default.
const excludedRouteIds = ['@nocobase/app-plugin-agents:runtimes'];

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
});

export default appRuntime;
