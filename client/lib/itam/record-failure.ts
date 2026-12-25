import { ApiClientError } from '@nocobase/app-client';

/**
 * Why a record's page cannot show it (2026-12-25): it is not there, the
 * reader may not see it, or the read failed, which asking again can change.
 * `undefined` while the record on screen may stay, a failed refresh included.
 */
export type RecordFailure = 'notFound' | 'forbidden' | 'failed';

export function recordFailure(query: {
  readonly data?: unknown;
  readonly error: unknown;
}): RecordFailure | undefined {
  const status =
    query.error instanceof ApiClientError ? query.error.status : undefined;
  // An answer about the record itself holds for what was read before too.
  if (status === 404) return 'notFound';
  if (status === 403) return 'forbidden';
  if (query.data) return undefined;
  return query.error ? 'failed' : 'notFound';
}
