import { useTranslation } from '@nocobase/i18n/client';
import {
  CalendarClock,
  Columns3,
  List,
  MapPin,
  MonitorCheck,
  Package,
  Plus,
  User,
} from 'lucide-react';
import {
  createElement,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useNavigate, useOutlet, useSearchParams } from 'react-router';

import { FieldValue } from '@/components/itam/cells';
import { FieldFilterMenu } from '@/components/itam/field-filter-menu';
import { DeviceRelation } from '@/components/itam/device-relation';
import { TreePath } from '@/components/itam/tree-path';
import type { DataTableColumn } from '@/components/itam/data-table';
import { ListTable } from '@/components/itam/list-table';
import { EmptyState } from '@/components/itam/empty-state';
import { Page, PageHeader } from '@/components/itam/page-header';
import { DeviceCreateDialog } from '@/components/itam/device-create-dialog';
import { FoundRecords } from '@/components/itam/found-records';
import { ImportExport } from '@/components/itam/import-export';
import { OverdueBadge } from '@/components/itam/overdue-badge';
import { SegmentedControl } from '@/components/itam/segmented-control';
import { createStatusBoard } from '@/components/itam/status-board';
import { useIsMobile } from '@/hooks/use-mobile';
import { HolderIcon } from '@/components/itam/device-relation';
import { DeviceStatusBadge } from '@/components/itam/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useItamList, type ItamRecord } from '@/lib/itam/api';
import { useDeviceReview } from '@/lib/itam/device-sync';
import { DEVICES_PATH } from '@/lib/itam/device-api';
import { REPAIRS_PATH } from '@/lib/itam/operations';
import { DEVICE_FIELDS, holderCollection } from '@/lib/itam/devices';
import { formatDate, text } from '@/lib/itam/format';
import type { FieldDefinition } from '@/lib/itam/fields';
import { useReferenceNames } from '@/lib/itam/references';
import { isTreeReference } from '@/lib/itam/tree';
import { useCollectionPermissions } from '@/lib/itam/permissions';
import { FOUND_IDS, FOUND_TITLE, foundIds } from '@/lib/itam/search';
import { useLastPage, useListTable } from '@/lib/itam/use-list-table';

/**
 * Who has a device, by name and kind's icon, on a board card: plain text,
 * since the card itself opens the device.
 */
function HolderName({
  row,
  reserved = false,
}: {
  readonly row: ItamRecord;
  /** Whom it is set aside for, rather than who has it (2026-10-22). */
  readonly reserved?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const type = text(reserved ? row.reservedForType : row.assigneeType);
  const collection = holderCollection(type);
  const id = text(reserved ? row.reservedForId : row.assigneeId);
  const names = useReferenceNames([{ collection, ids: [id] }]);
  // 分配给 before the name (2026-10-22), as 借给 is on a lent one's card.
  return (
    <span className='inline-flex min-w-0 items-center gap-1.5'>
      <HolderIcon type={type} />
      <span className='min-w-0 truncate'>
        {t(reserved ? 'devices.cardReservedFor' : 'devices.cardAssignedTo', {
          name: names[collection]?.get(id) ?? '…',
        })}
      </span>
    </span>
  );
}

/**
 * When a device at the repairer is due back, from its open repair, as the
 * repair's own card says it (2026-10-22); nothing without a date.
 */
function RepairDue({ id }: { readonly id: string }): ReactElement | null {
  const { t } = useTranslation();
  const repairs = useItamList<ItamRecord>(REPAIRS_PATH, {
    page: 1,
    pageSize: 1,
    filter: { deviceId: id, result: 'inProgress' },
  });
  const due = repairs.data?.data[0]?.expectedReturnAt;
  return due ? (
    <>{t('board.expectedReturn', { date: formatDate(due) })}</>
  ) : null;
}

/** A device's model by name, as plain text. */
function ModelName({ id }: { readonly id: string }): ReactElement {
  const names = useReferenceNames([{ collection: 'models', ids: [id] }]);
  return <>{names.models?.get(id) ?? '…'}</>;
}

/** 借给 whom a lent device is with, as 待办's overdue loans say it. */
function LentTo({ row }: { readonly row: ItamRecord }): ReactElement {
  const { t } = useTranslation();
  const collection = holderCollection(text(row.assigneeType));
  const id = text(row.assigneeId);
  const names = useReferenceNames([{ collection, ids: [id] }]);
  return (
    <>
      {t('workbench.work.lentTo', { name: names[collection]?.get(id) ?? '…' })}
    </>
  );
}

/** Where an unheld device is kept, by its place's own name, as plain text. */
function PlaceName({ id }: { readonly id: string }): ReactElement {
  const names = useReferenceNames([{ collection: 'locations', ids: [id] }]);
  return <>{names.locations?.get(id) ?? '…'}</>;
}

/**
 * The devices as a board by status (2026-10-22), beside the table: every
 * state, in the order a device moves through them. A card is the
 * device's number and name, model, and who has it or where it is kept.
 */
const DeviceBoard = createStatusBoard({
  path: DEVICES_PATH,
  route: 'devices',
  fields: DEVICE_FIELDS,
  nameField: 'name',
  // Its number and name, as the workbench heads a device (2026-10-22).
  title: (record) =>
    [text(record.deviceNo), text(record.name)].filter(Boolean).join(' / '),
  card: {
    // Each state with what matters in it (2026-10-22): in stock, whom it is
    // set aside for and where; in use, who has it and where; on loan, whom
    // it is lent to and when it is due back, as 待办's overdue loans read;
    // at the repairer, the model and when it is due back; otherwise the
    // model.
    lines: [
      {
        part: (record) =>
          ['inStock', 'inUse', 'onLoan'].includes(text(record.status))
            ? null
            : createElement(ModelName, { id: text(record.modelId) }),
        icon: Package,
      },
      {
        part: (record) =>
          record.assigneeId && text(record.status) !== 'onLoan'
            ? createElement(HolderName, { row: record })
            : null,
      },
      // At the repairer: when it is due back.
      {
        part: (record) =>
          text(record.status) === 'inRepair'
            ? createElement(RepairDue, { id: text(record.id) })
            : null,
        icon: CalendarClock,
      },
      // On the shelf: whom it is set aside for, if anyone, then where.
      {
        part: (record) =>
          text(record.status) === 'inStock' && record.reservedForId
            ? createElement(HolderName, { row: record, reserved: true })
            : null,
      },
      {
        part: (record) =>
          text(record.status) === 'onLoan' && record.assigneeId
            ? createElement(LentTo, { row: record })
            : null,
        icon: User,
      },
      {
        part: (record, t) =>
          text(record.status) === 'onLoan' && record.expectedReturnDate
            ? t('workbench.work.dueBack', {
                date: formatDate(record.expectedReturnDate),
              })
            : null,
        icon: CalendarClock,
      },
      (record) =>
        text(record.status) === 'onLoan'
          ? createElement(OverdueBadge, {
              date: record.expectedReturnDate,
              label: 'workbench.work.loanOverdueDays',
              className: 'mt-1',
            })
          : null,
      // Where it is: kept while nobody holds it, and in use with a person,
      // where they have it (2026-10-22). Not for one assigned to a place,
      // which is its holder already: said twice it read as a mistake.
      {
        part: (record) =>
          record.locationId &&
          // Not at the repairer, nor lost: the shelf it came from says
          // nothing about where it is now.
          !['inRepair', 'lost'].includes(text(record.status)) &&
          (!record.assigneeId ||
            (text(record.status) === 'inUse' &&
              text(record.assigneeType) !== 'location'))
            ? createElement(PlaceName, { id: text(record.locationId) })
            : null,
        icon: MapPin,
      },
    ],
    footer: ['ownerId'],
  },
  // Every state (2026-10-22; 已停用 and 已报废 left to the table for a
  // day), in the order a device moves through them.
  statuses: [
    'inStock',
    'inUse',
    'onLoan',
    'inRepair',
    'retired',
    'pendingDisposal',
    'disposed',
    'lost',
  ],
  dots: {
    inStock: 'bg-info-foreground',
    inUse: 'bg-success-foreground',
    onLoan: 'bg-loan-foreground',
    inRepair: 'bg-warning-foreground',
    retired: 'bg-muted-foreground',
    pendingDisposal: 'bg-muted-foreground',
    disposed: 'bg-muted-foreground',
    lost: 'bg-destructive',
  },
  defaultSort: 'deviceNo',
});

/**
 * 同步状态 (device sync, 2026-10-15): a filter no column holds — the server
 * narrows the list to the devices in that state.
 */
const SYNC_STATE_FIELD: FieldDefinition = {
  key: 'syncState',
  label: 'deviceSync.filter.label',
  type: 'select',
  options: [
    { value: 'linked', label: 'deviceSync.filter.linked' },
    { value: 'unmanaged', label: 'deviceSync.filter.unmanaged' },
    { value: 'stale', label: 'deviceSync.filter.stale' },
  ],
};

/** Stat-card names for the views the workbench links to. */
const VIEW_LABELS: Readonly<Record<string, string>> = {
  available: 'available',
  warrantyExpiring: 'warrantyExpiring',
  auditOverdue: 'auditOverdue',
  inRepair: 'inRepair',
  createdThisMonth: 'createdThisMonth',
};

export default function DevicesListPage(): ReactElement {
  const outlet = useOutlet();
  return outlet ?? <DevicesList />;
}

/** 所属部门、存放位置 and 更新时间 close the table, after the holder column. */
const TRAILING: readonly string[] = ['departmentId', 'locationId', 'updatedAt'];

/** The address keys that narrow the devices list: its search and filters. */
const NARROWING = [
  'q',
  'modelId',
  'categoryId',
  'status',
  'departmentId',
  'locationId',
  'syncState',
] as const;

function DevicesList(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const view = params.get('view') ?? undefined;
  const status = params.get('status') ?? undefined;
  const modelId = params.get('modelId') ?? undefined;
  const categoryId = params.get('categoryId') ?? undefined;
  const locationId = params.get('locationId') ?? undefined;
  const departmentId = params.get('departmentId') ?? undefined;
  // 同步状态 (device sync, 2026-10-15): on a platform, unmanaged or silent.
  const syncState = params.get('syncState') ?? undefined;
  // The devices Asset Steward found for a question asked on the workbench.
  const found = foundIds(params);
  // 看板 or 列表 (2026-10-22): the table unless the board is chosen, and
  // always for the devices Asset Steward found.
  // A phone reads the table (2026-11-03, as the workbench does): a column
  // of the board took two thirds of the screen and cut off the next.
  const phone = useIsMobile();
  const board = params.get('layout') === 'board' && !found && !phone;

  const setParam = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(updates)) {
      if (value === undefined || value === '') next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace: true });
  };

  const narrowed = NARROWING.some((key) => params.has(key));
  // What narrows the list, and so the export: never the page's own state
  // (its layout, an open create form, a prefill).
  const filter = {
    view,
    status,
    modelId,
    categoryId,
    locationId,
    departmentId,
    syncState,
  };
  // Whether any management platform is connected: the 同步状态 filter and
  // the 最后同步 column are only there then. The list's answer says so, and
  // its request needs the columns first, so it is kept from the last one.
  const [syncConnected, setSyncConnected] = useState(false);
  const columns = DEVICE_FIELDS.filter((field) => field.column);
  const layout = [
    ...columns.filter((field) => !TRAILING.includes(field.key)).map(ofField),
    { key: 'assignee', header: t('devices.holding') },
    ...columns.filter((field) => TRAILING.includes(field.key)).map(ofField),
    ...(syncConnected
      ? [{ key: 'lastSyncAt', header: t('deviceSync.fields.lastSync') }]
      : []),
  ];
  function ofField(field: FieldDefinition) {
    return { key: field.key, header: t(field.label), field };
  }
  const listTable = useListTable({
    table: 'devices',
    columns: layout,
    fields: DEVICE_FIELDS,
    defaultSort: 'deviceNo',
    ownRecords: Boolean(found) || Boolean(view),
  });
  const list = useItamList<ItamRecord>(DEVICES_PATH, {
    ...listTable.query,
    q,
    filter,
    ids: found,
    // On the board each column reads its own; this only gives the total,
    // which the table's own conditions do not narrow.
    ...(board ? { page: 1, pageSize: 1, conditions: undefined } : {}),
  });
  useLastPage(listTable.query, board ? undefined : list.data?.total);
  const connected = (list.data as { syncConnected?: boolean } | undefined)
    ?.syncConnected;
  if (connected !== undefined && connected !== syncConnected)
    setSyncConnected(connected);
  // Model and category (device ones only), status, department and location
  // filter the list, in the columns' order. 型号 since 2026-10-23, as on the
  // stock lists.
  const filterFields = useMemo(
    () =>
      ['modelId', 'categoryId', 'status', 'departmentId', 'locationId'].map(
        (key) => {
          const field = DEVICE_FIELDS.find((entry) => entry.key === key)!;
          return key === 'categoryId' || key === 'modelId'
            ? {
                ...field,
                reference: {
                  ...field.reference!,
                  filter: { appliesTo: 'device' },
                },
              }
            : field;
        },
      ),
    [],
  );
  const rows = useMemo(() => list.data?.data ?? [], [list.data]);
  const referenceRequests = useMemo(
    () => [
      ...columns
        .filter((field) => field.type === 'reference' && field.reference)
        .map((field) => ({
          collection: field.reference!.collection,
          ids: rows.map((row) => row[field.key] as string | null),
        })),
      // Holders and reservations, whichever the row carries.
      ...(['person', 'location', 'device'] as const).map((type) => ({
        collection: holderCollection(type),
        ids: rows.map((row) =>
          row.assigneeType === type
            ? (row.assigneeId as string)
            : row.reservedForType === type
              ? (row.reservedForId as string)
              : null,
        ),
      })),
    ],
    [columns, rows],
  );
  const names = useReferenceNames(referenceRequests);

  // Another page can open the create form filled in, the way the other
  // lists can (`?new=1&init.serialNo=…`): 补登记 on MDM 核对 brings what
  // the platform knows (device sync, 2026-10-15).
  const prefill: Record<string, unknown> = {};
  for (const [key, value] of params.entries())
    if (key.startsWith('init.')) prefill[key.slice('init.'.length)] = value;
  // `?new=1` opens the form whenever it appears (⌘K's quick create on this
  // very list too), and only for a reader who may create a device.
  const mayCreate = useCollectionPermissions('devices', ['create']).create;
  const [opened, setOpened] = useState(false);
  const creating = opened || (params.get('new') === '1' && Boolean(mayCreate));
  const clearPrefill = () => {
    const next = new URLSearchParams(params);
    next.delete('new');
    for (const key of [...next.keys()])
      if (key.startsWith('init.')) next.delete(key);
    setParams(next, { replace: true });
  };

  const renderField = (field: FieldDefinition, row: ItamRecord): ReactNode =>
    field.key === 'deviceNo' ? (
      <span className='font-medium'>{text(row.deviceNo)}</span>
    ) : field.key === 'status' ? (
      <DeviceStatusBadge status={row.status} />
    ) : isTreeReference(field) && row[field.key] ? (
      // The list keeps tree columns short: the device's own category,
      // department and place (2026-10-21; the top-level department and
      // site until then), the whole path on hover and on the detail page.
      <TreePath
        collection={field.reference!.collection}
        nodeId={row[field.key]}
        show='leaf'
      />
    ) : (
      <FieldValue field={field} value={row[field.key]} names={names} />
    );
  // The columns no field holds.
  const renderOwn = (key: string, row: ItamRecord): ReactNode => {
    // When a platform last heard from it, while one is connected.
    if (key === 'lastSyncAt' && row.lastSyncAt)
      return formatDate(row.lastSyncAt, true);
    // The holder with its kind's icon; the status column already says
    // whether it is an assignment or a loan. A reservation is not a
    // holder, so a reserved device reads as empty here. A place by its
    // own name, its whole path on hover (2026-10-21; its top-level site
    // until then, the same 上海总部 on most rows).
    if (key === 'assignee' && row.assigneeId)
      return (
        <DeviceRelation
          device={row}
          names={names}
          locationShow='leaf'
          dates={false}
        />
      );
    return <span className='text-muted-foreground'>—</span>;
  };
  const tableColumns = layout.map((column): DataTableColumn<ItamRecord> => ({
    key: column.key,
    header: column.header,
    className: column.key === 'lastSyncAt' ? 'tabular-nums' : undefined,
    render: (row) =>
      'field' in column
        ? renderField(column.field, row)
        : renderOwn(column.key, row),
  }));

  return (
    <Page fill={board}>
      <PageHeader
        title={t('devices.title')}
        description={t('devices.description')}
        total={list.data?.total}
        actions={
          <>
            {found || phone ? null : (
              <SegmentedControl
                value={board ? 'board' : 'table'}
                onChange={(next) =>
                  setParam({
                    layout: next === 'board' ? 'board' : undefined,
                    page: undefined,
                  })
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
            )}
            {/* The list's search and filters, one menu where the search
                button was (2026-11-03, as on NocoCRM's lists). */}
            <FieldFilterMenu
              fields={
                syncConnected || syncState
                  ? [...filterFields, SYNC_STATE_FIELD]
                  : filterFields
              }
              value={{
                modelId,
                status,
                categoryId,
                locationId,
                departmentId,
                syncState,
              }}
              keyword={{
                value: q,
                onChange: (value) => setParam({ q: value, page: undefined }),
                placeholder: t('common.searchIn', { list: t('devices.title') }),
              }}
              onChange={(key, next) =>
                setParam({ [key]: next, page: undefined })
              }
              onClear={() =>
                setParam({
                  ...Object.fromEntries(
                    NARROWING.map((key) => [key, undefined]),
                  ),
                  page: undefined,
                })
              }
            />
            <ImportExport
              collection='devices'
              fields={DEVICE_FIELDS}
              exportQuery={{
                q,
                // Exporting the devices Asset Steward found exports those devices.
                ids: found?.join(','),
                sort: listTable.query.sort,
                order: listTable.query.order,
                orderBy: listTable.query.orderBy,
                // A board shows every record, whatever the table is set to.
                conditions: !board ? listTable.query.conditions : undefined,
                ...Object.fromEntries(
                  Object.entries(filter).map(([key, value]) => [
                    `filter[${key}]`,
                    value,
                  ]),
                ),
              }}
              columns={columns.map((field) => field.key)}
            />
            {board ? null : listTable.settings}
            {/* MDM 核对 has no menu entry (it is empty until a platform
                is connected), so the device list leads to it while one is. */}
            {syncConnected ? <MdmReviewButton /> : null}
            {mayCreate ? (
              <Button onClick={() => setOpened(true)}>
                <Plus data-icon='inline-start' />
                {t('devices.new')}
              </Button>
            ) : null}
          </>
        }
      />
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
      {view ? (
        // A workbench link lands here with a view; show it so it can be cleared.
        <div className='flex items-center gap-2 text-sm'>
          <Badge variant='secondary'>
            {t(`devices.stats.${VIEW_LABELS[view] ?? view}`, {
              defaultValue: view,
            })}
          </Badge>
          {/* ui-component-exception: the inline Clear text action beside the active view badge */}
          <button
            type='button'
            className='text-muted-foreground underline-offset-4 hover:underline'
            onClick={() => setParam({ view: undefined, page: undefined })}
          >
            {t('common.clear')}
          </button>
        </div>
      ) : null}
      {board ? (
        <DeviceBoard
          filter={{
            view,
            status,
            modelId,
            categoryId,
            locationId,
            departmentId,
            syncState,
          }}
          q={q}
        />
      ) : (
        <ListTable
          columns={tableColumns}
          rows={list.data?.data}
          total={list.data?.total}
          table={listTable.table}
          loading={list.isFetching}
          error={list.error}
          // A search, a filter or the reader's default conditions narrow the
          // list; a workbench view is a list of its own (2026-10-30, the
          // template's list feedback).
          filtered={narrowed || listTable.conditioned}
          onClearFilters={
            narrowed
              ? () =>
                  setParam({
                    ...Object.fromEntries(
                      NARROWING.map((key) => [key, undefined]),
                    ),
                    page: undefined,
                  })
              : undefined
          }
          onRetry={() => void list.refetch()}
          rowPath={(row) => `/devices/${row.id}`}
          empty={<EmptyState title={t('devices.empty')} />}
        />
      )}

      <DeviceCreateDialog
        open={creating}
        onOpenChange={(open) => {
          setOpened(open);
          if (!open) clearPrefill();
        }}
        initial={prefill}
        onCreated={(created) => {
          // Back from the new device is the list, not its create form again.
          setOpened(false);
          clearPrefill();
          void navigate(`/devices/${created.id}`);
        }}
      />
    </Page>
  );
}

/**
 * MDM 核对 from the device list, while a platform is connected (2026-10-20):
 * outlined like the page's other tools, with how many of its to-dos wait —
 * differences, only in MDM, only in the register, as its own tabs count
 * them — in plain muted figures as the tabs' counts are (2026-10-20; a
 * tinted box, then amber, read heavy). What matters is said by the count,
 * not by a second filled button beside 创建设备.
 */
function MdmReviewButton(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const checks = useDeviceReview('checks');
  const unregistered = useDeviceReview('unregistered');
  const unmanaged = useDeviceReview('unmanaged');
  const parts = [checks.data, unregistered.data, unmanaged.data];
  const waiting = parts.every(Boolean)
    ? parts.reduce((sum, rows) => sum + (rows?.length ?? 0), 0)
    : undefined;
  return (
    <Button variant='outline' onClick={() => void navigate('/device-sync')}>
      <MonitorCheck data-icon='inline-start' />
      {t('deviceSync.review.title')}
      {waiting === undefined ? null : (
        <span className='text-sm text-muted-foreground tabular-nums'>
          {waiting}
        </span>
      )}
    </Button>
  );
}
