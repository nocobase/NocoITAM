import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';
import type { Context } from 'hono';

export type * from '../shared/global-search.js';

/** What one group found for a term: the first `limit` matches and how many there are. */
export interface GlobalSearchMatches {
  readonly total: number;
  /** Each row carries an `id`; the client shows the rest. */
  readonly rows: readonly Readonly<Record<string, unknown>>[];
}

/**
 * One group of the search: the records of one list, such as devices or
 * people. The plugin asks every group in the order they were registered and
 * leaves out a group that found nothing.
 */
export interface GlobalSearchGroup {
  /** A camelCase name the client keys the group's rendering by. */
  readonly key: string;
  /**
   * The matches for `term` the caller may read, at most `limit` of them, or
   * `null` when the caller may not read this group at all — a group the
   * caller cannot read is left out rather than refusing the whole search.
   * Runs after the session and the authorization context are set on
   * `request`.
   */
  search(
    request: Context,
    term: string,
    limit: number,
  ): Promise<GlobalSearchMatches | null>;
}

export interface GlobalSearchRegistry {
  /**
   * Adds a group and returns the function that removes it, which the
   * application calls from its provider's `shutdown()`. A key registered
   * twice is an error until the first registration is released.
   */
  register(group: GlobalSearchGroup): () => void;
  /** The groups in the order they were registered. */
  groups(): readonly GlobalSearchGroup[];
}

export const globalSearchToken: ServiceToken<GlobalSearchRegistry> =
  createServiceToken<GlobalSearchRegistry>(
    '@nocobase/app-plugin-global-search/registry',
  );
