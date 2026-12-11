import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import locales from './locales/index.js';

const globalSearch: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-global-search',
  locales,
});

export default globalSearch;
