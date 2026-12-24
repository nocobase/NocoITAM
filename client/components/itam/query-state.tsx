import {
  listStateShowsData,
  resolveListState,
  type ListState,
} from '@nocobase/app-client';
import type { ReactElement, ReactNode } from 'react';

import { ListFeedback, ListFeedbackActions } from '#components/list-feedback';

import { isDemoReadOnlyError } from '@/lib/itam/demo-errors';
import { apiErrorBody } from '@/lib/itam/api';
import { errorMessage } from '@/lib/itam/format';

/** What a view reads: the parts of a query its failure is told from. */
export interface ReadableQuery {
  readonly data?: unknown;
  readonly error: unknown;
  readonly isFetching?: boolean;
  readonly refetch?: () => unknown;
}

/**
 * Why there is nothing to show — denied, signed out, failed — with the step
 * that helps: a retry only where asking again can change the answer.
 */
export function ListFailure({
  state,
  onClear,
  onRetry,
  busy,
}: {
  readonly state: ListState;
  readonly onClear?: () => void;
  readonly onRetry?: () => void;
  readonly busy?: boolean;
}): ReactElement {
  return (
    <div className='flex flex-col items-center rounded-lg border border-dashed border-border pb-4'>
      <ListFeedback state={state} />
      <ListFeedbackActions
        state={state}
        onClear={onClear}
        onRetry={onRetry}
        busy={busy}
      />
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

/** Why an action failed, in the server's words; none for a demo refusal, which Demo Mode says itself. */
export function failureText(error: unknown): string | undefined {
  if (!error || isDemoReadOnlyError(error)) return undefined;
  return apiErrorBody(error)?.message ?? errorMessage(error);
}
