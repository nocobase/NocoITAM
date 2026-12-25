import { useTranslation } from '@nocobase/i18n/client';
import {
  ArrowLeftRight,
  Bookmark,
  BookmarkX,
  CheckCheck,
  Hammer,
  Handshake,
  EllipsisVertical,
  PowerOff,
  Recycle,
  Search,
  SearchX,
  Trash2,
  Undo2,
  UserPlus,
  Wrench,
} from 'lucide-react';
import {
  Fragment,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  Link,
  Outlet,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router';

import {
  AssignDialog,
  type AssignValues,
} from '@/components/itam/assign-dialog';
import { FieldValue } from '@/components/itam/cells';
import { ConfirmDialog } from '@/components/itam/confirm-dialog';
import { DeviceReturnDialog } from '@/components/itam/device-return-dialog';
import { DeleteDialog } from '@/components/itam/delete-dialog';
import {
  DetailPage,
  InfoCard,
  InfoSection,
  InfoRow,
} from '@/components/itam/detail-page';
import { FieldLabel } from '@/components/itam/field-label';
import { ExtendedFields } from '@/components/itam/extended-fields';
import { InlineField } from '@/components/itam/inline-field';
import { recordFailure } from '@/lib/itam/record-failure';
import {
  RecordUnavailable,
  StaleRecordNotice,
} from '@/components/itam/record-read';
import { RecordFormDialog } from '@/components/itam/record-form-dialog';
import { RepairCompleteButton } from '@/components/itam/repair-complete';
import { ReferenceSelect } from '@/components/itam/reference-select';
import { ReplacementDate, WarrantyDate } from '@/components/itam/warranty-date';
import { ChunkBoundary } from '#components/chunk-boundary';
import { lazyChunk } from '#lib/chunk-reload';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAiPageContext } from '@/lib/itam/ai-chat';
import { useAnnounce } from '@/lib/itam/announce';
import { DateField } from '@/components/itam/date-field';
import {
  apiErrorBody,
  masterDataPath,
  useDeleteImpact,
  useItamMutations,
  useItamRecord,
  useRelatedCounts,
  type ItamRecord,
} from '@/lib/itam/api';
import { templateOf } from '@/lib/itam/field-template';
import {
  DEVICES_PATH,
  useDeviceOperation,
  type DeviceOperation,
} from '@/lib/itam/device-api';
import {
  ASSIGNEE_TYPES,
  DEVICE_FIELDS,
  DEVICE_STATUSES,
  OPERATION_FROM,
  whenLent,
  type AssigneeType,
} from '@/lib/itam/devices';
import { attachmentCount, useAttachmentGroups } from '@/lib/itam/attachments';
import { useDeviceRelatedCount } from '@/lib/itam/holdings';
import { resolveFormField, type FieldDefinition } from '@/lib/itam/fields';
import {
  defaultLoanReturnDate,
  deviceLabel,
  errorMessage,
  text,
  todayIso,
} from '@/lib/itam/format';
import { REPAIRS_PATH } from '@/lib/itam/operations';
import { useCollectionPermissions } from '@/lib/itam/permissions';
import { useReferenceNames } from '@/lib/itam/references';
import { ManagedPlatforms } from '@/components/itam/managed-platforms';

import { RECORD_SUMMARIES } from '@/components/itam/record-summaries';
import { useDeviceDisposals } from '@/lib/itam/device-disposals';

// The repair and disposal dialogs, with the document reading they offer,
// load when one is opened rather than with every device page (2026-12-18).
const RepairCreateDialog = lazyChunk(() =>
  import('@/components/itam/repair-create-dialog').then((module) => ({
    default: module.RepairCreateDialog,
  })),
);
const DisposalCreateDialog = lazyChunk(() =>
  import('../disposals/create-dialog.js').then((module) => ({
    default: module.DisposalCreateDialog,
  })),
);

type DialogKind =
  | 'assign'
  | 'loan'
  | 'transfer'
  | 'return'
  | 'reserve'
  | 'unreserve'
  | 'restore'
  | 'reactivate'
  | 'requestDisposal'
  | 'createRepair'
  | 'markLost'
  | 'retire'
  | 'correctStatus'
  | 'delete';

/** 归属 with what a leased or borrowed device says besides. */
const LENDING_FORM = DEVICE_FIELDS.filter((field) =>
  ['ownership', 'lenderVendorId', 'returnDueDate'].includes(field.key),
);

/** The dialogs another page may open here through `?do=`. */
const LINKED_DIALOGS = [
  'assign',
  'transfer',
  'restore',
  'markLost',
  'correctStatus',
] as const;

/** One page a device: a dialog left open, or its error, is not the next's. */
export default function DeviceDetailPage(): ReactElement {
  const { id = '' } = useParams();
  return <DeviceDetail key={id} id={id} />;
}

function DeviceDetail({ id }: { readonly id: string }): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const device = useItamRecord<ItamRecord>(DEVICES_PATH, id);
  const attachments = useAttachmentGroups('devices', id);
  const relatedCount = useDeviceRelatedCount(id);
  const [repairCount, openRepairCount] = useRelatedCounts([
    { path: REPAIRS_PATH, query: { filter: { deviceId: id } } },
    // One repair in progress at a time: a second one is not offered.
    {
      path: REPAIRS_PATH,
      query: { filter: { deviceId: id, result: 'inProgress' } },
    },
  ]);
  const repairPermissions = useCollectionPermissions('repairs', ['create']);
  const category = useItamRecord<ItamRecord>(
    masterDataPath('categories'),
    device.data?.categoryId as string | undefined,
  );
  const mutations = useItamMutations<ItamRecord>(DEVICES_PATH);
  const operation = useDeviceOperation();
  const announce = useAnnounce();
  const disposalPermissions = useCollectionPermissions('disposals', [
    'create',
    'read',
  ]);
  // Every disposal the device was on, for the 报废单 tab count.
  const disposalList = useDeviceDisposals(
    id,
    Boolean(disposalPermissions.read),
  );
  const permissions = useCollectionPermissions('devices', [
    'update',
    'delete',
    'assign',
    'return',
    'transfer',
    'loan',
    'reserve',
    'correctStatus',
  ]);
  const [dialog, setDialog] = useState<DialogKind>();
  // A repair Asset Steward advised against, opened as a disposal instead
  // (2026-10-20): its fault and the reason it is not worth repairing.
  const [disposalInitial, setDisposalInitial] = useState<
    { readonly reason: string; readonly description: string } | undefined
  >();
  // The person a platform says has the device, offered by MDM's
  // 分配给 / 调拨给 (device sync, 2026-10-15).
  const [suggested, setSuggested] = useState<string>();
  /** The 归属 picked that asks for a lender and a return date. */
  const [lending, setLending] = useState<string>();
  // MDM 核对 settles a difference here (2026-10-21): `?do=` names the
  // dialog to open and `&to=` the person the platform reports, read once
  // the device is loaded and then dropped from the address.
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('do');
  const loaded = Boolean(device.data);
  const [opened, setOpened] = useState<string | null>(null);
  if (requested && loaded && opened !== requested) {
    setOpened(requested);
    if ((LINKED_DIALOGS as readonly string[]).includes(requested)) {
      setSuggested(searchParams.get('to') ?? undefined);
      setDialog(requested as DialogKind);
    }
  } else if (!requested && opened) setOpened(null);
  useEffect(() => {
    if (!requested || !loaded) return;
    setSearchParams(
      (current) => {
        current.delete('do');
        current.delete('to');
        return current;
      },
      { replace: true },
    );
  }, [requested, loaded, setSearchParams]);
  const impact = useDeleteImpact(
    DEVICES_PATH,
    dialog === 'delete' ? id : undefined,
  );

  const data = device.data;
  // The device, offered to the assistant: its chip sits in the chat's
  // composer, and the ask box at the bottom of the page asks about it
  // (2026-10-16, after NocoCRM's).
  useAiPageContext(
    data
      ? {
          kind: 'devices',
          id,
          label:
            [text(data.deviceNo), text(data.name)]
              .filter(Boolean)
              .join(' / ') || id,
        }
      : null,
  );
  // The summary items lead 基本信息 instead of a strip of their own
  // (2026-10-16): 状态, the disposal that counts, then who holds the
  // device (分配给 / 借给 / 预留给), all above 负责人. Its hooks run on
  // every render, so it sits with the other hooks, above the early returns.
  const leading = RECORD_SUMMARIES.devices.items(data ?? { id }, t);
  const referenceRequests = useMemo(
    () => [
      ...DEVICE_FIELDS.filter(
        (field) => field.type === 'reference' && field.reference,
      ).map((field) => ({
        collection: field.reference!.collection,
        ids: [data?.[field.key] as string | null],
      })),
      {
        collection: 'people',
        ids: [
          data?.assigneeType === 'person' ? (data.assigneeId as string) : null,
          data?.reservedForType === 'person'
            ? (data.reservedForId as string)
            : null,
        ],
      },
      {
        collection: 'locations',
        ids: [
          data?.assigneeType === 'location'
            ? (data.assigneeId as string)
            : null,
          data?.reservedForType === 'location'
            ? (data.reservedForId as string)
            : null,
        ],
      },
      {
        collection: 'devices',
        ids: [
          data?.assigneeType === 'device' ? (data.assigneeId as string) : null,
          data?.reservedForType === 'device'
            ? (data.reservedForId as string)
            : null,
        ],
      },
      { collection: 'users', ids: [data?.ownerId as string | null] },
    ],
    [data],
  );
  const names = useReferenceNames(referenceRequests);

  // Pending, not only loading: a read waiting for the network is no missing
  // record.
  if (device.isPending) {
    return (
      <section className='mx-auto w-full max-w-7xl space-y-4 p-6'>
        <Skeleton className='h-8 w-1/3' />
        <Skeleton className='h-24 w-full' />
      </section>
    );
  }
  const failure = recordFailure(device);
  if (failure || !data) {
    return (
      <RecordUnavailable
        failure={failure ?? 'notFound'}
        query={device}
        onBack={() => void navigate('/devices')}
      />
    );
  }

  const status = text(data.status);
  const disposed = status === 'disposed';
  const editable = !disposed && Boolean(permissions.update);
  /** Closes the open dialog with what it was told: the next starts clean. */
  const closeDialog = () => {
    setDialog(undefined);
    operation.reset();
  };
  const run = async (op: DeviceOperation, body?: Record<string, unknown>) => {
    // Who held it, read before the return clears it: if they have left, the
    // toast says how much of their handover is left.
    const holder =
      text(data.assigneeType) === 'person' ? text(data.assigneeId) : '';
    await operation.mutateAsync({ id, operation: op, body });
    setDialog(undefined);
    setSuggested(undefined);
    operation.reset();
    if (op === 'return')
      await announce(
        t('people.recovery.toast.returned', {
          label: [text(data.deviceNo), text(data.name)]
            .filter(Boolean)
            .join(' / '),
        }),
        [holder],
      );
  };

  // The extended fields, by key, for the change log's labels.
  const fullTemplate = templateOf(category.data?.fieldTemplate);
  const groups = new Map<string, FieldDefinition[]>();
  for (const field of DEVICE_FIELDS) {
    // The name is the title; `detail: false` fields live in the title or
    // the summary strip (the record drawer skips them the same way).
    if (field.key === 'name' || field.detail === false) continue;
    // 负责人 is the first row of 基本信息 (2026-10-05): who answers for the
    // device is read before what it is, and handed over in place.
    if (field.key === 'ownerId') {
      groups.set('groups.basic', [
        ...(groups.get('groups.basic') ?? []),
        { ...field, group: 'groups.basic', detailOrder: -1000 },
      ]);
      continue;
    }
    const group = field.group ?? 'groups.basic';
    groups.set(group, [...(groups.get(group) ?? []), field]);
  }

  const saveFields = async (input: Record<string, unknown>) => {
    try {
      await mutations.update.mutateAsync({ id, input });
    } catch (error) {
      throw new Error(apiErrorBody(error)?.message ?? errorMessage(error), {
        cause: error,
      });
    }
  };
  const saveField = async (field: string, value: unknown) => {
    try {
      await mutations.update.mutateAsync({ id, input: { [field]: value } });
    } catch (error) {
      throw new Error(apiErrorBody(error)?.message ?? errorMessage(error), {
        cause: error,
      });
    }
  };

  // Leased and borrowed say who lent the device and when it goes back: the
  // three are saved together, from a form (2026-12-25).
  const askLending = (ownership: unknown) => {
    mutations.update.reset();
    setLending(text(ownership));
    return Promise.resolve();
  };

  const renderActions = () => {
    const actionButtons: ReactNode[] = [];
    const push = (
      key: string,
      allowed: boolean | undefined,
      icon: ReactNode,
      label: string,
      onClick: () => void,
      variant: 'default' | 'outline' = 'outline',
    ) => {
      if (!allowed) return;
      actionButtons.push(
        <Button key={key} variant={variant} onClick={onClick}>
          {icon}
          {label}
        </Button>,
      );
    };
    if (status === 'inStock') {
      push(
        'assign',
        permissions.assign,
        <UserPlus data-icon='inline-start' />,
        t('deviceActions.assign.title'),
        () => setDialog('assign'),
        'default',
      );
      push(
        'loan',
        permissions.loan,
        <Handshake data-icon='inline-start' />,
        t('deviceActions.loan.title'),
        () => setDialog('loan'),
      );
      if (data.reservedForId) {
        push(
          'unreserve',
          permissions.reserve,
          <BookmarkX data-icon='inline-start' />,
          t('deviceActions.unreserve.title'),
          () => setDialog('unreserve'),
        );
      } else {
        push(
          'reserve',
          permissions.reserve,
          <Bookmark data-icon='inline-start' />,
          t('deviceActions.reserve.title'),
          () => setDialog('reserve'),
        );
      }
    }
    if (status === 'inRepair') {
      // The open repair record drives the device out of repair.
      actionButtons.push(
        <RepairCompleteButton key='repairDone' deviceId={id} />,
      );
    }
    if (status === 'inUse' || status === 'onLoan') {
      push(
        'return',
        permissions.return,
        // The same icon as every other "take it back": stock, seats and the
        // leaver's recovery all use it.
        <Undo2 data-icon='inline-start' />,
        t('deviceActions.return.title'),
        () => setDialog('return'),
        'default',
      );
    }
    if (status === 'inUse') {
      push(
        'transfer',
        permissions.transfer,
        <ArrowLeftRight data-icon='inline-start' />,
        t('deviceActions.transfer.title'),
        () => setDialog('transfer'),
      );
    }
    if (status === 'lost') {
      push(
        'restore',
        permissions.update,
        <Search data-icon='inline-start' />,
        t('deviceActions.restore.title'),
        () => setDialog('restore'),
        'default',
      );
    }
    if (status === 'retired') {
      push(
        'reactivate',
        permissions.update,
        <CheckCheck data-icon='inline-start' />,
        t('deviceActions.reactivate.title'),
        () => setDialog('reactivate'),
        'default',
      );
    }
    return actionButtons;
  };

  const tabs = [
    { key: 'history', label: t('tabs.history'), to: 'history' },
    {
      key: 'attachments',
      label: t('tabs.attachments'),
      to: 'attachments',
      count: attachmentCount(attachments.data),
    },
    {
      key: 'related',
      label: t('tabs.relatedAssets'),
      to: 'related',
      count: relatedCount,
    },
    {
      key: 'documents',
      label: t('tabs.documents'),
      to: 'documents',
      // The order it came in on, its repairs and its disposals; a list the
      // reader may not see counts as none.
      count:
        data && repairCount !== undefined
          ? (data.purchaseOrderId ? 1 : 0) +
            repairCount +
            (disposalList.data?.length ?? 0)
          : undefined,
    },
  ];

  // The more menu shows when it holds anything (repair and disposal are
  // other collections' grants), and only what it holds.
  const mayCreateRepair =
    repairPermissions.create &&
    (OPERATION_FROM.createRepair as readonly string[]).includes(status) &&
    openRepairCount === 0;
  const mayRequestDisposal =
    disposalPermissions.create && status !== 'pendingDisposal';
  const mayMarkLost =
    permissions.update &&
    ['inUse', 'onLoan', 'inStock', 'retired'].includes(status);
  const mayRetire = permissions.update && status === 'inStock';
  const moreItems = [
    mayCreateRepair,
    mayRequestDisposal,
    mayMarkLost,
    mayRetire,
    permissions.correctStatus,
    permissions.delete,
  ];

  const renderMoreActions = () => {
    if (disposed || !moreItems.some(Boolean)) return null;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant='outline'
              size='icon'
              aria-label={t('common.more')}
            />
          }
        >
          <EllipsisVertical />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          {/* Repair / disposal open their forms with this device
                      filled in. */}
          {mayCreateRepair ? (
            <DropdownMenuItem onClick={() => setDialog('createRepair')}>
              <Hammer />
              {t('repairs.new')}
            </DropdownMenuItem>
          ) : null}
          {mayRequestDisposal ? (
            <DropdownMenuItem onClick={() => setDialog('requestDisposal')}>
              <Recycle />
              {t('deviceActions.requestDisposal')}
            </DropdownMenuItem>
          ) : null}
          {mayMarkLost ? (
            <DropdownMenuItem onClick={() => setDialog('markLost')}>
              <SearchX />
              {t('deviceActions.markLost.title')}
            </DropdownMenuItem>
          ) : null}
          {mayRetire ? (
            <DropdownMenuItem onClick={() => setDialog('retire')}>
              <PowerOff />
              {t('deviceActions.retire.title')}
            </DropdownMenuItem>
          ) : null}
          {permissions.correctStatus ? (
            <DropdownMenuItem onClick={() => setDialog('correctStatus')}>
              <Wrench />
              {t('deviceActions.correctStatus.title')}
            </DropdownMenuItem>
          ) : null}
          {permissions.delete ? (
            <>
              {moreItems.slice(0, -1).some(Boolean) ? (
                <DropdownMenuSeparator />
              ) : null}
              <DropdownMenuItem
                variant='destructive'
                onClick={() => setDialog('delete')}
              >
                <Trash2 />
                {t('actions.deleteObject', {
                  object: t('devices.object'),
                })}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };
  const renderDetail = () => (
    <DetailPage
      layout='narrow'
      backTo='/devices'
      notice={<StaleRecordNotice query={device} />}
      breadcrumb={
        // Only the way back to the list; category, model and serial are
        // in the information column.
        <Link to='/devices' className='underline-offset-4 hover:underline'>
          {t('devices.title')}
        </Link>
      }
      title={text(data.name)}
      // The number reads under the breadcrumb, like other numbered records.
      subtitle={text(data.deviceNo)}
      titleEdit={{
        // "编号 / 名称", like a model's "制造商 / 名称".
        value: text(data.name),
        editable,
        onSave: (value) => saveField('name', value),
      }}
      actions={
        <>
          {renderActions()}
          {renderMoreActions()}
        </>
      }
      info={
        <InfoCard>
          {[...groups.entries()].map(([group, fields], index) => (
            <Fragment key={group}>
              {/* What the device management platforms report, before
                    the system fields (device sync, 2026-10-14). */}
              {group === 'groups.system' && id ? (
                <ManagedPlatforms
                  deviceId={id}
                  status={data?.status as string | undefined}
                  actions={{
                    editable,
                    onAssign: (personId) => {
                      setSuggested(personId);
                      setDialog('assign');
                    },
                    onTransfer: (personId) => {
                      setSuggested(personId);
                      setDialog('transfer');
                    },
                    onRestore: () => setDialog('restore'),
                  }}
                />
              ) : null}
              <InfoSection title={t(group)}>
                {group === 'groups.basic'
                  ? leading.map((item) => (
                      <InfoRow key={item.key} label={item.label}>
                        {item.value}
                      </InfoRow>
                    ))
                  : null}
                {fields
                  .filter((field) => field.visibleWhen?.(data) ?? true)
                  .toSorted(
                    (a, b) => (a.detailOrder ?? 0) - (b.detailOrder ?? 0),
                  )
                  .map((field) => (
                    <InfoRow
                      key={field.key}
                      label={
                        <FieldLabel
                          label={t(field.label)}
                          hint={
                            field.readonlyHint &&
                            (field.form === false || field.readonlyWhen?.(data))
                              ? field.readonlyHint
                              : undefined
                          }
                        />
                      }
                    >
                      <InlineField
                        field={resolveFormField(field, data)}
                        value={
                          field.currencyField
                            ? {
                                amount: data[field.key],
                                currency: data[field.currencyField],
                              }
                            : data[field.key]
                        }
                        editable={
                          editable &&
                          field.form !== false &&
                          !field.readonlyWhen?.(data)
                        }
                        recordId={id}
                        display={
                          <span className='inline-flex flex-wrap items-baseline gap-x-3'>
                            {field.key === 'warrantyEndDate' ? (
                              <WarrantyDate value={data.warrantyEndDate} />
                            ) : field.key === 'plannedReplacementDate' ? (
                              <ReplacementDate
                                value={data.plannedReplacementDate}
                              />
                            ) : (
                              <FieldValue
                                field={field}
                                value={data[field.key]}
                                names={names}
                                currency={text(data.currency)}
                                plainEnums
                              />
                            )}
                          </span>
                        }
                        onSave={(value) =>
                          field.currencyField
                            ? saveFields({
                                [field.key]: (value as { amount?: unknown })
                                  .amount,
                                [field.currencyField]: (
                                  value as { currency?: unknown }
                                ).currency,
                              })
                            : field.key === 'ownership' &&
                                whenLent({ ownership: value }) &&
                                !(data.lenderVendorId && data.returnDueDate)
                              ? askLending(value)
                              : saveField(field.key, value)
                        }
                      />
                    </InfoRow>
                  ))}
              </InfoSection>
              {/* A category's extended fields belong with the basics. */}
              {index === 0 ? (
                <ExtendedFields
                  record={data}
                  editable={editable}
                  onSave={(next) => saveField('attributes', next)}
                />
              ) : null}
            </Fragment>
          ))}
        </InfoCard>
      }
      tabs={tabs}
    >
      <Outlet
        context={{
          // The category's extended-field labels, for the change log.
          keyLabels: Object.fromEntries(
            fullTemplate.map((entry) => [entry.key, entry.label]),
          ),
        }}
      />
    </DetailPage>
  );

  const renderAssignment = () =>
    dialog === 'assign' || dialog === 'loan' || dialog === 'transfer' ? (
      <AssignDialog
        open
        mode={dialog}
        excludeDeviceId={id}
        // A reserved device is meant for its reservation's target.
        initialTarget={
          suggested
            ? { type: 'person', id: suggested }
            : dialog !== 'transfer' &&
                typeof data.reservedForType === 'string' &&
                typeof data.reservedForId === 'string' &&
                (dialog === 'assign' || data.reservedForType === 'person')
              ? {
                  type: data.reservedForType as AssigneeType,
                  id: data.reservedForId,
                }
              : undefined
        }
        // A reservation locks the dialog to its target; cancelling it
        // from here frees the picker without leaving the dialog.
        lockedTarget={
          dialog !== 'transfer' &&
          typeof data.reservedForType === 'string' &&
          typeof data.reservedForId === 'string'
            ? {
                type: data.reservedForType as AssigneeType,
                id: data.reservedForId,
                until: data.reservedUntil,
              }
            : undefined
        }
        onUnlock={async () => {
          await operation.mutateAsync({ id, operation: 'unreserve' });
          operation.reset();
        }}
        onOpenChange={(open) => {
          if (open) return;
          closeDialog();
          setSuggested(undefined);
        }}
        submitting={operation.isPending}
        error={operation.error}
        onSubmit={(values: AssignValues) => run(dialog, { ...values })}
      />
    ) : null;

  const renderDeletion = () => (
    <DeleteDialog
      open={dialog === 'delete'}
      onOpenChange={(open) => {
        if (!open) {
          setDialog(undefined);
          mutations.remove.reset();
        }
      }}
      objectLabel={t('devices.object')}
      recordName={deviceLabel(data)}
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
        t(`references.${name}`, { defaultValue: name })
      }
      onConfirm={() => {
        void mutations.remove.mutateAsync(id).then(() => navigate('/devices'));
      }}
    />
  );

  return (
    <>
      {renderDetail()}

      {renderAssignment()}
      {lending ? (
        <RecordFormDialog
          open
          onOpenChange={(open) => {
            if (!open) setLending(undefined);
          }}
          title={t('fields.ownership')}
          fields={LENDING_FORM}
          initial={{
            ownership: lending,
            lenderVendorId: data.lenderVendorId,
            returnDueDate: data.returnDueDate,
          }}
          recordId={id}
          submitting={mutations.update.isPending}
          error={mutations.update.error}
          onSubmit={async (values) => {
            // The form sends what changed in it, which leaves out the
            // ownership picked before it opened.
            await mutations.update.mutateAsync({
              id,
              input: { ownership: lending, ...values },
            });
            setLending(undefined);
          }}
        />
      ) : null}
      {dialog === 'return' ? (
        <DeviceReturnDialog
          currentLocationId={text(data.locationId) || null}
          busy={operation.isPending}
          error={operation.error}
          onClose={closeDialog}
          onConfirm={(body) => void run('return', body)}
        />
      ) : null}
      {dialog === 'reserve' ? (
        <ReserveDialog
          excludeDeviceId={id}
          busy={operation.isPending}
          error={operation.error}
          onClose={closeDialog}
          onConfirm={(body) => void run('reserve', body)}
        />
      ) : null}
      {dialog === 'unreserve' ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && closeDialog()}
          title={t('deviceActions.unreserve.title')}
          description={t('deviceActions.unreserve.description', {
            name:
              (data.reservedForType === 'person'
                ? names.people
                : data.reservedForType === 'location'
                  ? names.locations
                  : names.devices
              )?.get(text(data.reservedForId)) ?? '…',
          })}
          busy={operation.isPending}
          error={operation.error}
          confirmLabel={t('deviceActions.unreserve.confirm')}
          onConfirm={() => void run('unreserve')}
        />
      ) : null}
      {dialog === 'restore' ||
      dialog === 'reactivate' ||
      dialog === 'retire' ? (
        // Plain state changes: confirm, no explanation needed.
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && closeDialog()}
          title={t(`deviceActions.${dialog}.title`)}
          description={t(`deviceActions.${dialog}.description`)}
          busy={operation.isPending}
          error={operation.error}
          confirmLabel={t(`deviceActions.${dialog}.title`)}
          onConfirm={() => void run(dialog)}
        />
      ) : null}
      {dialog === 'createRepair' ? (
        <ChunkBoundary>
          <Suspense fallback={null}>
            <RepairCreateDialog
              deviceId={id}
              open
              onOpenChange={(open) => {
                if (!open) setDialog(undefined);
              }}
              onReplace={
                disposalPermissions.create
                  ? ({ description }) => {
                      setDisposalInitial({
                        reason: 'uneconomicalRepair',
                        description,
                      });
                      setDialog('requestDisposal');
                    }
                  : undefined
              }
            />
          </Suspense>
        </ChunkBoundary>
      ) : null}
      {dialog === 'requestDisposal' ? (
        <ChunkBoundary>
          <Suspense fallback={null}>
            <DisposalCreateDialog
              open
              onOpenChange={(open) => {
                if (!open) {
                  setDialog(undefined);
                  setDisposalInitial(undefined);
                }
              }}
              deviceIds={[id]}
              initial={disposalInitial}
              onCreated={(created) => {
                setDialog(undefined);
                void navigate(`/disposals/${created.id}`);
              }}
            />
          </Suspense>
        </ChunkBoundary>
      ) : null}
      {dialog === 'markLost' ? (
        <NotesDialog
          busy={operation.isPending}
          error={operation.error}
          onClose={closeDialog}
          onConfirm={(notes) => void run('mark-lost', { notes })}
        />
      ) : null}
      {dialog === 'correctStatus' ? (
        <CorrectStatusDialog
          current={status}
          busy={operation.isPending}
          error={operation.error}
          onClose={closeDialog}
          onConfirm={(body) => void run('correct-status', body)}
        />
      ) : null}
      {renderDeletion()}
    </>
  );
}

function ReserveDialog({
  excludeDeviceId,
  busy,
  error,
  onClose,
  onConfirm,
}: {
  readonly excludeDeviceId: string;
  readonly busy: boolean;
  readonly error: unknown;
  readonly onClose: () => void;
  readonly onConfirm: (body: Record<string, unknown>) => void;
}): ReactElement {
  const { t } = useTranslation();
  // Reserved for whoever it will be assigned to — the same three targets
  // as the assign dialog.
  const [targetType, setTargetType] = useState<AssigneeType>('person');
  const [targetId, setTargetId] = useState<string | null>(null);
  // Two weeks out, like a loan's return date; the user may change it.
  const [until, setUntil] = useState(() => defaultLoanReturnDate());
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('deviceActions.reserve.title')}
      description={t('deviceActions.reserve.description')}
      busy={busy}
      error={error}
      disabled={!targetId || !until || until < todayIso()}
      confirmLabel={t('deviceActions.reserve.confirm')}
      onConfirm={() =>
        onConfirm({
          reservedForType: targetType,
          reservedForId: targetId,
          reservedUntil: until,
        })
      }
    >
      <Tabs
        value={targetType}
        onValueChange={(value) => {
          setTargetType(value as AssigneeType);
          setTargetId(null);
        }}
      >
        <TabsList>
          {ASSIGNEE_TYPES.map((type) => (
            <TabsTrigger key={type} value={type}>
              {t(`enums.assigneeType.${type}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className='grid gap-1.5'>
        <Label htmlFor='reserve-target'>
          {t(`enums.assigneeType.${targetType}`)}
        </Label>
        <ReferenceSelect
          id='reserve-target'
          reference={{
            collection:
              targetType === 'person'
                ? 'people'
                : targetType === 'location'
                  ? 'locations'
                  : 'devices',
            ...(targetType === 'person'
              ? { filter: { 'employmentStatus:ne': 'left' } }
              : {}),
          }}
          value={targetId}
          onChange={setTargetId}
          excludeId={excludeDeviceId}
        />
      </div>
      <div className='grid gap-1.5'>
        <Label htmlFor='reserve-until'>{t('fields.reservedUntil')}</Label>
        <DateField
          id='reserve-until'
          min={todayIso()}
          value={until}
          onChange={(next) => setUntil(next ?? '')}
        />
      </div>
    </ConfirmDialog>
  );
}

function NotesDialog({
  busy,
  error,
  onClose,
  onConfirm,
}: {
  readonly busy: boolean;
  readonly error: unknown;
  readonly onClose: () => void;
  readonly onConfirm: (notes: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const [notes, setNotes] = useState('');
  // Required, as the server requires it (2026-10-22): an empty one came
  // back as a bare 输入无效 that stayed while the reader typed.
  const [tried, setTried] = useState(false);
  const missing = tried && !notes.trim();
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('deviceActions.markLost.title')}
      description={t('deviceActions.markLost.description')}
      busy={busy}
      error={error}
      destructive
      confirmLabel={t('deviceActions.markLost.confirm')}
      onConfirm={() => {
        setTried(true);
        if (notes.trim()) onConfirm(notes);
      }}
    >
      <div className='grid gap-1.5'>
        <Label htmlFor='notes-dialog'>
          {t('deviceActions.markLost.notes')}{' '}
          <span className='text-destructive'>*</span>
        </Label>
        <Textarea
          id='notes-dialog'
          rows={3}
          value={notes}
          placeholder={t('deviceActions.markLost.notesPlaceholder')}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? 'notes-dialog-error' : undefined}
          onChange={(event) => setNotes(event.target.value)}
        />
        {missing ? (
          <p id='notes-dialog-error' className='text-sm text-destructive'>
            {t('deviceActions.markLost.notesRequired')}
          </p>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}

function CorrectStatusDialog({
  current,
  busy,
  error,
  onClose,
  onConfirm,
}: {
  readonly current: string;
  readonly busy: boolean;
  readonly error: unknown;
  readonly onClose: () => void;
  readonly onConfirm: (body: Record<string, unknown>) => void;
}): ReactElement {
  const { t } = useTranslation();
  const [status, setStatus] = useState<string>(current);
  const [reason, setReason] = useState('');
  const items = DEVICE_STATUSES.filter((value) => value !== 'disposed').map(
    (value) => ({ value, label: t(`enums.deviceStatus.${value}`) }),
  );
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('deviceActions.correctStatus.title')}
      description={t('deviceActions.correctStatus.description')}
      busy={busy}
      error={error}
      disabled={!reason.trim() || status === current}
      confirmLabel={t('deviceActions.correctStatus.confirm')}
      onConfirm={() => onConfirm({ status, reason })}
    >
      <div className='grid gap-1.5'>
        <Label htmlFor='correct-status'>{t('fields.status')}</Label>
        <Select
          items={items}
          value={status}
          onValueChange={(value) => setStatus(String(value))}
        >
          <SelectTrigger id='correct-status' className='w-full'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className='grid gap-1.5'>
        <Label htmlFor='correct-reason'>
          {t('deviceActions.correctStatus.reason')}{' '}
          <span className='text-destructive'>*</span>
        </Label>
        <Textarea
          id='correct-reason'
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
    </ConfirmDialog>
  );
}

/** The create form of another domain: its field definitions in create order. */
