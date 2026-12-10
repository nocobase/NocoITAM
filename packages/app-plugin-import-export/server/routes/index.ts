import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import type { AppRouteContribution } from '@nocobase/app-server/router';

import { importExportRoutes } from './import-export.js';

const routes: readonly AppRouteContribution<AppPluginApplication>[] = [
  importExportRoutes,
];

export default routes;
