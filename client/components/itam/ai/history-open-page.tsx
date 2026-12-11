import { Button } from '#components/ui/button';
import { useChatPanel } from '@nocobase/app-plugin-agents/client/chat';
import { useTranslation } from '@nocobase/i18n/client';
import { ExternalLinkIcon } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';

/** The conversations page: the Agents plugin's `chatPath` (client/plugins.ts). */
const CONVERSATIONS_PATH = '/agent-chat';

/**
 * Application change (ITAM, 2026-12-11): 全屏打开 in the panel's history.
 *
 * A conversation's header in the plugin's panel opens it full screen (↗),
 * but the history's header (`PanelHistoryHeader`, Agents 2.0.0-beta.29) has
 * only 新建 and 关闭, and it is not among the components the plugin lets an
 * application replace. ITAM puts the same button there, before 关闭, opening
 * the conversations page. Drop this when the plugin's history header has
 * one.
 */
export function HistoryOpenPage(): ReactElement | null {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { open, view, closeChat } = useChatPanel();
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!open || view !== 'history') return undefined;
    const span = document.createElement('span');
    span.className = 'contents';
    let header: Element | null = null;
    const place = () => {
      const next = document.querySelector(
        '[data-testid="chat-history-header"]',
      );
      if (!next || (next === header && span.isConnected)) return;
      header = next;
      // Before 关闭, its last button; after 新建 when there is no 关闭.
      const close = next.lastElementChild;
      if (close && close.tagName === 'BUTTON' && close.previousElementSibling)
        next.insertBefore(span, close);
      else next.append(span);
      setHost(span);
    };
    place();
    const observer = new MutationObserver(place);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      span.remove();
      setHost(null);
    };
  }, [open, view]);

  if (!host) return null;
  return createPortal(
    <Button
      variant='ghost'
      size='icon-sm'
      aria-label={t('ai.openConversations')}
      title={t('ai.openConversations')}
      onClick={() => {
        closeChat();
        void navigate(CONVERSATIONS_PATH);
      }}
    >
      <ExternalLinkIcon />
    </Button>,
    host,
  );
}
