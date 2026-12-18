import { ApiClientError } from '@nocobase/app-client';
import { useQueryClient } from '@tanstack/react-query';

/**
 * Whether a failed query is asked again (2026-10-23): once, unless the
 * server answered that the request itself is wrong — a record that does not
 * exist, a page the reader may not see — which asking again cannot change.
 * The routes' own cache retried everything three times, so a missing
 * record showed its loading placeholder for seconds before saying so.
 */
export function retryQuery(failureCount: number, error: unknown): boolean {
  if (
    error instanceof ApiClientError &&
    error.status >= 400 &&
    error.status < 500
  )
    return false;
  return failureCount < 1;
}

/**
 * Puts the retry rule on the query cache the pages read. The framework
 * mounts that cache itself, innermost around the routes (`AppClientProviders`
 * in `@nocobase/app-client`), with its own defaults, so `QueryProvider`'s
 * cache never reached them. Called from the layout, which renders inside
 * it, during render so the pages' first queries already follow it.
 */
export function useItamQueryDefaults(): void {
  const client = useQueryClient();
  const defaults = client.getDefaultOptions();
  if (defaults.queries?.retry !== retryQuery)
    client.setDefaultOptions({
      ...defaults,
      queries: { ...defaults.queries, retry: retryQuery },
    });
  // Application change (ITAM, 2026-12-18): ITAM's own reads stay fresh for
  // ITAM_STALE_TIME, as `QueryProvider` meant them to. With the framework
  // cache's default of none, every component that mounted later on a page —
  // a tab, a dialog kept mounted, a reference's name — fetched again what
  // the page had just read: a device's page asked for the device twice.
  // A write still refreshes at once: it invalidates what it changed.
  if (client.getQueryDefaults(['itam']).staleTime !== ITAM_STALE_TIME)
    client.setQueryDefaults(['itam'], { staleTime: ITAM_STALE_TIME });
}

/** How long an ITAM read is used again rather than asked again. */
export const ITAM_STALE_TIME = 15_000;
