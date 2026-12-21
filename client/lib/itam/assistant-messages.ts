import agents from '@nocobase/app-plugin-agents/client';
import { useEffect } from 'react';

import { AssistantMessage } from '@/components/itam/ai/assistant-message';

/** Heads the plugin's replies with the assistant's name. */
export function useAssistantMessages(): void {
  useEffect(
    () => agents.components.replace('MessageItem', AssistantMessage),
    [],
  );
}
