import {
  CHAT_PANEL_ID,
  modifierKeyLabel,
  useChatPanel,
} from '@nocobase/app-plugin-agents/client/chat';
import { useTranslation } from '@nocobase/i18n/client';
import { Sparkles } from 'lucide-react';
import type { ReactElement } from 'react';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

/**
 * The header's button for the Agents plugin's chat panel, in place of the
 * plugin's own (`headerActionOverrides` in client/header-actions.ts,
 * 2026-12-11): the sparkles ITAM's AI entry points use rather than the
 * plugin's robot, on a round ground like the account avatar beside it. It
 * opens and closes the same panel (⌘J / Ctrl+J still does too) and, like the
 * plugin's, shows nothing to someone who may not chat. Its labels are the
 * plugin's own. To be proposed to the plugin: an `icon` option, or this look.
 */
export function AgentHeaderButton(): ReactElement | null {
  const panel = useChatPanel();
  const { t } = useTranslation('@nocobase/app-plugin-agents');
  if (!panel.available) return null;
  const label = panel.open ? t('chat.closeLauncher') : t('chat.launcher');
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type='button'
            aria-label={label}
            aria-expanded={panel.open}
            aria-controls={CHAT_PANEL_ID}
            aria-keyshortcuts='Meta+J Control+J'
            data-testid='agent-header-button'
            onClick={() => panel.toggleChat()}
            className='grid size-10 cursor-pointer place-items-center rounded-full border border-border bg-muted text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 aria-expanded:bg-accent'
          />
        }
      >
        <Sparkles className='size-4' />
      </TooltipTrigger>
      <TooltipContent side='bottom'>
        {label}
        <span className='ml-1.5 opacity-70'>{`${modifierKeyLabel()} J`}</span>
      </TooltipContent>
    </Tooltip>
  );
}
