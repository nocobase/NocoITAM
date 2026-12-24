import { useTranslation } from '@nocobase/i18n/client';
import { useMemo, type ReactElement } from 'react';

import type { DataTableColumn } from './data-table.js';

import { useItamList, type ItamRecord } from '@/lib/itam/api';
import { DEVICES_PATH } from '@/lib/itam/device-api';
import { holderCollection } from '@/lib/itam/devices';
import { deviceLabel, formatDate, text } from '@/lib/itam/format';
import { useServerPage } from '@/lib/itam/paging';
import { useOpenRecord } from '@/lib/itam/record-drawer';
import { useReferenceNames } from '@/lib/itam/references';

import { FieldValue } from './cells.js';
import { DataTable } from './data-table.js';
import { DeviceRelation } from './device-relation.js';
import { EmptyState } from './empty-state.js';
import { DeviceStatusBadge } from './status-badge.js';
import { TreePath } from './tree-path.js';

/** A compact device list embedded in a related-record tab. */
export function DeviceListEmbed({
  filter,
  // Inside a record's tab the list is a plain "none yet", not a filter miss.
  emptyKey = 'devices.noneInTab',
  leading = [],
  omit = [],
  show = [],
}: {
  readonly filter: Readonly<
    Record<string, string | readonly string[] | undefined>
  >;
  readonly emptyKey?: string;
  /** Columns before the device's own, e.g. a model's 资产 tab's type. */
  readonly leading?: readonly DataTableColumn<ItamRecord>[];
  /** Columns every row shares here, e.g. the model on a model's own tab. */
  readonly omit?: readonly string[];
  /**
   * Columns most tabs leave out: the serial number, who holds it, and the
   * number and name apart (`noAndName`) rather than in one cell, and the
   * department or location (a parent's tab lists its sub-nodes' too).
   */
  readonly show?: readonly (
    'serialNo' | 'assignee' | 'noAndName' | 'department' | 'location'
  )[];
}): ReactElement {
  const { t } = useTranslation();
  const openRecord = useOpenRecord();
  const paging = useServerPage(JSON.stringify(filter));
  const list = useItamList<ItamRecord>(DEVICES_PATH, {
    page: paging.page,
    pageSize: paging.pageSize,
    sort: 'deviceNo',
    filter,
  });
  const rows = useMemo(() => list.data?.data ?? [], [list.data]);
  const names = useReferenceNames(
    useMemo(
      () => [
        { collection: 'models', ids: rows.map((row) => row.modelId as string) },
        // The holders, for the 去向 column; a device holds a component.
        ...['people', 'locations', 'devices'].map((collection) => ({
          collection,
          ids: rows
            .filter(
              (row) =>
                row.assigneeId &&
                holderCollection(row.assigneeType) === collection,
            )
            .map((row) => text(row.assigneeId)),
        })),
      ],
      [rows],
    ),
  );
  return (
    <DataTable
      columns={(
        [
          ...leading,
          // 编号 / 名称 in one cell, the way a device is named everywhere; or
          // a column each, as the device list has them.
          ...(show.includes('noAndName')
            ? [
                {
                  key: 'deviceNo',
                  header: t('fields.deviceNo'),
                  className: 'w-px whitespace-nowrap',
                  render: (row: ItamRecord) => (
                    <span className='font-medium'>{text(row.deviceNo)}</span>
                  ),
                },
                {
                  key: 'name',
                  header: t('fields.name'),
                  render: (row: ItamRecord) => text(row.name) || '—',
                },
              ]
            : [
                {
                  key: 'device',
                  header: t('devices.noAndName'),
                  render: (row: ItamRecord) => (
                    <span className='font-medium'>{deviceLabel(row)}</span>
                  ),
                },
              ]),
          // Its own node, not the path: the tab names the parent.
          ...(
            [
              [
                'department',
                'departmentId',
                'departments',
                'fields.department',
              ],
              ['location', 'locationId', 'locations', 'fields.location'],
            ] as const
          )
            .filter(([option]) => show.includes(option))
            .map(([, key, collection, label]) => ({
              key,
              header: t(label),
              className: 'w-px whitespace-nowrap',
              render: (row: ItamRecord) =>
                row[key] ? (
                  <TreePath
                    collection={collection}
                    nodeId={row[key]}
                    show='leaf'
                  />
                ) : (
                  '—'
                ),
            })),
          {
            key: 'modelId',
            header: t('fields.model'),
            className: 'w-px whitespace-nowrap',
            render: (row) => (
              <FieldValue
                field={{
                  key: 'modelId',
                  label: 'fields.model',
                  type: 'reference',
                  reference: { collection: 'models' },
                }}
                value={row.modelId}
                names={names}
              />
            ),
          },
          {
            key: 'categoryId',
            header: t('fields.category'),
            className: 'w-px whitespace-nowrap',
            // The device's own category, not its path; the detail page has
            // the full path.
            render: (row) =>
              row.categoryId ? (
                <TreePath
                  collection='categories'
                  nodeId={row.categoryId}
                  show='leaf'
                />
              ) : (
                '—'
              ),
          },
          // Just before the status (2026-10-21), so it follows the name on a
          // model's tab, which leaves out the model and category.
          ...(show.includes('serialNo')
            ? [
                {
                  key: 'serialNo',
                  header: t('fields.serialNo'),
                  className: 'w-px whitespace-nowrap',
                  render: (row: ItamRecord) => text(row.serialNo) || '—',
                },
              ]
            : []),
          {
            key: 'status',
            header: t('fields.status'),
            className: 'w-px whitespace-nowrap',
            render: (row) => <DeviceStatusBadge status={row.status} />,
          },
          ...(show.includes('assignee')
            ? [
                {
                  key: 'assignee',
                  header: t('devices.holding'),
                  className: 'whitespace-nowrap',
                  // The holder with its kind's icon, no date; a place by its
                  // own name (2026-10-21), not its top-level site, which
                  // read as the same on every row of a location's tab.
                  render: (row: ItamRecord) =>
                    row.assigneeId ? (
                      <DeviceRelation
                        device={row}
                        names={names}
                        locationShow='leaf'
                        dates={false}
                      />
                    ) : (
                      <span className='text-muted-foreground'>—</span>
                    ),
                },
              ]
            : []),
          {
            key: 'assignedAt',
            header: t('fields.assignedAt'),
            className: 'w-px whitespace-nowrap',
            render: (row) => formatDate(row.assignedAt),
          },
        ] satisfies DataTableColumn<ItamRecord>[]
      ).filter((column) => !omit.includes(column.key))}
      rows={list.data?.data}
      loading={list.isFetching}
      error={list.error}
      onRetry={() => void list.refetch()}
      onRowClick={(row) => openRecord(`/devices/${row.id}`)}
      empty={<EmptyState title={t(emptyKey)} />}
      pagination={{
        page: paging.page,
        pageSize: paging.pageSize,
        total: list.data?.total ?? 0,
        onPageChange: paging.setPage,
      }}
    />
  );
}
