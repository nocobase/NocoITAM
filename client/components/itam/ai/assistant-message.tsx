import { useTranslation } from '@nocobase/i18n/client';
import type { ComponentType, ReactElement } from 'react';

/** The one property changed here; the plugin exports no type for the rest. */
interface MessageItemProps {
  readonly agentName: (agentId: string | undefined) => string;
}

/**
 * A reply is headed with the assistant's name (2026-12-21) rather than the
 * Chat Agent's, which is a model's; the composer still names the model.
 */
export function AssistantMessage({
  Default,
  ...props
}: MessageItemProps & {
  readonly Default: ComponentType<MessageItemProps>;
}): ReactElement {
  const { t } = useTranslation();
  const name = t('ai.assistantName');
  return <Default {...props} agentName={() => name} />;
}
