import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';

import {
  useAssistantSetup,
  type AgentOverview,
  type WorkName,
} from '@/lib/itam/agents';

/**
 * What the Agents page's cards and pages read (2026-12-11): each one's
 * address, who may switch and set things up, each work's name and its tag.
 */

/** The Agents page's address of each work, and of Asset Steward. */
export const SLUGS = {
  assistant: 'assistant',
  approvalReview: 'approvals',
  deviceSync: 'device-sync',
  onboardingAdvice: 'onboarding',
  formCapture: 'forms',
  guidance: 'guidance',
} as const;

export const workOfSlug = (slug: string): WorkName | undefined =>
  (Object.entries(SLUGS) as [string, string][]).find(
    ([key, value]) =>
      value === slug && key !== 'assistant' && key !== 'guidance',
  )?.[0] as WorkName | undefined;

/** Whether the reader may change ITAM's settings: switch and set up the AI. */
export function useCanSetUpAi(): boolean {
  return useCan({
    resource: { type: 'resource', id: 'itam.settings' },
    action: 'update',
  }).can;
}

/** A work's name and description, as its locale keys say. */
export function useWorkText(work: WorkName): {
  readonly name: string;
  readonly description: string;
} {
  const { t } = useTranslation();
  return {
    name: t(`agentWork.${work}.name`),
    description: t(`agentWork.${work}.description`),
  };
}

/**
 * A work's tag: on while it runs on its own on some trigger (some form, for
 * 表单整理), on by hand only while every trigger is off, else off. One with
 * no trigger to turn off (入职建议, which only ever runs by hand) is on.
 */
export function workState(agent: AgentOverview): 'on' | 'manualOnly' | 'off' {
  if (!agent.switches.enabled) return 'off';
  return !agent.triggers.length ||
    agent.triggers.some((trigger) => agent.switches.triggers[trigger])
    ? 'on'
    : agent.agent === 'formCapture'
      ? 'off'
      : 'manualOnly';
}

/** A model as a person reads it: its service's title and its label. */
export function useModelLabel(): (key: string | null | undefined) => string {
  const admin = useCanSetUpAi();
  const setup = useAssistantSetup(admin);
  return (key) => {
    if (!key) return '—';
    const found = setup.data?.catalog.find((model) => model.key === key);
    return found ? `${found.serviceTitle} · ${found.label}` : key;
  };
}
