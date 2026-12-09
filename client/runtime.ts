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

// Application change: the Agents plugin's Agent and Runtimes settings pages
// list only what runners report, and ITAM connects no runner (Asset Steward
// and the work agents are ITAM's own).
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
});

export default appRuntime;
