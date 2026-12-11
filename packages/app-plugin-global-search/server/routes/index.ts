import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import type { AppRouteContribution } from '@nocobase/app-server/router';

import { globalSearchRoutes } from './global-search.js';

const routes: readonly AppRouteContribution<AppPluginApplication>[] = [
  globalSearchRoutes,
];

export default routes;
