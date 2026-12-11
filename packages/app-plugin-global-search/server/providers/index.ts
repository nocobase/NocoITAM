import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { GlobalSearchProvider } from './global-search.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  GlobalSearchProvider,
];

export default serviceProviders;
