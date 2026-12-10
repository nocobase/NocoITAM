import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import locales from './locales/index.js';

const importExport: AppClientPluginFactory = defineClientPlugin({
  packageName: '@nocobase/app-plugin-import-export',
  locales,
});

export default importExport;
