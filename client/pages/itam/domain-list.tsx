import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useIsMobile } from '@/hooks/use-mobile';
import { AwaitingMeTag } from '@/components/itam/awaiting-me-tag';
import { useTranslation } from '@nocobase/i18n/client';
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Columns3,
  List,
  Plus,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { useNavigate, useOutlet, useSearchParams } from 'react-router';

import { FieldValue } from '@/components/itam/cells';
import { DataTable, type DataTableColumn } from '@/components/itam/data-table';
import { DeleteDialog } from '@/components/itam/delete-dialog';
import { EmptyState } from '@/components/itam/empty-state';
import { FoundRecords } from '@/components/itam/found-records';
import { ImportExport } from '@/components/itam/import-export';
import { Page, PageHeader } from '@/components/itam/page-header';
import { RecordFormDialog } from '@/components/itam/record-form-dialog';
import { SegmentedControl } from '@/components/itam/segmented-control';
import { RecordThumbnail } from '@/components/itam/record-image';
import { FieldFilterMenu } from '@/components/itam/field-filter-menu';
import { Button } from '@/components/ui/button';
import { RowActions } from '#components/row-actions';
import {
  apiErrorBody,
  useApi,
  useDeleteImpact,
  useItamList,
  useItamMutations,
  useItamSettings,
  type ItamRecord,
} from '@/lib/itam/api';
import type { DomainConfig } from '@/lib/itam/domain';
import type { FieldDefinition, FieldType } from '@/lib/itam/fields';
import { errorMessage, text } from '@/lib/itam/format';
import { masterDataByName } from '@/lib/itam/master-data';
import {
  useCollectionPermissions,
  useCurrentUserId,
} from '@/lib/itam/permissions';
import { useReferenceNames } from '@/lib/itam/references';
import { FOUND_IDS, FOUND_TITLE, foundIds } from '@/lib/itam/search';

/** Field types whose list cells read from the right (2026-12-18). */
const NUMERIC_TYPES: ReadonlySet<FieldType> = new Set<FieldType>([
  'number',
  'money',
  'percent',
]);

/** Generic list page for a business collection described by a DomainConfig. */
export function DomainListPage({
  domain,
}: {
  readonly domain: DomainConfig;
}): ReactElement {
  const outlet = useOutlet();
  return outlet ?? <DomainList domain={domain} />;
}

const RESERVED = new Set([
  'page',
  'pageSize',
  'q',
  'sort',
  'order',
  'layout',
  'new',
  // The record open beside a tree (the categories page), not a filter.
  'selected',
  FOUND_IDS,
  FOUND_TITLE,
]);

function listQuery(params: URLSearchParams, domain: DomainConfig) {
  const page = Number(params.get('page') ?? 1);
  const pageSize = Number(params.get('pageSize') ?? 20);
  const q = params.get('q') ?? '';
  const sortField =
    params.get('sort') ?? domain.defaultSort ?? domain.nameField;
  // A column the reader sorts by starts ascending; the default sort reads
  // in the domain's own order.
  const sortOrder =
    (params.get('order') ??
      (params.get('sort') ? 'asc' : (domain.defaultOrder ?? 'asc'))) === 'desc'
      ? 'desc'
      : 'asc';
  const filter: Record<string, string | undefined> = { ...domain.listFilter };
  for (const [key, value] of params.entries()) {
    if (!RESERVED.has(key) && !key.startsWith('init.')) filter[key] = value;
  }
  // What the reader narrowed the list by — a search or a filter in the
  // address, not the domain's own standing filter, nor a named view (我的,
  // 待我审批), which is a list of its own: an empty one is nothing yet.
  const narrowedBy = [...params.keys()].filter(
    (key) =>
      key === 'q' ||
      (!RESERVED.has(key) && !key.startsWith('init.') && key !== 'view'),
  );
  return {
    page,
    pageSize,
    q,
    sortField,
    sortOrder,
    filter,
    narrowedBy,
  } as const;
}

function DomainList({
  domain,
}: {
  readonly domain: DomainConfig;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { page, pageSize, q, sortField, sortOrder, filter, narrowedBy } =
    listQuery(params, domain);
  const settings = useItamSettings();
  const permissions = useCollectionPermissions(domain.name, [
    'create',
    'update',
    'delete',
  ]);

  const setParam = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(updates)) {
      if (value === undefined || value === '') next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace: true });
  };

  // Another page can open the create form with values filled in:
  // `?new=1&init.deviceId=…`; a list of ids arrives comma-separated.
  // The responsible user is asked for on creation and starts as the
  // creator; a prefill may still override it. Only for a collection that
  // has one: a prefill outside the form is sent with the create, and a
  // purchase order (which lost its owner on 2026-09-25) is refused over the
  // unknown key.
  const currentUserId = useCurrentUserId();
  // Root deletes past the state a record is in (2026-10-30); the server
  // still stops it while another record depends on the one deleted.
  const unrestricted = useCan('unrestricted').can;
  function createPrefill() {
    const hasOwner =
      domain.ownerFromCreator !== false &&
      domain.fields.some((field) => field.key === 'ownerId');
    const initial: Record<string, unknown> =
      currentUserId && hasOwner ? { ownerId: currentUserId } : {};
    for (const [key, value] of params.entries()) {
      if (!key.startsWith('init.')) continue;
      const name = key.slice('init.'.length);
      initial[name] = name.endsWith('Ids')
        ? value.split(',').filter(Boolean)
        : value;
    }
    return initial;
  }
  const initial = createPrefill();

  const clearPrefill = () => {
    const next = new URLSearchParams(params);
    next.delete('new');
    for (const key of [...next.keys()])
      if (key.startsWith('init.')) next.delete(key);
    setParams(next, { replace: true });
  };

  const clearFilters = () =>
    setParam({
      ...Object.fromEntries(narrowedBy.map((key) => [key, undefined])),
      page: undefined,
    });
  // A domain with a board opens on it (?layout=table for the list). A named
  // view (待我审批, 到货逾期) decides the statuses itself, so it reads as a
  // list: every column would otherwise show the same records. 我的
  // (`view=mine`, 2026-10-20) spans every status, so it keeps the board.
  // The records Asset Steward found for a question on the workbench read as a
  // table, whatever the page's own layout: a board or a tree of three
  // records would scatter them across columns and branches.
  const found = foundIds(params);
  // A phone reads the table (2026-11-03, as the workbench does): a column
  // of the board took two thirds of the screen and cut off the next.
  const phone = useIsMobile();
  const boardable =
    Boolean(domain.Board) &&
    (!filter.view || filter.view === 'mine') &&
    !found &&
    !phone;
  // A tree is its own view: it carries search, filters and counts itself,
  // and the list request only answers the total in the header.
  const layout =
    domain.Tree && !found
      ? 'tree'
      : boardable && params.get('layout') !== 'table'
        ? 'board'
        : 'table';
  const [treeExpanded, setTreeExpanded] = useState(true);
  // A record just created: beside the tree, selected in it (2026-10-20),
  // rather than on its own page, which left the tree behind.
  const openCreated = (id: unknown) =>
    navigate(
      layout === 'tree'
        ? `/${domain.route}?selected=${encodeURIComponent(String(id))}`
        : `/${domain.route}/${String(id)}`,
    );

  const list = useItamList<ItamRecord>(
    domain.path,
    {
      page,
      pageSize,
      q,
      sort: sortField,
      order: sortOrder,
      filter,
      ids: found,
    },
    { enabled: layout !== 'board' },
  );
  // A page past the end — records removed since, or a link kept from a
  // longer list — goes back to the last page that has rows (2026-10-22): it
  // read 暂无人员 under a count of 1.
  const lastPage = Math.max(1, Math.ceil((list.data?.total ?? 0) / pageSize));
  useEffect(() => {
    if (list.data && list.data.total > 0 && page > lastPage)
      setParam({ page: lastPage === 1 ? undefined : String(lastPage) });
  });
  // On the board the columns fetch their own records, so the header's total
  // is asked for on its own: one row, for the count (2026-10-20).
  const boardTotal = useItamList<ItamRecord>(
    domain.path,
    { page: 1, pageSize: 1, q, filter },
    { enabled: layout === 'board' },
  );
  const mutations = useItamMutations<ItamRecord>(domain.path);
  const api = useApi();
  // A prefixed name carries its reference, which has no column of its own.
  const prefixField = domain.fields.find(
    (field) => field.key === domain.titlePrefixField,
  );
  const columns = domain.fields.filter(
    (field) => field.column && field.key !== prefixField?.key,
  );
  // A field may name the column it follows (`columnAfter`).
  for (const field of columns.filter((field) => field.columnAfter)) {
    if (!columns.some((other) => other.key === field.columnAfter)) continue;
    columns.splice(columns.indexOf(field), 1);
    const anchor = columns.findIndex(
      (other) => other.key === field.columnAfter,
    );
    columns.splice(anchor + 1, 0, field);
  }
  const rows = useMemo(() => list.data?.data ?? [], [list.data]);
  const referenceRequests = useMemo(
    () =>
      [...columns, ...(prefixField ? [prefixField] : [])]
        .filter((field) => field.type === 'reference' && field.reference)
        .map((field) => ({
          collection: field.reference!.collection,
          ids: rows.map((row) => row[field.key] as string | null),
        })),
    [columns, prefixField, rows],
  );
  const names = useReferenceNames(referenceRequests);
  const prefixFor = (row: ItamRecord): string => {
    const value = prefixField ? row[prefixField.key] : undefined;
    if (!prefixField?.reference || value === null || value === undefined)
      return '';
    return names[prefixField.reference.collection]?.get(text(value)) ?? '';
  };

  const filterFields = (domain.filterFields ?? []).map(
    (entry): FieldDefinition =>
      typeof entry === 'string'
        ? domain.fields.find((field) => field.key === entry)!
        : entry,
  );
  // `?new=1` opens the create form whenever it appears, not only on the
  // first render: the quick create in ⌘K lands on the list it is already
  // on. Closing the form drops it again, so the next one is a change.
  const [opened, setOpened] = useState(false);
  const creating =
    opened || (params.get('new') === '1' && Boolean(permissions.create));
  const closeCreate = () => {
    setOpened(false);
    clearPrefill();
  };
  // A record just created opens from a list without `?new=1`: the entry it
  // leaves is replaced first, so going back lands on the list (its filters
  // kept) rather than on a create form opening again.
  const leaveForCreated = (id: unknown) => {
    setOpened(false);
    clearPrefill();
    return openCreated(id);
  };
  const [deleting, setDeleting] = useState<ItamRecord>();
  const impact = useDeleteImpact(domain.path, deleting?.id);
  const objectLabel = t(`${domain.i18n}.object`);
  const currency = settings.data?.general.currency;

  function buildColumns() {
    const tableColumns: DataTableColumn<ItamRecord>[] = columns.map(
      (field) => ({
        key:
          field.key === domain.nameField && domain.nameSort
            ? domain.nameSort
            : field.key,
        header:
          field.key === domain.nameField && prefixField
            ? `${t(prefixField.label)} / ${t(field.label)}`
            : t(field.label),
        sortable: field.type !== 'multiselect' && field.type !== 'reference',
        numeric:
          field.key !== domain.nameField && NUMERIC_TYPES.has(field.type),
        render: (row) =>
          field.key === domain.nameField ? (
            <span className='font-medium'>
              {domain.image ? (
                <RecordThumbnail
                  fileId={text(row.imageFileId) || null}
                  alt={text(row[domain.nameField])}
                  credit={text(row.imageCredit) || null}
                />
              ) : null}
              {prefixFor(row) ? (
                <span className='font-normal text-muted-foreground'>
                  {prefixFor(row)} /{' '}
                </span>
              ) : null}
              {text(row[field.key])}
              {/* A request waiting on this reader (2026-10-20). */}
              {row.awaitingMe === true ? (
                <AwaitingMeTag className='ml-2' />
              ) : null}
            </span>
          ) : (
            <FieldValue
              field={field}
              value={row[field.key]}
              names={names}
              currency={text(row.currency) || currency}
              plainEnums={domain.plainCells}
              // Every list shows a record's own category, place and department,
              // the whole path on hover and on the detail page (2026-10-22;
              // reference-data lists showed the path until then).
              treeShow='leaf'
              accountShow='tag'
            />
          ),
      }),
    );
    // Columns that are not fields, each placed beside the column it names.
    for (const column of domain.listColumns ?? []) {
      const Cell = column.Cell;
      const entry: DataTableColumn<ItamRecord> = {
        key: column.key,
        header: t(column.label),
        width: column.width,
        className: column.className,
        numeric: column.numeric,
        render: (row) => <Cell row={row} />,
      };
      const anchor = tableColumns.findIndex(
        (existing) => existing.key === (column.after ?? column.before),
      );
      tableColumns.splice(
        anchor === -1
          ? tableColumns.length
          : column.after
            ? anchor + 1
            : anchor,
        0,
        entry,
      );
    }
    return tableColumns;
  }
  const tableColumns = buildColumns();

  // A row's menu holds deleting it and nothing else: editing is the
  // record's own page, where every field edits in place, so a 编辑 dialog
  // here only repeated it (2026-10-06). The menu stays a menu, so the row
  // ends the same way on every list.
  // The template's "⋮" row menu (template 1.0.0-beta.99, 2026-11-23).
  const rowActions = permissions.delete
    ? (row: ItamRecord) =>
        unrestricted || (domain.deletable?.(row, currentUserId) ?? true) ? (
          <RowActions
            label={t('common.actions')}
            actions={[
              {
                key: 'delete',
                label: t('actions.deleteObject', { object: objectLabel }),
                destructive: true,
                onClick: () => setDeleting(row),
              },
            ]}
          />
        ) : null
    : undefined;

  // An explicit createFields list may include fields that are read-only
  // afterwards (e.g. an initial quantity), so the create form shows them.
  const createFields = (
    domain.createFields ??
    domain.fields
      .filter((field) => field.form !== false)
      .map((field) => field.key)
  ).map((key) => ({
    ...domain.fields.find((field) => field.key === key)!,
    form: true,
  }));
  const Stats = domain.Stats;
  const Views = domain.Views;

  const renderHeader = () => (
    <PageHeader
      title={t(`${domain.i18n}.title`)}
      description={t(`${domain.i18n}.description`)}
      total={(layout === 'board' ? boardTotal : list).data?.total}
      actions={
        <>
          {/* 全部 | 我的 leads the actions (2026-10-20): beside the title
                it read as part of the name. */}
          {Views ? (
            <Views
              filter={filter}
              onFilter={(next) => setParam({ ...next, page: undefined })}
            />
          ) : null}
          {/* The list's search and filters, one menu where the search
                button was (2026-11-03, as on NocoCRM's lists). */}
          <FieldFilterMenu
            fields={filterFields}
            value={filter}
            keyword={{
              value: q,
              onChange: (value) => setParam({ q: value, page: undefined }),
              placeholder: t('common.searchIn', {
                list: t(`${domain.i18n}.title`),
              }),
            }}
            onChange={(key, next) => setParam({ [key]: next, page: undefined })}
            onClear={clearFilters}
          />
          <ImportExport
            collection={domain.name}
            fields={domain.fields}
            exportQuery={{
              q,
              sort: sortField,
              order: sortOrder,
              // Exporting the records Asset Steward found exports those records.
              ids: found?.join(','),
              ...Object.fromEntries(
                Object.entries(filter).map(([key, value]) => [
                  `filter[${key}]`,
                  value,
                ]),
              ),
            }}
            columns={
              domain.exportColumns === 'readable'
                ? undefined
                : columns.map((field) => field.key)
            }
          />
          {layout === 'tree' ? (
            <Button
              variant='outline'
              onClick={() => setTreeExpanded((current) => !current)}
            >
              {treeExpanded ? (
                <ChevronsDownUp data-icon='inline-start' />
              ) : (
                <ChevronsUpDown data-icon='inline-start' />
              )}
              {treeExpanded ? t('tree.collapseAll') : t('tree.expandAll')}
            </Button>
          ) : null}
          {boardable ? (
            // Named, as the workbench's (2026-10-22; icons alone until then).
            <SegmentedControl
              value={layout === 'board' ? 'board' : 'table'}
              onChange={(next) =>
                setParam({ layout: next === 'board' ? undefined : 'table' })
              }
              label={t('common.layout')}
              iconOnly
              options={[
                {
                  value: 'board',
                  label: t('common.boardLayout'),
                  icon: Columns3,
                },
                {
                  value: 'table',
                  label: t('common.tableLayout'),
                  icon: List,
                },
              ]}
            />
          ) : null}
          {permissions.create ? (
            <Button onClick={() => setOpened(true)}>
              <Plus data-icon='inline-start' />
              {t(`${domain.i18n}.new`)}
            </Button>
          ) : null}
        </>
      }
    />
  );

  const renderList = () =>
    layout === 'tree' && domain.Tree ? (
      <domain.Tree
        expandAll={treeExpanded}
        search={q}
        filter={filter}
        rowActions={rowActions}
        onDelete={
          permissions.delete
            ? (row) =>
                unrestricted || (domain.deletable?.(row, currentUserId) ?? true)
                  ? setDeleting(row)
                  : undefined
            : undefined
        }
      />
    ) : layout === 'board' && domain.Board ? (
      <domain.Board filter={filter} q={q} />
    ) : (
      <DataTable
        columns={tableColumns}
        rows={list.data?.data}
        loading={list.isFetching}
        error={list.error}
        filtered={narrowedBy.length > 0}
        onClearFilters={clearFilters}
        onRetry={() => void list.refetch()}
        sort={{ field: sortField, order: sortOrder }}
        onSortChange={(field) =>
          setParam({
            sort: field,
            order: sortField === field && sortOrder === 'asc' ? 'desc' : 'asc',
          })
        }
        onRowClick={(row) => void navigate(`/${domain.route}/${row.id}`)}
        empty={
          <EmptyState
            title={t(`${domain.i18n}.empty`)}
            action={
              permissions.create ? (
                <Button variant='outline' onClick={() => setOpened(true)}>
                  <Plus data-icon='inline-start' />
                  {t(`${domain.i18n}.new`)}
                </Button>
              ) : undefined
            }
          />
        }
        pagination={{
          page,
          pageSize,
          total: list.data?.total ?? 0,
          onPageChange: (next) => setParam({ page: String(next) }),
          onPageSizeChange: (next) =>
            setParam({ pageSize: String(next), page: undefined }),
        }}
        rowActions={rowActions}
      />
    );

  const renderCreateDialog = () =>
    domain.Create ? (
      <domain.Create
        // A fresh form each time it opens: what an earlier one typed or
        // created stays with it.
        key={creating ? 'create' : 'create-closed'}
        open={creating}
        onOpenChange={(open) => (open ? setOpened(true) : closeCreate())}
        onCreated={(created) => void leaveForCreated(created.id)}
      />
    ) : (
      <RecordFormDialog
        key={creating ? 'create' : 'create-closed'}
        open={creating}
        onOpenChange={(open) => {
          if (open) return setOpened(true);
          mutations.create.reset();
          closeCreate();
        }}
        title={t(`${domain.i18n}.new`)}
        fields={createFields}
        initial={initial}
        derive={domain.derive}
        attachments={domain.createAttachments}
        submitting={mutations.create.isPending}
        error={mutations.create.error}
        onSubmit={async (values, files) => {
          // Prefilled values outside the form (e.g. deviceIds) go along.
          const created = await mutations.create.mutateAsync({
            ...domain.createDefaults,
            ...Object.fromEntries(
              Object.entries(initial).filter(
                ([key]) => !createFields.some((field) => field.key === key),
              ),
            ),
            ...values,
          });
          if (files.length > 0)
            await api.request({
              path: `itam/attachments/${domain.name}/${String(created.id)}`,
              method: 'POST',
              json: { fileIds: files.map((file) => file.id) },
            });
          await leaveForCreated(created.id);
        }}
      />
    );

  const renderDeleteDialog = () => (
    <DeleteDialog
      open={Boolean(deleting)}
      onOpenChange={(open) => {
        if (!open) {
          setDeleting(undefined);
          mutations.remove.reset();
        }
      }}
      objectLabel={objectLabel}
      recordName={text(deleting?.[domain.nameField])}
      impact={impact.data}
      loadingImpact={impact.isLoading}
      deleting={mutations.remove.isPending}
      error={
        mutations.remove.error
          ? (apiErrorBody(mutations.remove.error)?.message ??
            errorMessage(mutations.remove.error))
          : undefined
      }
      collectionLabel={(name) =>
        t(`references.${name}`, {
          defaultValue: t(`${masterDataByName(name)?.i18n ?? name}.title`, {
            defaultValue: name,
          }),
        })
      }
      onConfirm={() => {
        if (!deleting) return;
        void mutations.remove
          .mutateAsync(deleting.id)
          .then(() => setDeleting(undefined));
      }}
    />
  );

  return (
    <Page fill={layout === 'board' || (layout === 'tree' && domain.treeFills)}>
      {renderHeader()}
      {found ? (
        <FoundRecords
          title={params.get(FOUND_TITLE)}
          count={found.length}
          onClear={() =>
            setParam({
              [FOUND_IDS]: undefined,
              [FOUND_TITLE]: undefined,
              page: undefined,
            })
          }
        />
      ) : null}
      {Stats ? (
        <Stats
          filter={filter}
          onFilter={(next) => setParam({ ...next, page: undefined })}
        />
      ) : null}
      {renderList()}

      {renderCreateDialog()}
      {renderDeleteDialog()}
    </Page>
  );
}
