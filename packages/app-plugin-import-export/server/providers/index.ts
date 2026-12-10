import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { ImportExportProvider } from './import-export.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  ImportExportProvider,
];

export default serviceProviders;
