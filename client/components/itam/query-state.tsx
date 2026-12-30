import {
  listStateShowsData,
  resolveListState,
  type ListPlaceholderDensity,
  type ListState,
} from '@nocobase/app-client';
import type { ReactElement, ReactNode } from 'react';

import { ListFeedback, ListFeedbackActions } from '#components/list-feedback';

/** What a view reads: the parts of a query its failure is told from. */
export interface ReadableQuery {
  readonly data?: unknown;
  readonly error: unknown;
  readonly isFetching?: boolean;
  readonly refetch?: () => unknown;
}

/**
 * Why there is nothing to show — denied, signed out, failed — with the step
 * that helps: a retry only where asking again can change the answer. No
 * results and a failed read are the template's own placeholders, which carry
 * their step (2026-12-30); the denied states keep a frame and their action.
 */
export function ListFailure({
  state,
  onClear,
  onRetry,
  busy,
  density = 'inline',
}: {
  readonly state: ListState;
  readonly onClear?: () => void;
  readonly onRetry?: () => void;
  readonly busy?: boolean;
  readonly density?: ListPlaceholderDensity;
}): ReactElement {
  if (state === 'no-results' || state === 'failed')
    return (
      <ListFeedback
        state={state}
        placeholder={{ density }}
        onClear={onClear}
        onRetry={onRetry}
        busy={busy}
      />
    );
  return (
    <div className='flex flex-col items-center rounded-lg border border-dashed border-border pb-4'>
      <ListFeedback state={state} />
      <ListFeedbackActions state={state} />
    </div>
  );
}

/**
 * A view drawn from one query, outside `DataTable` (which says the same
 * itself): a read that failed is never drawn as "nothing here" (2026-12-24).
 * With nothing read it stands in for the view; a refresh that failed keeps
 * the view under a line saying it is the previous one. Loading and empty
 * stay the view's own.
 */
export function QueryState({
  query,
  children,
}: {
  readonly query: ReadableQuery;
  readonly children?: ReactNode;
}): ReactElement {
  const state = query.error
    ? resolveListState({ data: query.data, error: query.error }, 1)
    : 'ready';
  const retry = () => void query.refetch?.();
  if (!listStateShowsData(state))
    return (
      <ListFailure state={state} onRetry={retry} busy={query.isFetching} />
    );
  return (
    <>
      <ListFeedback state={state}>{children}</ListFeedback>
      <ListFeedbackActions
        state={state}
        onRetry={retry}
        busy={query.isFetching}
      />
    </>
  );
}
