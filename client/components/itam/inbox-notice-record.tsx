import type { InboxPartProps } from '@nocobase/app-plugin-notification-in-app/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useNavigate } from 'react-router';

import { RecordPane } from '@/components/itam/record-drawer-body';
import { OpenFullPageContext } from '@/lib/itam/detail-chrome';
import { noticePath } from '@/lib/itam/inbox-notices';

/**
 * The inbox's detail pane while an ITAM notification is picked: the record's
 * own page, as the record drawer shows it, opened at what the notification
 * is about (`?focus=`). A link inside that leaves the record moves the page.
 * The pane's header above it, the in-app plugin's, says what happened and
 * holds the way back to the list on a narrow screen.
 */
export function NoticeRecord({ entry }: InboxPartProps<unknown>): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const path = noticePath(entry) ?? '';
  return (
    <div className='min-w-0'>
      {/* 打开 in place of the record's own actions (2026-10-21), as beside
          an AI suggestion: the record's page, at what the notice is about. */}
      <OpenFullPageContext.Provider value={(to) => void navigate(to)}>
        <RecordPane
          // A new pane for each notification, so its history scrolls to the
          // comment again even on the record already shown.
          key={entry.item.id}
          to={path}
          onLeave={(next) => void navigate(next)}
          fallback={
            <p className='p-6 text-sm text-muted-foreground'>
              {t('common.notFound')}
            </p>
          }
        />
      </OpenFullPageContext.Provider>
    </div>
  );
}
