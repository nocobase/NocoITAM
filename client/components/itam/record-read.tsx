import { ApiClientError } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { ListFeedbackActions } from '#components/list-feedback';
import { Alert } from '#components/ui/alert';
import { Button } from '#components/ui/button';

import { EmptyState } from './empty-state.js';
import type { ReadableQuery } from './query-state.js';

/**
 * Why a record's page cannot show it (2026-12-25): it is not there, the
 * reader may not see it, or the read failed, which asking again can change.
 * `undefined` while the record on screen may stay, a failed refresh included.
 */
export type RecordFailure = 'notFound' | 'forbidden' | 'failed';

export function recordFailure(query: ReadableQuery): RecordFailure | undefined {
  const status =
    query.error instanceof ApiClientError ? query.error.status : undefined;
  // An answer about the record itself holds for what was read before too.
  if (status === 404) return 'notFound';
  if (status === 403) return 'forbidden';
  if (query.data) return undefined;
  return query.error ? 'failed' : 'notFound';
}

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
