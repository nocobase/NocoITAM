import { useTranslation } from '@nocobase/i18n/client';
import { Bell, MessageSquareText } from 'lucide-react';

import { noticeData, noticeRecord } from '@/lib/itam/inbox-notices';
import {
  defineInboxRenderer,
  type InboxNotice,
  type InboxSource,
} from '@nocobase/app-plugin-notification-in-app/client';

/**
 * The inbox's knowledge of the notifications ITAM sends (2026-10-16, after
 * NocoCRM's `inbox-notices.ts`): the source asks the server which record
 * each in-app item is about (`/api/itam/notices`), and the renderer names
 * the record's kind on the card. Picked, the detail pane is the plugin's
 * own: its header alone, the link to the record in it (2026-12-22, as
 * NocoCRM; it showed the record's page below until then). An item ITAM did
 * not send keeps the inbox's plain rendering.
 */

export const itamInboxSource: InboxSource = {
  id: 'itam',
  notices: async (notificationIds, { api, signal }) => {
    if (!notificationIds.length) return [];
    const response = await api.request<{ data?: unknown }>({
      path: `itam/notices?ids=${encodeURIComponent(notificationIds.join(','))}`,
      signal,
    });
    return Array.isArray(response?.data)
      ? (response.data as InboxNotice[])
      : [];
  },
};

export const itamNoticeRenderer = defineInboxRenderer<unknown>({
  source: 'itam',
  icon: (entry) => (noticeData(entry).focus ? MessageSquareText : Bell),
  useWording() {
    const { t } = useTranslation();
    return {
      // The record's kind, as the pages name it.
      label: (entry) => {
        const path = noticeData(entry).path;
        const target = path ? noticeRecord(path) : undefined;
        return target
          ? t(`${target.i18n}.object`)
          : // Not a key of the plugin's, whose translations answer first here.
            t('inbox.noticeLabel', { defaultValue: 'Notifications' });
      },
      text: ({ item }) => ({
        title: item.title ?? '',
        sentence: item.body && item.body !== item.title ? item.body : null,
      }),
    };
  },
});
