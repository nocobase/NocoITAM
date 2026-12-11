import { useTranslation } from '@nocobase/i18n/client';
import { useEffect } from 'react';

/**
 * Application change (ITAM, 2026-12-11): an unread reply shows once.
 *
 * In the conversations page's list (Agents 2.0.0-beta.29) a conversation
 * with a reply not yet read shows it twice: a dot in the theme colour before
 * its title, and an amber 新回复 chip under it. ITAM keeps the dot and drops
 * the chip when it says only that; the chips that ask for something (运行失败,
 * 等你确认) stay. The row offers no option for its chip and does not mark
 * what it says, so the chip is found by the plugin's own text for it and
 * marked `data-itam-reply`, which `client/styles.css` hides. Drop this when
 * the plugin shows an unread reply once.
 */
export function useHideReplyChips(): void {
  const { t } = useTranslation('@nocobase/app-plugin-agents');
  const reply = t('chat.list.reply');
  useEffect(() => {
    const mark = () => {
      for (const dot of document.querySelectorAll(
        '[data-conversation] span.bg-amber-400',
      )) {
        const chip = dot.parentElement;
        if (!chip) continue;
        const only = chip.textContent?.trim() === reply;
        if (only !== chip.hasAttribute('data-itam-reply'))
          chip.toggleAttribute('data-itam-reply', only);
      }
    };
    mark();
    const observer = new MutationObserver(mark);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [reply]);
}
