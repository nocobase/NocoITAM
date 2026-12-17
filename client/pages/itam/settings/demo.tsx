import { DemoModeSettings } from '@nocobase/app-plugin-demo-mode/client/settings';
import { useTranslation } from '@nocobase/i18n/client';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';

import { PageContainer } from '#components/page-container';

/**
 * 设置 → 业务配置 → 演示数据, on a Demo Mode deployment only: the plugin's
 * read-only page for the dataset it generates, clears and resets. An ordinary
 * installation has no such page; it gets the story as sample data
 * (`server/providers/itam-sample-data.ts`, 2026-12-09).
 */
export default function DemoSettingsPage(): ReactElement {
  return <PluginDemoSettings />;
}

const DEMO_COMPONENTS = {
  // Settings already provides the page heading; no separate refresh toolbar.
  Header: () => null,
};

function PluginDemoSettings(): ReactElement {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  // The route's `authz` guards this page; the plugin's page shows its own
  // loading and denied states.
  return (
    <PageContainer>
      <DemoModeSettings
        components={DEMO_COMPONENTS}
        label={(kind, id) => {
          if (kind !== 'count') return undefined;
          const keys: Record<string, string> = {
            stockItems: 'references.stockItems',
            purchaseOrders: 'navigation.procurement',
            auditTasks: 'navigation.audits',
            accounts: 'references.accounts',
            importerGrants: 'navigation.roles',
            permissionSets: 'navigation.roles',
            permissionSetAssignments: 'navigation.roles',
            historyEvents: 'tabs.history',
            itamAgentRuns: 'navigation.agentWork',
            itamPlans: 'navigation.agentWork',
            deviceSyncRuns: 'settings.deviceSync.title',
            managedDevices: 'settings.deviceSync.title',
            agConversations: 'ai.conversations.list',
          };
          return t(keys[id] ?? `navigation.${id}`);
        }}
        onDataChange={() => {
          void queryClient.invalidateQueries({ queryKey: ['itam'] });
          void queryClient.invalidateQueries({
            queryKey: ['notificationInApp'],
          });
        }}
      />
    </PageContainer>
  );
}
