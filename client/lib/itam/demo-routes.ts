import { demoModeRoutes } from '@nocobase/app-plugin-demo-mode/client';
import { Database } from 'lucide-react';

/**
 * 演示数据's card in 业务配置 on the settings home (template 1.0.0-beta.92,
 * 2026-11-10); the same name, address and grant it had as a settings tab.
 */
const card = {
  parent: 'settingsBusiness',
  path: '/demo',
  auth: 'required',
  navigation: {
    title: 'settings.demo.title',
    description: 'settings.demo.cardDescription',
    icon: Database,
  },
  breadcrumb: { title: 'settings.demo.title' },
  componentLoader: () => import('../../pages/itam/settings/demo.js'),
} as const;

/**
 * The card and its route exist on a Demo Mode deployment only (the
 * deployment's published flag); an ordinary installation gets the story as
 * sample data and has no demo data page (2026-12-09, as NocoCRM).
 */
export const demoSettingsRoutes = demoModeRoutes([
  {
    ...card,
    name: 'itam-settings-demo',
    authz: {
      resource: { type: 'settings', id: 'demoMode.data' },
      action: 'read',
    },
  },
]);
