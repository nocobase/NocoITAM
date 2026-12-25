import {
  ApiClientError,
  apiClientToken,
  useService,
  type ApiClient,
} from '@nocobase/app-client';
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { localizeErrorBody } from './server-errors.js';

/**
 * Typed access to `/api/itam/*`. Every list is server-paged and every hook
 * keys its cache by collection so a mutation can invalidate exactly what it
 * changed.
 */
export type ItamRecord = Readonly<Record<string, unknown>> & {
  readonly id: string;
};

export interface ListQuery {
  readonly page?: number;
  /**
   * Rows a page. `all` reads every page (`readList`): for a tree, which is
   * wrong with a node missing, never for a list a reader pages through.
   */
  readonly pageSize?: number | 'all';
  readonly sort?: string;
  readonly order?: 'asc' | 'desc';
  readonly q?: string;
  readonly filter?: Readonly<
    Record<string, string | readonly string[] | undefined>
  >;
  readonly ids?: readonly string[];
  /** The reader's default conditions, as `useListTable` writes them. */
  readonly conditions?: string;
  /** Several sorts, `status,updatedAt desc`, in place of `sort` / `order`. */
  readonly orderBy?: string;
}

export interface ListResponse<T = ItamRecord> {
  readonly data: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface ApiErrorBody {
  readonly localizedMessage?: {
    readonly locale: string;
    readonly message: string;
  };
  readonly code?: string;
  readonly message?: string;
  readonly field?: string;
  /** A `BUSINESS_RULE` refusal's rule, such as `CONFLICT`. */
  readonly rule?: string;
  readonly issues?: readonly { path: string; message: string }[];
  readonly impact?: DeleteImpact;
}

export interface DeleteImpact {
  readonly level: 'blocked' | 'warn' | 'plain';
  readonly references: readonly {
    collection: string;
    field: string;
    count: number;
  }[];
  /** What goes with the record when root deletes it (2026-10-30). */
  readonly parts?: readonly {
    collection: string;
    field: string;
    count: number;
  }[];
}

export type ApiQuery = Readonly<
  Record<
    string,
    string | number | boolean | null | readonly string[] | undefined
  >
>;

export function listQueryParams(query: ListQuery): ApiQuery {
  const params: Record<
    string,
    string | number | readonly string[] | undefined
  > = {
    page: query.page,
    pageSize: query.pageSize === 'all' ? MAX_PAGE_SIZE : query.pageSize,
    sort: query.sort,
    order: query.order,
    q: query.q || undefined,
    conditions: query.conditions,
    orderBy: query.orderBy,
    ids: query.ids && query.ids.length > 0 ? query.ids.join(',') : undefined,
  };
  for (const [field, value] of Object.entries(query.filter ?? {})) {
    if (
      value === undefined ||
      value === '' ||
      (Array.isArray(value) && value.length === 0)
    )
      continue;
    params[`filter[${field}]`] = value as string | readonly string[];
  }
  return params;
}

/** The most rows the server answers with at once (`list-limits.ts`). */
const MAX_PAGE_SIZE = 200;

/**
 * Reads a list as `query` asks: one page, or with `pageSize: 'all'` every
 * page put together (2026-12-25; a tree past its first 200 nodes used to
 * lose the rest, with their children and counts).
 */
export async function readList<T extends ItamRecord = ItamRecord>(
  api: ApiClient,
  path: string,
  query: ListQuery,
): Promise<ListResponse<T>> {
  const read = (page?: number) =>
    api.request<ListResponse<T>>({
      path,
      query: listQueryParams(page ? { ...query, page } : query),
    });
  if (query.pageSize !== 'all') return read();
  const first = await read(1);
  const rest = await Promise.all(
    Array.from(
      { length: Math.max(Math.ceil(first.total / MAX_PAGE_SIZE) - 1, 0) },
      (_, index) => read(index + 2),
    ),
  );
  // A node added or moved while the pages were read may be on two of them.
  const rows = new Map(
    [first, ...rest].flatMap((page) => page.data).map((row) => [row.id, row]),
  );
  const data = [...rows.values()];
  return { data, total: data.length, page: 1, pageSize: data.length };
}

export const masterDataPath = (collection: string): string =>
  `itam/master/${collection}`;

export function useApi(): ApiClient {
  return useService(apiClientToken);
}

export function useItamList<T extends ItamRecord = ItamRecord>(
  path: string,
  query: ListQuery = {},
  options: { enabled?: boolean } = {},
): UseQueryResult<ListResponse<T>> {
  const api = useApi();
  return useQuery({
    queryKey: ['itam', path, 'list', query],
    queryFn: () => readList<T>(api, path, query),
    enabled: options.enabled ?? true,
    placeholderData: (previous) => previous,
  });
}

export function useItamRecord<T extends ItamRecord = ItamRecord>(
  path: string,
  id: string | undefined,
): UseQueryResult<T> {
  const api = useApi();
  return useQuery({
    queryKey: ['itam', path, 'record', id],
    queryFn: async () =>
      (await api.request<{ data: T }>({ path: `${path}/${id}` })).data,
    enabled: Boolean(id),
  });
}

export interface ItamMutations<T extends ItamRecord = ItamRecord> {
  readonly create: UseMutationResult<
    T,
    ApiClientError,
    Record<string, unknown>
  >;
  readonly update: UseMutationResult<
    T,
    ApiClientError,
    { id: string; input: Record<string, unknown> }
  >;
  readonly remove: UseMutationResult<void, ApiClientError, string>;
}

export function useItamMutations<T extends ItamRecord = ItamRecord>(
  path: string,
): ItamMutations<T> {
  const api = useApi();
  const queryClient = useQueryClient();
  // Everything ITAM, not just this collection: a record is read in more
  // places than its own list — the workbench's to-do cards, the reminder
  // counts, the reports behind them, a reference name on another page — and
  // a record edited in the drawer leaves the page behind it on screen, where
  // a stale number is plainly wrong. The operation dialogs already do this;
  // only the plain field edits did not, so editing in the drawer left the
  // workbench showing what it showed before. Only active queries refetch.
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['itam'] });
  // `$origin: 'ai'` in the input: filled or changed by AI 整理 / 完善, which
  // the record's history shows (2026-10-20). It goes as `?origin=ai`.
  const withOrigin = (input: Record<string, unknown>) => {
    const { $origin, ...json } = input;
    return {
      json,
      ...($origin === 'ai' ? { query: { origin: 'ai' } } : {}),
    };
  };
  return {
    create: useMutation({
      mutationFn: async (input: Record<string, unknown>) =>
        (
          await api.request<{ data: T }>({
            path,
            method: 'POST',
            ...withOrigin(input),
          })
        ).data,
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: async ({
        id,
        input,
      }: {
        id: string;
        input: Record<string, unknown>;
      }) =>
        (
          await api.request<{ data: T }>({
            path: `${path}/${id}`,
            method: 'PATCH',
            ...withOrigin(input),
          })
        ).data,
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: async (id: string) => {
        await api.request({ path: `${path}/${id}`, method: 'DELETE' });
      },
      // Drop the deleted record's own queries instead of refetching them
      // (a refetch would 404 and retry, holding the caller for seconds),
      // and let the list refresh in the background.
      onSuccess: (_result, id) => {
        queryClient.removeQueries({
          queryKey: ['itam', path],
          predicate: (query) => query.queryKey.includes(id),
        });
        void queryClient.invalidateQueries({
          queryKey: ['itam'],
          predicate: (query) => !query.queryKey.includes(id),
        });
      },
    }),
  };
}

export function useDeleteImpact(
  path: string,
  id: string | undefined,
): UseQueryResult<DeleteImpact> {
  const api = useApi();
  return useQuery({
    queryKey: ['itam', path, 'delete-impact', id],
    queryFn: async () =>
      (
        await api.request<{ data: DeleteImpact }>({
          path: `${path}/${id}/delete-impact`,
        })
      ).data,
    enabled: Boolean(id),
    staleTime: 0,
  });
}

export interface ItamSettings {
  readonly general: {
    currency: string;
    timeZone: string;
    dateFormat: string;
    /** The language the models write in; `auto` follows the deployment. */
    aiLanguage?: 'auto' | 'zh-CN' | 'en-US';
  };
  readonly thresholds: {
    warrantyDays: number;
    maintenanceExpiryDays: number;
    subscriptionExpiryDays: number;
    idleDays: number;
    auditDays: number;
    idleSeatRatio: number;
    defaultStockMinimum: number;
    onboardingPrepDays: number;
    purchaseLeadDays: number;
    /** The two cross-record patterns' windows and counts. */
  };
  readonly numbering: Record<
    string,
    { prefix: string; width: number; start: number }
  >;
  /** Device sync's thresholds (2026-10-15). */
  readonly deviceSync: {
    staleDays: number;
    recentDays: number;
    managedCategoryIds: string[];
    ignorePersonal: boolean;
  };
  readonly ai: {
    businessNotes: string;
    /** Asset Steward choosing joiners' equipment in the background. */
    onboardingAdvice: boolean;
    /** The ask box at the bottom of pages, for everyone. */
    assistantDock: boolean;
  };
}

export function useItamSettings(): UseQueryResult<
  ItamSettings & { fallbackFields?: string[] }
> {
  const api = useApi();
  return useQuery({
    queryKey: ['itam', 'settings'],
    queryFn: async () => {
      const { data, meta } = await api.request<{
        data: ItamSettings;
        meta?: { fallbackFields: string[] };
      }>({ path: 'itam/settings' });
      return { ...data, fallbackFields: meta?.fallbackFields };
    },
    staleTime: 5 * 60_000,
  });
}

/** The shipped business guidance, for whoever may change the settings. */
export function useDefaultGuidance(enabled: boolean): UseQueryResult<string> {
  const api = useApi();
  return useQuery({
    // Under the settings' key: a new AI language changes it too.
    queryKey: ['itam', 'settings', 'defaultGuidance'],
    queryFn: async () =>
      (
        await api.request<{ data: { guidance: string } }>({
          path: 'itam/settings/defaultGuidance',
        })
      ).data.guidance,
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** Reads the structured error body an ITAM route returned, if any. */
export function apiErrorBody(error: unknown): ApiErrorBody | undefined {
  if (!(error instanceof ApiClientError)) return undefined;
  const envelope = error.payload;
  const payload =
    envelope && typeof envelope === 'object' && 'error' in envelope
      ? envelope.error
      : envelope;
  return payload && typeof payload === 'object'
    ? localizeErrorBody(payload)
    : undefined;
}

/**
 * Row counts of several related lists at once (the numbers on detail tabs):
 * one request per list asking for a single row, reading its `total`.
 */
/**
 * Counts from endpoints that return rows rather than a paged list (a
 * record's purchase orders); `distinct` counts the different values of
 * that field instead of the rows. The query key is the caller's, so a tab
 * reading the same rows shares the request.
 */
export function useRowCounts(
  requests: readonly {
    readonly path: string;
    readonly queryKey: readonly unknown[];
    readonly distinct?: string;
  }[],
): readonly (number | undefined)[] {
  const api = useApi();
  return useQueries({
    queries: requests.map((request) => ({
      queryKey: request.queryKey,
      queryFn: async () =>
        (await api.request<{ data: ItamRecord[] }>({ path: request.path }))
          .data,
    })),
    combine: (results) =>
      results.map((result, index) => {
        const rows = result.data;
        if (!rows) return undefined;
        const key = requests[index]?.distinct;
        return key
          ? new Set(rows.map((row) => JSON.stringify(row[key] ?? null))).size
          : rows.length;
      }),
  });
}

export function useRelatedCounts(
  requests: readonly { readonly path: string; readonly query: ListQuery }[],
): readonly (number | undefined)[] {
  const api = useApi();
  return useQueries({
    queries: requests.map((request) => ({
      queryKey: [
        'itam',
        request.path,
        'list',
        { ...request.query, pageSize: 1 },
      ],
      queryFn: () =>
        api.request<ListResponse>({
          path: request.path,
          query: listQueryParams({ ...request.query, pageSize: 1 }),
        }),
    })),
    combine: (results) => results.map((result) => result.data?.total),
  });
}
