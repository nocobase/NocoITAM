import type {
  ListTableState,
  UseListTableOptions,
} from '../../client/lib/itam/use-list-table.js';

/**
 * `useListTable` without the table-views plugin, for a test of a list page's
 * own parts: the default sort and the first page. The settings themselves
 * are tested against the real plugin in `tests/client/list-settings.test.tsx`.
 */
export const useListTableStub = ({
  defaultSort,
  defaultOrder = 'asc',
}: UseListTableOptions): ListTableState => ({
  query: { page: 1, pageSize: 20, sort: defaultSort, order: defaultOrder },
  table: {} as ListTableState['table'],
  conditioned: false,
  settings: null,
});
