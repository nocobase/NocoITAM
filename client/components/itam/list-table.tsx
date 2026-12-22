import { resolveListState } from '@nocobase/app-client';
import type {
  CellContext,
  ColumnDef,
  HeaderContext,
} from '@tanstack/react-table';
import {
  createContext,
  use,
  useMemo,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Link, useNavigate } from 'react-router';

import { DataTable, DataTableColumnHeader } from '#components/data-table';
import { useIsMobile } from '#hooks/use-mobile';
import type { ItamRecord } from '@/lib/itam/api';
import type { ListTableProps } from '@/lib/itam/use-list-table';
import { cn } from '@/lib/utils';

import { CellText } from './cell-text.js';
import type { DataTableColumn } from './data-table.js';

interface ListCells {
  readonly columns: ReadonlyMap<string, DataTableColumn<ItamRecord>>;
  readonly laidOut: ListTableProps['views']['draft']['columns'];
  readonly phone: boolean;
  readonly rowPath: (row: ItamRecord) => string;
  readonly rowActions?: (row: ItamRecord) => ReactNode;
}

/**
 * What the cells render from. The table mounts a column's `header` and `cell`
 * as components, so they must keep their identity: made anew on each render,
 * every cell would be mounted again, and an open column menu would close.
 */
const ListCellsContext = createContext<ListCells | null>(null);

function ListHeader({
  column: instance,
}: HeaderContext<ItamRecord, unknown>): ReactNode {
  const column = use(ListCellsContext)?.columns.get(instance.id);
  if (!column) return null;
  return (
    <DataTableColumnHeader
      column={instance}
      title={column.header}
      className={cn(
        column.className,
        column.numeric && 'justify-end text-right',
      )}
    />
  );
}

function ListCell({
  column: { id },
  row,
}: CellContext<ItamRecord, unknown>): ReactNode {
  const cells = use(ListCellsContext);
  const column = cells?.columns.get(id);
  if (!cells || !column) return null;
  const content = column.render(row.original);
  // A phone shows each record as a card, whose first line opens it: a card
  // has no row to click.
  if (cells.phone)
    return id === cells.laidOut.find(({ visible }) => visible)?.id ? (
      <Link to={cells.rowPath(row.original)} className='block'>
        {content}
      </Link>
    ) : (
      content
    );
  const sized = cells.laidOut.some(
    (entry) => entry.id === id && entry.width !== undefined,
  );
  return (
    <CellText
      className={cn(
        column.className,
        column.numeric && 'ml-auto text-right tabular-nums',
        column.contentClassName,
        // A width the reader dragged replaces the 20rem cut.
        sized && 'max-w-full',
      )}
    >
      {content}
    </CellText>
  );
}

function ListRowActions({ row }: CellContext<ItamRecord, unknown>): ReactNode {
  const cells = use(ListCellsContext);
  return (
    // ui-component-exception: keeps a click on the row's menu from opening the row
    <div
      className='flex justify-end'
      onClick={(event) => event.stopPropagation()}
    >
      {cells?.rowActions?.(row.original)}
    </div>
  );
}

/**
 * A main list's table (2026-12-21): the application template's `DataTable`,
 * arranged by the reader's own settings (`useListTable`). `DataTable` beside
 * this file stays for embedded lists, detail tabs and pickers, which nobody
 * arranges.
 */
export function ListTable({
  columns,
  rows,
  total,
  table,
  loading,
  error,
  filtered,
  onClearFilters,
  onRetry,
  rowPath,
  rowActions,
  empty,
}: {
  readonly columns: readonly DataTableColumn<ItamRecord>[];
  readonly rows: readonly ItamRecord[] | undefined;
  readonly total: number | undefined;
  readonly table: ListTableProps;
  readonly loading: boolean;
  readonly error: unknown;
  /** Whether a search, a filter or a default condition narrows the list. */
  readonly filtered: boolean;
  /** Drops the search and the filters; undefined while there are none. */
  readonly onClearFilters?: () => void;
  readonly onRetry: () => void;
  /** The record's page, which a row opens. */
  readonly rowPath: (row: ItamRecord) => string;
  readonly rowActions?: (row: ItamRecord) => ReactNode;
  readonly empty: ReactNode;
}): ReactElement {
  const navigate = useNavigate();
  const phone = useIsMobile();
  const state = resolveListState(
    { data: rows, error, isPending: loading && !rows },
    rows?.length ?? 0,
    filtered,
  );
  const keys = columns.map((column) => column.key).join(',');
  const withActions = rowActions !== undefined;
  const definitions = useMemo(
    (): ColumnDef<ItamRecord>[] => [
      ...keys.split(',').map((id) => ({
        id,
        // Only a column with a value may sort; the server does the sorting.
        accessorFn: (row: ItamRecord) => row[id],
        header: ListHeader,
        cell: ListCell,
      })),
      ...(withActions
        ? [
            {
              id: 'actions',
              enableHiding: false,
              header: () => null,
              cell: ListRowActions,
            },
          ]
        : []),
    ],
    [keys, withActions],
  );
  // Nothing yet reads as the hint alone, never a bare header, as every
  // other list (`data-table.tsx`).
  if (state === 'empty') return <>{empty}</>;

  return (
    <ListCellsContext
      value={{
        columns: new Map(columns.map((column) => [column.key, column])),
        laidOut: table.views.draft.columns,
        phone,
        rowPath,
        rowActions,
      }}
    >
      <DataTable
        {...table}
        columns={definitions}
        data={rows ?? []}
        rowCount={total ?? 0}
        getRowId={(row) => row.id}
        listState={state}
        loading={loading}
        filtered={filtered}
        // Beside rows, the page header's Filters menu and chips clear them.
        onClearFilters={rows?.length ? undefined : onClearFilters}
        onRetry={onRetry}
        onRowClick={(row) => void navigate(rowPath(row.original))}
        showSelectedCount={false}
        // White rows, as ITAM's lists were before the template table (2026-12-22, the
        // product owner's call): the template leaves the table on the page background.
        // Frozen columns paint `bg-background` to cover what scrolls under them, so
        // they turn white too.
        className='[&_[data-slot=table-container]]:bg-card [&_[data-slot=table-container]_.bg-background]:bg-card'
      />
    </ListCellsContext>
  );
}
