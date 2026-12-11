import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';
import type { Context } from 'hono';

import type { GlobalSearchRecordGroupResult } from '../shared/global-search.js';

export type * from '../shared/global-search.js';

/**
 * The name of the tool the plugin gives the Agents plugin's native
 * conversations: a keyword search over the registered groups, for the
 * person chatting. An application that sets its own tool list lists it
 * there to keep it.
 */
export const GLOBAL_SEARCH_TOOL = 'search_records';

/**
 * Who a search runs for. The search box sends the request too; an agent's
 * tool has only the person it acts for, so a group decides what they may
 * read from `userId` when there is no request.
 */
export interface GlobalSearchReader {
  readonly userId: string;
  /** The search box's request, authenticated and with any authorization context set. */
  readonly request?: Context;
}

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
  /** What the group holds, in English, for an agent's tool to choose by; the key when left out. */
  readonly description?: string;
  /**
   * The matches for `term` `reader` may read, at most `limit` of them, or
   * `null` when they may not read this group at all — a group they cannot
   * read is left out rather than refusing the whole search. Each row holds
   * only the fields they may read, references already named.
   */
  search(
    reader: GlobalSearchReader,
    term: string,
    limit: number,
  ): Promise<GlobalSearchMatches | null>;
}

export interface GlobalSearchOptions {
  /** Only these groups; every registered group when left out. */
  readonly groups?: readonly string[];
  /** The most rows each group answers. */
  readonly limit: number;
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
  /**
   * Asks the groups at once for `reader`: those that found something, in
   * their order. The search box and the agent tool both search through it.
   */
  search(
    reader: GlobalSearchReader,
    term: string,
    options: GlobalSearchOptions,
  ): Promise<GlobalSearchRecordGroupResult[]>;
  /**
   * Whether a native conversation gets `GLOBAL_SEARCH_TOOL` without the
   * application listing it (on by default, while the Agents plugin is
   * registered). Turn it off when the application sets its own tool list —
   * a scope's list replaces the one before it — or has a search tool of its
   * own; decided as each conversation is configured, so it may be set from
   * any provider's `boot()`.
   */
  offerAgentTool(offer: boolean): void;
  agentToolOffered(): boolean;
}

export const globalSearchToken: ServiceToken<GlobalSearchRegistry> =
  createServiceToken<GlobalSearchRegistry>(
    '@nocobase/app-plugin-global-search/registry',
  );
