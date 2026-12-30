import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { ListFeedbackActions } from '#components/list-feedback';
import { Alert } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import type { RecordFailure } from '@/lib/itam/record-failure';

import { EmptyState } from './empty-state.js';
import type { ReadableQuery } from './query-state.js';

const TITLE = {
  notFound: 'common.notFound',
  forbidden: 'listFeedback.forbidden',
  failed: 'common.loadFailed',
} as const;

/** Stands in for a record's page: why it is not here, and the way on. */
export function RecordUnavailable({
  failure,
  query,
  onBack,
}: {
  readonly failure: RecordFailure;
  readonly query: ReadableQuery;
  readonly onBack: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <section
      role={failure === 'notFound' ? undefined : 'alert'}
      className='mx-auto w-full max-w-7xl p-6'
    >
      <EmptyState
        icon={null}
        density='page'
        title={t(TITLE[failure])}
        action={
          <div className='flex flex-wrap justify-center gap-2'>
            {failure === 'failed' ? (
              <ListFeedbackActions
                state='failed'
                onRetry={() => void query.refetch?.()}
                busy={query.isFetching}
              />
            ) : null}
            <Button variant='outline' onClick={onBack}>
              {t('common.backToList')}
            </Button>
          </div>
        }
      />
    </section>
  );
}

/** Above a record that could not be read again: it may be out of date. */
export function StaleRecordNotice({
  query,
}: {
  readonly query: ReadableQuery;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!query.error || !query.data) return null;
  return (
    <Alert className='flex flex-wrap items-center justify-between gap-2'>
      <span className='min-w-0'>{t('listFeedback.refreshFailed')}</span>
      <ListFeedbackActions
        state='refresh-failed'
        onRetry={() => void query.refetch?.()}
        busy={query.isFetching}
      />
    </Alert>
  );
}
