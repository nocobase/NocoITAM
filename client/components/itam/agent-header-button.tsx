import { AgentHeaderButton as PluginAgentHeaderButton } from '@nocobase/app-plugin-agents/client';
import type { ReactElement } from 'react';

import { useAiStatus } from '@/lib/itam/ai';

/**
 * The Agents plugin's own header button, its look and behaviour untouched
 * (2026-12-21; from 2026-12-11 ITAM drew one of its own, sparkles on a round
 * ground). All this adds is that it hides while Asset Steward is switched off
 * on the Agents page, which the plugin knows nothing of.
 */
export function AgentHeaderButton(): ReactElement | null {
  const status = useAiStatus();
  if (status.data?.assistant === false) return null;
  return <PluginAgentHeaderButton />;
}
