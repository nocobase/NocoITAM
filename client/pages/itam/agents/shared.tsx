import { useTranslation } from '@nocobase/i18n/client';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';

import { StatusBadge } from '@/components/status-badge';
import { Switch } from '@/components/ui/switch';
import { useAiStatus } from '@/lib/itam/ai';
import {
  useAssistantSetup,
  useSaveAgentSwitch,
  useSaveAssistant,
  type AgentOverview,
} from '@/lib/itam/agents';

import { useCanSetUpAi } from './lib.js';

/**
 * What the Agents page's cards and pages share (2026-12-11, after
 * NocoCRM's): each one's tag (on, by hand only, off) and the switch beside
 * it.
 */

export function StateTag({
  state,
}: {
  readonly state: 'on' | 'manualOnly' | 'off';
}): ReactElement {
  const { t } = useTranslation();
  return (
    <StatusBadge
      className='shrink-0'
      tone={state === 'on' ? 'success' : 'neutral'}
    >
      {t(`agentsPage.${state}`)}
    </StatusBadge>
  );
}

/** A work's switch, for whoever may set up the AI; its error below. */
export function WorkSwitch({
  agent,
  onError,
}: {
  readonly agent: AgentOverview;
  readonly onError: (error: Error | null) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const admin = useCanSetUpAi();
  const save = useSaveAgentSwitch(agent.agent);
  const client = useQueryClient();
  if (!admin) return null;
  return (
    <Switch
      aria-label={t('agentsPage.allowWork', {
        name: t(`agentWork.${agent.agent}.name`),
      })}
      checked={agent.switches.enabled}
      disabled={save.isPending}
      onCheckedChange={(enabled) => {
        onError(null);
        save.mutate(
          { enabled },
          {
            onError,
            // 表单整理's forms show or hide their AI as the status says.
            onSuccess: () =>
              void client.invalidateQueries({
                queryKey: ['itam', 'itam/ai', 'status'],
              }),
          },
        );
      }}
    />
  );
}

/**
 * Asset Steward's switch, for whoever may set up the AI, and its tag: on or
 * off as its switch says (the page's banner says when no model answers).
 */
export function AssistantControls({
  onError,
}: {
  readonly onError: (error: Error | null) => void;
}): ReactElement {
  const { t } = useTranslation();
  const admin = useCanSetUpAi();
  const status = useAiStatus();
  const setup = useAssistantSetup(admin);
  const save = useSaveAssistant();
  const [pending, setPending] = useState<boolean | null>(null);
  const on = pending ?? setup.data?.enabled ?? status.data?.assistant ?? true;
  return (
    <>
      {admin ? (
        <Switch
          aria-label={t('agentsPage.allowAssistant')}
          checked={on}
          disabled={save.isPending || !setup.data}
          onCheckedChange={(enabled) => {
            onError(null);
            setPending(enabled);
            save.mutate(
              { enabled },
              {
                onError: (error) => {
                  setPending(null);
                  onError(error);
                },
                onSuccess: () => setPending(null),
              },
            );
          }}
        />
      ) : null}
      <StateTag state={on ? 'on' : 'off'} />
    </>
  );
}
