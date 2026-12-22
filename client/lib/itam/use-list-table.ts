import {
  useApiTableViewStore,
  useTableViewsWith,
  type TableViewStore,
  type UseTableViewsResult,
} from '@nocobase/app-plugin-table-views/client';
import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';

import { useIsMobile } from '#hooks/use-mobile';

import { LIST_TABLES } from '../../../server/providers/itam/list-tables.js';
import type { ItamRecord, ListQuery } from './api.js';
import type { FieldDefinition } from './fields.js';
import { useCurrentUserId } from './permissions.js';

/** A column as the settings name it; how it renders is the page's own. */
export interface ListTableColumn {
  readonly key: string;
  readonly header: string;
}

export interface UseListTableOptions {
  /** The list's name in `LIST_TABLES`. */
  readonly table: string;
  /** The columns in their default order. */
  readonly columns: readonly ListTableColumn[];
  /** The list's fields, whose options word an enumeration's values. */
  readonly fields: readonly FieldDefinition[];
  /** Sort keys, comma-separated, as the list route takes them. */
  readonly defaultSort: string;
  readonly defaultOrder?: 'asc' | 'desc';
  /**
   * The address names the records itself — a view the workbench links to,
   * the records Asset Steward found — so the reader's default conditions
   * stay out: the list would show fewer than the number that led here.
   */
  readonly ownRecords: boolean;
}

export type ListTableProps = Pick<
  UseTableViewsResult<ItamRecord>['tableProps'],
  | 'manualPagination'
  | 'manualSorting'
  | 'paginationState'
  | 'onPaginationChange'
  | 'sortingState'
  | 'onSortingChange'
  | 'sortableColumns'
  | 'pageSizeOptions'
  | 'views'
>;

export interface ListTableState {
  /** The page, the sort and the default conditions, for the list request. */
  readonly query: ListQuery;
  /** For `ListTable`. */
  readonly table: ListTableProps;
  /** Whether the reader's default conditions narrow the list. */
  readonly conditioned: boolean;
  /** 表格设置, for the page header; nothing without the permission. */
  readonly settings: ReactNode;
}

/**
 * One settings store for every list (2026-12-22). The plugin keeps what it
 * read per store, but `useApiTableViewStore()` makes a new store each time
 * a list page mounts, so every page switch started from nothing and hid
 * 表格设置 until its settings came back: the button blinked. Sharing the
 * first store made for the API client keeps what was read, so a list seen
 * before shows its button at once. Drop this once the plugin shares its
 * cache itself (Studio PM-3554).
 */
const sharedStores = new WeakMap<object, TableViewStore>();

function useSharedTableViewStore(): TableViewStore {
  const api = useApiClient();
  const made = useApiTableViewStore();
  const shared = sharedStores.get(api);
  if (shared) return shared;
  sharedStores.set(api, made);
  return made;
}

/** A tree page's records found by Asset Steward: a table nobody arranges. */
const NO_SETTINGS: TableViewStore = {
  settings: () =>
    Promise.resolve({
      personal: null,
      tableDefault: null,
      canCustomize: false,
      canPublish: false,
    }),
  saveSettings: () => Promise.reject(new Error('No table settings here')),
  resetSettings: () => Promise.resolve(null),
  saveDefault: () => Promise.reject(new Error('No table settings here')),
  resetDefault: () => Promise.resolve(null),
  page: () => Promise.reject(new Error('No table settings here')),
};

/**
 * Each person's own arrangement of a main list — columns, widths, sort,
 * default conditions, row height, rows per page — through the table-views
 * plugin (2026-12-21). The plugin's search and filter are left out: ITAM's
 * Filters menu asks by reference (a model, a department), which the plugin's
 * conditions cannot, and the workbench links to its addresses.
 */
export function useListTable({
  table,
  columns,
  fields,
  defaultSort,
  defaultOrder = 'asc',
  ownRecords,
}: UseListTableOptions): ListTableState {
  const { t } = useTranslation();
  const phone = useIsMobile();
  const declared = LIST_TABLES[table];
  const store = useSharedTableViewStore();
  const identity = useCurrentUserId();
  // The default sort shows on the headers when they can carry it; one the
  // list has no column for (when a record was created) is only asked for.
  const keys = defaultSort.split(',');
  const onHeaders = keys.every((key) => declared.source.fields[key]?.sort);
  const { request, tableProps } = useTableViewsWith<ItamRecord>(
    declared.settings ? store : NO_SETTINGS,
    {
      source: declared.source,
      columns: columns.map(({ key, header }) => {
        const options = fields.find((field) => field.key === key)?.options;
        return {
          id: key,
          label: header,
          ...(options
            ? {
                options: options.map((option) => ({
                  value: option.value,
                  label: t(option.label),
                })),
              }
            : {}),
        };
      }),
      defaultSort: onHeaders
        ? keys.map((id) => ({ id, desc: defaultOrder === 'desc' }))
        : [],
      search: false,
    },
    identity,
  );
  const { views } = tableProps;
  const conditioned = !ownRecords && views.draft.filters.length > 0;
  const toolbar = views.renderToolbar({ phone });
  return {
    query: {
      page: request.page,
      pageSize: request.pageSize,
      ...(request.orderBy
        ? { orderBy: request.orderBy }
        : { sort: defaultSort, order: defaultOrder }),
      ...(conditioned ? { conditions: request.filter } : {}),
    },
    table: {
      manualPagination: tableProps.manualPagination,
      manualSorting: tableProps.manualSorting,
      paginationState: tableProps.paginationState,
      onPaginationChange: tableProps.onPaginationChange,
      sortingState: tableProps.sortingState,
      onSortingChange: tableProps.onSortingChange,
      sortableColumns: tableProps.sortableColumns,
      pageSizeOptions: tableProps.pageSizeOptions,
      views: {
        ...views,
        // The settings button joins the page header's actions; the table
        // keeps the note of the default conditions, or of a failed read.
        renderToolbar: () =>
          conditioned || views.loadError ? { start: toolbar.start } : {},
      },
    },
    conditioned,
    settings: toolbar.end,
  };
}

/**
 * A page past the end — records removed since, or a link kept from a longer
 * list — goes back to the last page that has rows (2026-10-22): it read
 * 暂无人员 under a count of 1. It replaces the address, so going back does not
 * land on the empty page again.
 */
export function useLastPage(
  { page = 1, pageSize = 20 }: ListQuery,
  total: number | undefined,
): void {
  const [params, setParams] = useSearchParams();
  const last = Math.max(1, Math.ceil((total ?? 0) / pageSize));
  useEffect(() => {
    if (!total || page <= last) return;
    const next = new URLSearchParams(params);
    if (last === 1) next.delete('page');
    else next.set('page', String(last));
    setParams(next, { replace: true });
  }, [total, page, last, params, setParams]);
}
