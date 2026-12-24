import { useState } from 'react';

import type { PaginationProps } from '@/components/itam/pagination';

/**
 * Pages through rows that are already loaded (a person's holdings, an
 * audit's items, the AI action queue): a page of them and, when there is
 * more than one page, the props for the `Pagination` control.
 */
export function usePagedRows<T>(
  rows: readonly T[],
  pageSize = 20,
): { rows: readonly T[]; pagination: PaginationProps | undefined } {
  const [page, setPage] = useState(1);
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;
  return {
    rows: rows.slice(start, start + pageSize),
    pagination:
      total > pageSize
        ? { page: current, pageSize, total, onPageChange: setPage }
        : undefined,
  };
}

/**
 * Page state for a server-paged list: the page to ask for, and the control's
 * props once the response says how many rows there are. `of` names what is
 * listed — the record, the view, the filters: another starts at the first
 * page again, before anything is asked of it (2026-12-24). Kept, the page
 * could lie past the end of the new list, which then read as empty.
 */
export function useServerPage(
  of = '',
  pageSize = 20,
): {
  page: number;
  pageSize: number;
  setPage: (page: number) => void;
  pagination: (total: number | undefined) => PaginationProps | undefined;
} {
  const [state, setState] = useState({ of, page: 1 });
  if (state.of !== of) setState({ of, page: 1 });
  const page = state.of === of ? state.page : 1;
  const setPage = (next: number) => setState({ of, page: next });
  return {
    page,
    pageSize,
    setPage,
    pagination: (total) =>
      (total ?? 0) > pageSize
        ? { page, pageSize, total: total ?? 0, onPageChange: setPage }
        : undefined,
  };
}
