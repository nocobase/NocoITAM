import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useQueryClient } from '@tanstack/react-query';
import {
  BookOpenText,
  CircleAlert,
  Cloud,
  ExternalLink,
  GitCompareArrows,
  type LucideIcon,
  Info,
  EllipsisVertical,
  Settings2,
  Sparkles,
} from 'lucide-react';
import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Link, useSearchParams } from 'react-router';

import { DeviceSyncFollowUpBlock } from '@/components/itam/ai/device-sync-run';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  useAskFollowUp,
  useInbox,
  type FollowUpAdvice,
} from '@/lib/itam/agents';
import { AiShortcut } from '@/components/itam/ai/ai-shortcut';
import { DeviceCreateDialog } from '@/components/itam/device-create-dialog';
import { EmptyState } from '@/components/itam/empty-state';
import { CellText } from '@/components/itam/cell-text';
import { DifferenceTag } from '@/components/itam/difference-tag';
import { ConfirmDialog } from '@/components/itam/confirm-dialog';
import { HolderLink } from '@/components/itam/holder-link';
import { OpenFullPageButton } from '@/components/itam/open-full-page';
import { Page, PageHeader } from '@/components/itam/page-header';
import { ListFailure, QueryState } from '@/components/itam/query-state';
import { failureText } from '@/lib/itam/failure-text';
import { PendingButton } from '#components/pending-button';
import { RecordLink } from '@/components/itam/record-link';
import { useOpenRecord } from '@/lib/itam/record-drawer';
import { ReferenceSelect } from '@/components/itam/reference-select';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { tabClass } from '#components/tab-class';
import { TabRow } from '#components/tab-row';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { InfoSection, InfoRow } from '@/components/itam/detail-page';
import { Textarea } from '@/components/ui/textarea';
import {
  DEVICE_SYNC_PATH,
  useDeviceReview,
  useDeviceReviewAction,
  useManagedDevices,
  type DeviceCheck,
  type ExemptDevice,
  type LinkedRecord,
  type ReviewView,
  type UnmanagedDevice,
  type UnregisteredDevice,
} from '@/lib/itam/device-sync';
import {
  useItamRecord,
  useItamSettings,
  type ItamRecord,
} from '@/lib/itam/api';
import { OpenFullPageContext } from '@/lib/itam/detail-chrome';
import { DEVICES_PATH } from '@/lib/itam/device-api';
import { useItamAi } from '@/lib/itam/ai-chat';
import { formatDate, text } from '@/lib/itam/format';
import {
  useCollectionPermissions,
  useCollectionPermissionsQuery,
} from '@/lib/itam/permissions';
import { useReferenceNames } from '@/lib/itam/references';
import { cn } from '@/lib/utils';

/**
 * MDM 核对 (device sync, step 2, 2026-10-15): where the device management
 * platforms and the register disagree, one view at a time — the devices
 * whose platform record says otherwise, the platform records nobody put on
 * the register, the devices in use no platform reports, and the records a
 * person kept off the register. Opened from 待办 (设备核对, 需要关注) and
 * from 设置 → MDM, so it has no menu entry and no page grant; its
 * endpoint answers whoever may read devices.
 */
export default function DeviceSyncReviewPage(): ReactElement {
  const { t } = useTranslation();
  // MDM settings (connections, runs, the rules behind these lists)
  // for whoever may change them, the grant its API asks for.
  const { can: canSettle } = useCan({
    resource: { type: 'resource', id: 'itam.settings' },
    action: 'update',
  });
  // Everything here is the devices' business, the follow-up included: it is
  // asked for only for whoever may read them (2026-12-24), as the server
  // answers it. For anybody else each list was refused, one by one.
  const access = useCollectionPermissionsQuery('devices', DEVICE_ACTIONS);
  const openFull = useContext(OpenFullPageContext);
  return (
    <Page>
      <PageHeader
        back
        title={t('deviceSync.review.title')}
        description={t('deviceSync.review.description')}
        actions={
          <>
            {/* Beside the inbox's list, 打开 in place of MDM 设置. */}
            {openFull ? (
              <OpenFullPageButton />
            ) : canSettle ? (
              // A link drawn as a button: it goes to another page. In the
              // theme colour, as the other pages' main buttons (2026-12-22;
              // the foreground colour from 2026-10-15).
              <Link to='/settings/mdm' className={buttonVariants()}>
                <Settings2 data-icon='inline-start' />
                {t('deviceSync.review.settingsLink')}
              </Link>
            ) : null}
          </>
        }
      />
      <QueryState query={access}>
        {!access.data ? (
          <Skeleton className='h-40 w-full rounded-xl' />
        ) : access.data.read ? (
          <ReviewTabs />
        ) : (
          <ListFailure state='forbidden' />
        )}
      </QueryState>
    </Page>
  );
}

/**
 * Three ways the two lists disagree (2026-10-15): both have the
 * device but say otherwise, only MDM has it, only the register has
 * it — each with its count. What was kept off is not a fourth to-do:
 * it is listed under 只在 MDM, beneath what still waits. Asset
 * Steward's suggestions above sit on a tinted panel of their own
 * (2026-10-21), so the lists need no heading. The tabs and all they
 * hold sit on a card (2026-10-22), as a record's tabs do.
 */
function ReviewTabs(): ReactElement {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const ai = useItamAi();
  const followUp = useAskFollowUp();
  const reviews = useReviews();
  const counts = Object.fromEntries(
    Object.entries(reviews).map(([key, review]) => [key, review.data?.length]),
  ) as Partial<Record<ReviewView, number>>;
  const requested = params.get('view');
  // 已忽略 is a section of 只在 MDM: a link to it (the settings page's)
  // opens that tab and scrolls down to it.
  // 不需要纳管 is a section of 只在台账 in the same way (2026-10-15).
  const view: (typeof TABS)[number] =
    requested === 'ignored'
      ? 'unregistered'
      : requested === 'exempted'
        ? 'unmanaged'
        : requested === 'dismissed'
          ? 'checks'
          : TABS.includes(requested as (typeof TABS)[number])
            ? (requested as (typeof TABS)[number])
            : TABS[0];
  // Registered here and not linked yet (2026-12-24). Kept above the lists, so
  // that leaving the tab loses neither the way to link it nor the mark that
  // the record's device exists.
  const [unlinked, setUnlinked] = useState<readonly Unlinked[]>([]);
  // What the last follow-up came to is said on the tab it was asked for.
  const asked = followUp.variables?.tab === view;
  const main = reviews[view];
  // A list under the tab's own shows only once it has rows, so one that
  // could not be read is said here rather than left out.
  const unread = SECTIONS[view]
    .map((key) => reviews[key])
    .filter((review) => review.error && !review.data);
  const retryUnread = () => {
    for (const review of unread) void review.refetch();
  };
  // This tab's follow-up cards, folded ones included: they run again on
  // their own, so the tab offers to start one only with none (2026-10-22).
  const [cardsHere, setCardsHere] = useState(0);
  const ignoredRef = useRef<HTMLElement>(null);
  const ignoredShown = view === 'unregistered' && (counts.ignored ?? 0) > 0;
  // What was linked here by hand, under 只在 MDM's rows (2026-10-16).
  const linkedShown = view === 'unregistered' && (counts.linked ?? 0) > 0;
  // Records silent too long for the list, under it (2026-10-16).
  const silentShown = view === 'unregistered' && (counts.silent ?? 0) > 0;
  const exemptedShown = view === 'unmanaged' && (counts.exempted ?? 0) > 0;
  // The differences a person ignored, under 信息不一致 (2026-10-16).
  const dismissedShown = view === 'checks' && (counts.dismissed ?? 0) > 0;
  useEffect(() => {
    if (
      (requested === 'ignored' && ignoredShown) ||
      (requested === 'exempted' && exemptedShown) ||
      (requested === 'dismissed' && dismissedShown)
    )
      ignoredRef.current?.scrollIntoView({ block: 'start' });
  }, [requested, ignoredShown, exemptedShown, dismissedShown]);
  return (
    <Card className='py-0'>
      <CardContent className='flex flex-col gap-4 p-4'>
        {/* Each led by its icon, as a record's tabs are (2026-10-22); on a
              phone no icons, and they scroll sideways on one line rather than
              cutting the last one off (2026-11-04, TabRow). */}
        <TabRow
          label={t('deviceSync.review.title')}
          selected={view}
          tabCount={TABS.length}
        >
          {TABS.map((key) => {
            const Icon = TAB_ICONS[key];
            return (
              // ui-component-exception: the page's underlined view switch, drawn by tabClass() like the other device-sync headers
              <button
                key={key}
                type='button'
                role='tab'
                aria-selected={key === view}
                className={tabClass(key === view)}
                onClick={() => setParams({ view: key }, { replace: true })}
              >
                <Icon aria-hidden className='size-4 max-md:hidden' />
                {t(`deviceSync.review.views.${key}`)}
                {counts[key] === undefined ? null : (
                  <span className='text-xs text-muted-foreground tabular-nums'>
                    {counts[key]}
                  </span>
                )}
              </button>
            );
          })}
        </TabRow>
        {/* Each tab its own follow-ups (2026-10-22): under its hint, the
          reader's devices' and the asset managers', each run again on its
          card; with none, the hint's line starts this tab's. What they
          suggest also shows on the rows, marked. */}
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <p className='text-sm text-muted-foreground'>
            {t(`deviceSync.review.hints.${view}`)}
          </p>
          {ai.available && cardsHere === 0 ? (
            <AiShortcut
              disabled={followUp.isPending}
              onClick={() => followUp.mutate({ tab: view })}
            >
              {t('deviceSync.review.followUp')}
            </AiShortcut>
          ) : null}
        </div>
        <DeviceSyncFollowUpBlock tab={view} onCards={setCardsHere} />
        {asked && followUp.isSuccess && followUp.data.length === 0 ? (
          <Alert>
            <Info aria-hidden />
            <AlertDescription>
              {t('deviceSync.review.followUpNothing')}
            </AlertDescription>
          </Alert>
        ) : null}
        {asked && failureText(followUp.error) ? (
          <p role='alert' className='text-sm text-destructive'>
            {failureText(followUp.error)}
          </p>
        ) : null}

        <QueryState
          query={{
            data: main.data,
            error: main.error,
            isFetching: main.isFetching,
            refetch: () => {
              void main.refetch();
              retryUnread();
            },
          }}
        >
          {view === 'checks' ? (
            <ChecksView />
          ) : view === 'unmanaged' ? (
            <UnmanagedView view='unmanaged' />
          ) : (
            <RecordsView
              view='unregistered'
              unlinked={unlinked}
              onUnlinked={setUnlinked}
            />
          )}
        </QueryState>
        {unread[0] && !(main.error && !main.data) ? (
          <QueryState
            query={{
              error: unread[0].error,
              isFetching: unread.some((review) => review.isFetching),
              refetch: retryUnread,
            }}
          />
        ) : null}
        {silentShown ? (
          <section className='mt-4 flex flex-col gap-3'>
            <div className='space-y-1'>
              <h2 className='font-medium'>
                {t('deviceSync.review.silentHeading', {
                  count: counts.silent,
                })}
              </h2>
              <p className='text-sm text-muted-foreground'>
                {t('deviceSync.review.silentHint')}
              </p>
            </div>
            <QueryState query={reviews.silent}>
              <RecordsView
                view='silent'
                unlinked={unlinked}
                onUnlinked={setUnlinked}
              />
            </QueryState>
          </section>
        ) : null}
        {linkedShown ? (
          <section className='mt-4 flex flex-col gap-3'>
            <div className='space-y-1'>
              <h2 className='font-medium'>
                {t('deviceSync.review.linkedHeading', {
                  count: counts.linked,
                })}
              </h2>
              <p className='text-sm text-muted-foreground'>
                {t('deviceSync.review.linkedHint')}
              </p>
            </div>
            <QueryState query={reviews.linked}>
              <LinkedView />
            </QueryState>
          </section>
        ) : null}
        {ignoredShown ? (
          <section
            ref={ignoredRef}
            className='mt-4 flex scroll-mt-4 flex-col gap-3'
          >
            <div className='space-y-1'>
              <h2 className='font-medium'>
                {t('deviceSync.review.ignoredHeading', {
                  count: counts.ignored,
                })}
              </h2>
              {/* One line (2026-10-22): a personal device's reason says
                    why on its row. */}
              <p className='text-sm text-muted-foreground'>
                {t('deviceSync.review.ignoredHint')}
              </p>
            </div>
            <QueryState query={reviews.ignored}>
              <RecordsView view='ignored' />
            </QueryState>
          </section>
        ) : null}
        {dismissedShown ? (
          <section
            ref={ignoredRef}
            className='mt-4 flex scroll-mt-4 flex-col gap-3'
          >
            <div className='space-y-1'>
              <h2 className='font-medium'>
                {t('deviceSync.review.dismissedHeading', {
                  count: counts.dismissed,
                })}
              </h2>
              <p className='text-sm text-muted-foreground'>
                {t('deviceSync.review.dismissedHint')}
              </p>
            </div>
            <QueryState query={reviews.dismissed}>
              <DismissedView />
            </QueryState>
          </section>
        ) : null}
        {exemptedShown ? (
          <section
            ref={ignoredRef}
            className='mt-4 flex scroll-mt-4 flex-col gap-3'
          >
            <div className='space-y-1'>
              <h2 className='font-medium'>
                {t('deviceSync.review.exemptedHeading', {
                  count: counts.exempted,
                })}
              </h2>
              <p className='text-sm text-muted-foreground'>
                {t('deviceSync.review.exemptedHint')}
              </p>
            </div>
            <QueryState query={reviews.exempted}>
              <UnmanagedView view='exempted' />
            </QueryState>
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}

/**
 * The views shown as tabs; 不纳入台账 is listed under 只在 MDM. 信息不一致
 * first again (2026-10-22), the first one opening by default.
 */
const TABS = ['checks', 'unregistered', 'unmanaged'] as const;

/** Each tab's icon: two lists compared, the platform's, the register's. */
const TAB_ICONS: Readonly<Record<(typeof TABS)[number], LucideIcon>> = {
  checks: GitCompareArrows,
  unregistered: Cloud,
  unmanaged: BookOpenText,
};

/** What is listed under each tab's own list, once there is something. */
const SECTIONS: Readonly<Record<(typeof TABS)[number], readonly ReviewView[]>> =
  {
    checks: ['dismissed'],
    unregistered: ['silent', 'linked', 'ignored'],
    unmanaged: ['exempted'],
  };

/** Every view's list, for its count and for the ones that failed. */
function useReviews() {
  return {
    checks: useDeviceReview('checks'),
    unregistered: useDeviceReview('unregistered'),
    unmanaged: useDeviceReview('unmanaged'),
    ignored: useDeviceReview('ignored'),
    exempted: useDeviceReview('exempted'),
    dismissed: useDeviceReview('dismissed'),
    linked: useDeviceReview('linked'),
    silent: useDeviceReview('silent'),
  };
}

/**
 * What the page asks of devices, each as its endpoint does: a link, 解除关联,
 * 忽略 on a difference and 不需要纳管 (and taking either back) take `update`;
 * keeping a platform record off the register or taking it back, `create`.
 * 补登记 takes both: the new device is linked to its record at once.
 */
const DEVICE_ACTIONS = [
  'read',
  'create',
  'update',
  'assign',
  'transfer',
  'correctStatus',
] as const;
const useDevicePermissions = () =>
  useCollectionPermissions('devices', DEVICE_ACTIONS);

/** A device registered from a platform record, its link still to be made. */
interface Unlinked {
  readonly row: UnregisteredDevice;
  readonly record: ItamRecord;
  /** Why the link failed; undefined while it is first tried. */
  readonly error?: unknown;
}

/** The links that failed, by whether the record is that device's after all. */
function failedLinks(
  unlinked: readonly Unlinked[],
  records: readonly LinkedRecord[] | undefined,
  linked: boolean,
): readonly Unlinked[] {
  return unlinked.filter(
    ({ row, record, error }) =>
      error !== undefined &&
      linked ===
        (records ?? []).some(
          (one) =>
            one.id === row.id && one.linkedDevice.id === String(record.id),
        ),
  );
}

/** The record lists' own empty state. */
function Empty(): ReactElement {
  const { t } = useTranslation();
  return <EmptyState title={t('deviceSync.review.empty')} />;
}

const deviceLabel = (row: {
  readonly deviceNo: string | null;
  readonly deviceName?: string | null;
  readonly name?: string | null;
}) => [row.deviceNo, row.deviceName ?? row.name].filter(Boolean).join(' / ');

type RowAction = {
  readonly label: string;
  readonly disabled?: boolean;
} & ({ readonly to: string } | { readonly onSelect: () => void });

/**
 * A row's actions on one line (2026-10-21): the one that settles it as a
 * button, the rest under "⋮", so the last column stays in view. The first
 * the reader may carry out leads (`false` for one they may not), and why the
 * last one failed is said beneath, on the row it was for (2026-12-24).
 */
function RowActions({
  actions,
  advice,
  error,
}: {
  readonly actions: readonly (RowAction | false)[];
  readonly error?: string;
  /** What MDM 跟进 suggested for the row, marked before its button. */
  readonly advice?: FollowUpAdvice;
}): ReactElement {
  const { t } = useTranslation();
  // A device's page opens in the record drawer (2026-10-22), the list
  // staying behind — with its dialog open (`?do=`) for 调拨, 标记丢失 and
  // the rest, as on the page.
  const openRecord = useOpenRecord();
  const select = (action: RowAction) => () => {
    if ('to' in action) openRecord(action.to);
    else action.onSelect();
  };
  const [main, ...more] = actions.filter((action) => action !== false);
  return (
    <span className='flex flex-col items-end gap-1'>
      <span className='flex items-center justify-end gap-1'>
        {advice ? <AdviceMark advice={advice} /> : null}
        {main ? (
          <Button
            variant='outline'
            disabled={main.disabled}
            onClick={select(main)}
          >
            {main.label}
          </Button>
        ) : null}
        {more.length ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant='ghost'
                  size='icon-sm'
                  aria-label={t('common.more')}
                />
              }
            >
              <EllipsisVertical />
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end'>
              {more.map((item) => (
                <DropdownMenuItem
                  key={item.label}
                  disabled={item.disabled}
                  onClick={select(item)}
                >
                  {item.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </span>
      {error ? (
        <span
          role='alert'
          className='max-w-64 text-right text-xs wrap-anywhere whitespace-normal text-destructive'
        >
          {error}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Why the last decision made on a row failed, for that row alone. `open` is
 * a dialog still asking about it, which says so itself.
 */
function rowFailure(
  action: ReturnType<typeof useDeviceReviewAction>,
  id: string,
  { check, open = false }: { check?: string; open?: boolean } = {},
): string | undefined {
  const last = action.variables;
  if (!last || open) return undefined;
  if (('managedId' in last ? last.managedId : last.deviceId) !== id)
    return undefined;
  if (check !== undefined && 'check' in last && last.check !== check)
    return undefined;
  return failureText(action.error);
}

/**
 * What the reader's waiting MDM 跟进 suggested (2026-10-21), by the item it
 * is about and its kind: shown on the row, whose button it then picks.
 */
function useAdvice(): ReadonlyMap<string, FollowUpAdvice> {
  const inbox = useInbox();
  return useMemo(() => {
    const advice = new Map<string, FollowUpAdvice>();
    // Newest first, as the inbox lists them: the newer one wins.
    for (const run of inbox.data?.open ?? [])
      if (run.agent === 'deviceSync' && run.status === 'pending')
        for (const entry of run.result?.advice ?? []) {
          const key = adviceKey(entry.subject, entry.kind);
          if (!advice.has(key)) advice.set(key, entry);
        }
    return advice;
  }, [inbox.data]);
}

const adviceKey = (subject: string, kind: string) => `${subject}|${kind}`;

/** The sparkle marking a row MDM 跟进 has a suggestion for, why on hover. */
function AdviceMark({
  advice,
}: {
  readonly advice: FollowUpAdvice;
}): ReactElement {
  const { t } = useTranslation();
  const text = t('deviceSync.advice.says', {
    action: t(`deviceSync.advice.actions.${advice.action}`),
  });
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            tabIndex={0}
            role='img'
            aria-label={text}
            className='inline-flex px-1 text-primary'
          />
        }
      >
        <Sparkles className='size-4' aria-hidden />
      </TooltipTrigger>
      {/* The suggestion, then why, one under the other: the primitive
          lays its children out in a row. */}
      <TooltipContent className='max-w-xs flex-col items-start gap-1'>
        <span className='font-medium'>{text}</span>
        {advice.reason ? <span>{advice.reason}</span> : null}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * What settles a difference (2026-10-21), as the device page's MDM group
 * offers it: a silent device marked lost, a device the platform puts with
 * another person moved to them, one in stock handed to its platform user,
 * one marked lost brought back — each opening the device page's own dialog
 * (`?do=`). Otherwise, or without the grant, the device page itself.
 */
function checkAction(
  row: DeviceCheck,
  can: Readonly<Record<string, boolean>>,
  t: (key: string, options?: Record<string, unknown>) => string,
  advice?: FollowUpAdvice,
): RowAction {
  const page = `/devices/${row.deviceId}`;
  const user = row.userName ?? '';
  // What MDM 跟进 suggested leads, where the reader may do it.
  if (
    advice &&
    (advice.action === 'transfer' || advice.action === 'assign') &&
    advice.target &&
    can[advice.action]
  )
    return {
      label: t(
        advice.action === 'transfer'
          ? 'deviceSync.checks.transferTo'
          : 'deviceSync.checks.assignTo',
        { user },
      ),
      to: `${page}?do=${advice.action}&to=${advice.target}`,
    };
  if (advice?.action === 'correct' && can.correctStatus)
    return {
      label: t('deviceActions.correctStatus.title'),
      to: `${page}?do=correctStatus`,
    };
  if (
    row.kind === 'stale' &&
    can.update &&
    ['inUse', 'onLoan'].includes(row.status)
  )
    return {
      label: t('deviceActions.markLost.title'),
      to: `${page}?do=markLost`,
    };
  if (
    row.kind === 'userMismatch' &&
    row.personId &&
    can.transfer &&
    row.status === 'inUse'
  )
    return {
      label: t('deviceSync.checks.transferTo', { user }),
      to: `${page}?do=transfer&to=${row.personId}`,
    };
  if (row.kind === 'statusMismatch') {
    if (row.status === 'inStock' && row.personId && can.assign)
      return {
        label: t('deviceSync.checks.assignTo', { user }),
        to: `${page}?do=assign&to=${row.personId}`,
      };
    if (row.status === 'lost' && can.update)
      return {
        label: t('deviceSync.checks.restore'),
        to: `${page}?do=restore`,
      };
  }
  return { label: t('common.view'), to: page };
}

/**
 * When a row was marked and by whom, in one column: the date first, so a
 * narrow column still shows it.
 */
function marked(by: string | null | undefined, at: string | null | undefined) {
  return [at ? formatDate(at) : null, by].filter(Boolean).join(' · ') || '—';
}

/** Devices whose platform record says otherwise than the register. */
function ChecksView(): ReactElement {
  const { t } = useTranslation();
  const review = useDeviceReview('checks');
  // 忽略 at once (2026-10-16): it is listed under 已忽略 and 恢复 takes
  // it back, so nothing is lost by a wrong click.
  const action = useDeviceReviewAction();
  const permissions = useDevicePermissions();
  const advice = useAdvice();
  const rows = review.data ?? [];
  const people = useReferenceNames([
    {
      collection: 'users',
      ids: rows.flatMap((row) => (row.ownerId ? [row.ownerId] : [])),
    },
  ]);
  if (review.isLoading) return <Skeleton className='h-40 w-full rounded-xl' />;
  if (rows.length === 0) return <Empty />;
  return (
    <>
      <div className='overflow-x-auto rounded-lg border border-border bg-card'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('deviceSync.review.columns.device')}</TableHead>
              <TableHead>{t('deviceSync.review.columns.difference')}</TableHead>
              <TableHead>{t('deviceSync.fields.lastSync')}</TableHead>
              <TableHead>{t('deviceSync.fields.user')}</TableHead>
              <TableHead>{t('fields.owner')}</TableHead>
              <TableHead className='text-right'>
                {t('common.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row: DeviceCheck) => (
              <TableRow key={`${row.deviceId}:${row.kind}`}>
                <TableCell>
                  <CellText>
                    <RecordLink
                      to={`/devices/${row.deviceId}`}
                      className='font-medium text-link'
                    >
                      {deviceLabel(row)}
                    </RecordLink>
                  </CellText>
                </TableCell>
                <TableCell>
                  <DifferenceTag critical={row.critical}>
                    {t(`deviceSync.checks.kinds.${row.kind}`)}
                  </DifferenceTag>
                  {row.kind === 'statusMismatch' ? (
                    <span className='ml-2 text-xs text-muted-foreground'>
                      {t(`enums.deviceStatus.${row.status}`)}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className='whitespace-nowrap tabular-nums'>
                  {row.goneAt
                    ? t('deviceSync.gone', { date: formatDate(row.goneAt) })
                    : formatDate(row.lastSyncAt, true)}
                </TableCell>
                <TableCell>
                  <CellText className='max-w-48'>
                    {row.personId ? (
                      <HolderLink holderType='person' holderId={row.personId} />
                    ) : (
                      (row.userName ?? '—')
                    )}
                  </CellText>
                </TableCell>
                <TableCell>
                  <CellText className='max-w-48'>
                    {row.ownerId
                      ? (people.users?.get(row.ownerId) ?? '…')
                      : '—'}
                  </CellText>
                </TableCell>
                <TableCell>
                  {(() => {
                    const suggested = advice.get(
                      adviceKey(row.deviceId, row.kind),
                    );
                    const dismiss = Boolean(permissions.update) && {
                      label: t('deviceSync.checks.keepRegister'),
                      disabled: action.isPending,
                      onSelect: () =>
                        action.mutate({
                          kind: 'dismiss',
                          deviceId: row.deviceId,
                          check: row.kind,
                        }),
                    };
                    return (
                      <RowActions
                        advice={suggested}
                        error={rowFailure(action, row.deviceId, {
                          check: row.kind,
                        })}
                        actions={
                          // The register is right, as suggested: 忽略 leads.
                          suggested?.action === 'keep'
                            ? [
                                dismiss,
                                {
                                  label: t('common.view'),
                                  to: `/devices/${row.deviceId}`,
                                },
                              ]
                            : [
                                checkAction(row, permissions, t, suggested),
                                dismiss,
                              ]
                        }
                      />
                    );
                  })()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

/**
 * The platform records linked here by hand (2026-10-16): the record, the
 * device it went to — its serial marked when it is not the platform's —
 * and 解除关联, which puts the record back among 只在 MDM's.
 */
function LinkedView(): ReactElement {
  const { t } = useTranslation();
  const review = useDeviceReview('linked');
  const action = useDeviceReviewAction();
  const permissions = useDevicePermissions();
  const rows = review.data ?? [];
  const same = (a: string | null, b: string | null) =>
    (a ?? '').replace(/\s+/g, '').toUpperCase() ===
    (b ?? '').replace(/\s+/g, '').toUpperCase();
  if (review.isLoading) return <Skeleton className='h-40 w-full rounded-xl' />;
  return (
    <div className='overflow-x-auto rounded-lg border border-border bg-card'>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('deviceSync.fields.deviceName')}</TableHead>
            <TableHead>{t('deviceSync.review.columns.how')}</TableHead>
            <TableHead>{t('fields.serialNo')}</TableHead>
            <TableHead>{t('deviceSync.review.columns.linkedDevice')}</TableHead>
            <TableHead>{t('deviceSync.review.columns.linkedSerial')}</TableHead>
            {permissions.update ? (
              <TableHead className='text-right'>
                {t('common.actions')}
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <CellText>
                  <RecordName row={row} />{' '}
                  <span className='text-xs text-muted-foreground'>
                    {t(`deviceSync.sources.${row.source}`)}
                  </span>
                </CellText>
              </TableCell>
              <TableCell>
                <Badge variant='secondary'>
                  {t(`deviceSync.review.how.${row.how ?? 'linked'}`)}
                </Badge>
              </TableCell>
              <TableCell className='tabular-nums'>
                {row.serialNo ?? '—'}
              </TableCell>
              <TableCell>
                <CellText>
                  <RecordLink
                    to={`/devices/${row.linkedDevice.id}`}
                    className='font-medium text-link'
                  >
                    {deviceLabel(row.linkedDevice)}
                  </RecordLink>
                </CellText>
              </TableCell>
              {/* Its own column again (2026-10-22), marked where it is not
                  the platform's. */}
              <TableCell
                className={cn(
                  'tabular-nums',
                  row.serialNo &&
                    !same(row.serialNo, row.linkedDevice.serialNo) &&
                    'text-warning-foreground',
                )}
              >
                {row.linkedDevice.serialNo ?? '—'}
              </TableCell>
              {permissions.update ? (
                <TableCell>
                  <RowActions
                    error={rowFailure(action, row.id)}
                    actions={[
                      {
                        label: t('deviceSync.unlink'),
                        disabled: action.isPending,
                        onSelect: () =>
                          action.mutate({ kind: 'unlink', managedId: row.id }),
                      },
                    ]}
                  />
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * A platform record's name, opening what the platform reports about it
 * (2026-10-22): it has no register device to open.
 */
function RecordName({
  row,
}: {
  readonly row: UnregisteredDevice;
}): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* ui-component-exception: a device name that opens its review dialog, drawn as a record link */}
      <button
        type='button'
        className='font-medium text-link'
        onClick={() => setOpen(true)}
      >
        {row.deviceName ?? row.externalId}
      </button>
      <ManagedRecordSheet row={row} open={open} onOpenChange={setOpen} />
    </>
  );
}

/** What a platform reports about a record no register device answers to. */
function ManagedRecordSheet({
  row,
  open,
  onOpenChange,
}: {
  readonly row: UnregisteredDevice;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const source = t(`deviceSync.sourceNames.${row.source}`, {
    defaultValue: row.source,
  });
  const rows: [string, ReactNode][] = [
    ['deviceSync.review.recordFields.platform', source],
    ['fields.serialNo', row.serialNo ?? '—'],
    [
      'deviceSync.review.recordFields.model',
      platformModel(row.manufacturer, row.model),
    ],
    [
      'deviceSync.fields.os',
      [row.osName, row.osVersion].filter(Boolean).join(' ') || '—',
    ],
    [
      'deviceSync.fields.user',
      row.personId ? (
        <HolderLink key='user' holderType='person' holderId={row.personId} />
      ) : (
        (row.userName ?? '—')
      ),
    ],
    ['deviceSync.review.recordFields.principal', row.userPrincipal ?? '—'],
    ['deviceSync.fields.ownership', t(`deviceSync.ownership.${row.ownership}`)],
    [
      'deviceSync.fields.compliance',
      row.compliance
        ? t(`deviceSync.compliance.${row.compliance}`, {
            defaultValue: row.compliance,
          })
        : '—',
    ],
    [
      'deviceSync.fields.encrypted',
      row.encrypted === null || row.encrypted === undefined
        ? '—'
        : t(row.encrypted ? 'common.yes' : 'common.no'),
    ],
    ['deviceSync.fields.enrolledAt', formatDate(row.enrolledAt ?? null)],
    [
      'deviceSync.review.recordFields.firstSeen',
      formatDate(row.firstSeenAt ?? null, true),
    ],
    ['deviceSync.fields.lastSync', formatDate(row.lastSyncAt, true)],
  ];
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className='gap-0 overflow-y-auto data-[side=right]:w-[min(480px,88vw)] data-[side=right]:sm:max-w-none'>
        <SheetHeader className='border-b'>
          <p className='text-sm text-muted-foreground'>
            {t('deviceSync.review.recordTitle')}
          </p>
          <SheetTitle className='font-heading text-xl'>
            {row.deviceName ?? row.externalId}
          </SheetTitle>
        </SheetHeader>
        <div className='space-y-4 p-4'>
          <InfoSection
            title={source}
            action={
              row.consoleUrl ? (
                <a
                  href={row.consoleUrl}
                  target='_blank'
                  rel='noreferrer'
                  className='inline-flex items-center gap-1 text-sm text-link'
                >
                  <ExternalLink className='size-3.5' aria-hidden />
                  {t('deviceSync.openIn', { source })}
                </a>
              ) : null
            }
          >
            {rows.map(([label, value]) => (
              <InfoRow key={label} label={t(label)}>
                {value}
              </InfoRow>
            ))}
          </InfoSection>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Statuses whose device should be on a platform, and those it should not. */
const IN_USE_STATUSES = ['inUse', 'onLoan'];
const OFF_DUTY_STATUSES = [
  'inStock',
  'retired',
  'pendingDisposal',
  'disposed',
  'lost',
];

type LinkConflict =
  | 'alreadyLinked'
  | 'serialMismatch'
  | 'serialMissing'
  | 'userMismatch'
  | 'statusMismatch'
  | 'stale';

/**
 * What linking this record to this device would bring up (2026-10-16): the
 * serial not the platform's, and the differences MDM 核对 would then list —
 * by the same rules as the server's checks, so the person sees them before
 * the link rather than after.
 */
function linkConflicts(
  device: ItamRecord,
  row: UnregisteredDevice,
  rules:
    { readonly staleDays: number; readonly recentDays: number } | undefined,
  now: number,
  /** The platform records the device already has. */
  others: readonly {
    readonly id: string;
    readonly source: string;
    readonly goneAt: string | null;
  }[],
): LinkConflict[] {
  const normalize = (value: unknown) =>
    (typeof value === 'string' ? value : '').replace(/\s+/g, '').toUpperCase();
  const conflicts: LinkConflict[] = [];
  // Another record of the same platform on it (2026-10-16): a device
  // enrolled again, or the wrong device.
  if (
    others.some(
      (other) =>
        other.id !== row.id && other.source === row.source && !other.goneAt,
    )
  )
    conflicts.push('alreadyLinked');
  if (row.serialNo && normalize(device.serialNo) !== normalize(row.serialNo))
    conflicts.push(device.serialNo ? 'serialMismatch' : 'serialMissing');
  const synced = row.lastSyncAt ? Date.parse(row.lastSyncAt) : Number.NaN;
  const days = Number.isNaN(synced) ? Infinity : (now - synced) / 86_400_000;
  const status = text(device.status);
  if (IN_USE_STATUSES.includes(status)) {
    if (days > (rules?.staleDays ?? 30)) conflicts.push('stale');
    else if (
      device.assigneeType === 'person' &&
      row.personId &&
      device.assigneeId !== row.personId
    )
      conflicts.push('userMismatch');
  } else if (
    OFF_DUTY_STATUSES.includes(status) &&
    days <= (rules?.recentDays ?? 7)
  )
    conflicts.push('statusMismatch');
  return conflicts;
}

/**
 * The device picked to link, beside what the platform says (2026-10-16):
 * its status and where it is, the platform's primary user and last sync,
 * and what the link would bring up.
 */
function LinkPreview({
  device,
  row,
  conflicts,
}: {
  readonly device: ItamRecord;
  readonly row: UnregisteredDevice;
  readonly conflicts: readonly LinkConflict[];
}): ReactElement {
  const { t } = useTranslation();
  const status = text(device.status);
  return (
    <div className='flex flex-col gap-1.5 rounded-lg bg-muted/50 px-3 py-2 text-sm'>
      <p className='flex flex-wrap items-center gap-x-1.5'>
        <span className='text-muted-foreground'>
          {t('deviceSync.review.linkRegister')}
        </span>
        {t(`enums.deviceStatus.${status}`, { defaultValue: status })}
        {device.assigneeType && device.assigneeId ? (
          <>
            <span className='text-muted-foreground'>·</span>
            <HolderLink
              holderType={text(device.assigneeType)}
              holderId={text(device.assigneeId)}
            />
          </>
        ) : null}
      </p>
      <p className='flex flex-wrap items-center gap-x-1.5'>
        <span className='text-muted-foreground'>
          {t('deviceSync.review.linkPlatform')}
        </span>
        {row.userName ?? '—'}
        <span className='text-muted-foreground'>·</span>
        {formatDate(row.lastSyncAt, true)}
      </p>
      {conflicts.map((conflict) => (
        <p key={conflict} className='text-warning-foreground'>
          {t(`deviceSync.review.linkConflicts.${conflict}`, {
            own: text(device.serialNo),
            platform: row.serialNo ?? '',
            status: t(`enums.deviceStatus.${status}`, { defaultValue: status }),
            source: t(`deviceSync.sources.${row.source}`),
          })}
        </p>
      ))}
    </div>
  );
}

/**
 * The differences a person ignored that still hold (2026-10-16): who and
 * when, and 恢复, which raises the difference again.
 */
function DismissedView(): ReactElement {
  const { t } = useTranslation();
  const review = useDeviceReview('dismissed');
  const action = useDeviceReviewAction();
  const permissions = useDevicePermissions();
  const rows = review.data ?? [];
  const people = useReferenceNames([
    {
      collection: 'users',
      ids: rows.flatMap((row) =>
        row.dismissedById ? [row.dismissedById] : [],
      ),
    },
  ]);
  if (review.isLoading) return <Skeleton className='h-40 w-full rounded-xl' />;
  if (rows.length === 0) return <Empty />;
  return (
    <div className='overflow-x-auto rounded-lg border border-border bg-card'>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('deviceSync.review.columns.device')}</TableHead>
            <TableHead>{t('deviceSync.review.columns.difference')}</TableHead>
            <TableHead>{t('deviceSync.review.columns.marked')}</TableHead>
            {permissions.update ? (
              <TableHead className='text-right'>
                {t('common.actions')}
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={`${row.deviceId}:${row.kind}`}>
              <TableCell>
                <CellText>
                  <RecordLink
                    to={`/devices/${row.deviceId}`}
                    className='font-medium text-link'
                  >
                    {deviceLabel(row)}
                  </RecordLink>
                </CellText>
              </TableCell>
              <TableCell>
                <Badge variant='outline'>
                  {t(`deviceSync.checks.kinds.${row.kind}`)}
                </Badge>
              </TableCell>
              <TableCell className='text-muted-foreground tabular-nums'>
                <CellText className='max-w-none'>
                  {marked(
                    row.dismissedById
                      ? (people.users?.get(row.dismissedById) ?? '…')
                      : null,
                    row.dismissedAt,
                  )}
                </CellText>
              </TableCell>
              {permissions.update ? (
                <TableCell>
                  <RowActions
                    error={rowFailure(action, row.deviceId, {
                      check: row.kind,
                    })}
                    actions={[
                      {
                        label: t('deviceSync.review.restore'),
                        disabled: action.isPending,
                        onSelect: () =>
                          action.mutate({
                            kind: 'undismiss',
                            deviceId: row.deviceId,
                            check: row.kind,
                          }),
                      },
                    ]}
                  />
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * Devices in use, in a category that should be managed, on no platform —
 * with 不需要纳管 for one that rightly is (2026-10-15) — or, beneath them,
 * the ones marked so, with the reason and 恢复.
 */
function UnmanagedView({
  view,
}: {
  readonly view: 'unmanaged' | 'exempted';
}): ReactElement {
  const { t } = useTranslation();
  const review = useDeviceReview(view);
  const action = useDeviceReviewAction();
  const permissions = useDevicePermissions();
  const [exempting, setExempting] = useState<UnmanagedDevice>();
  const [reason, setReason] = useState('');
  const advice = useAdvice();
  const rows: readonly (UnmanagedDevice & Partial<ExemptDevice>)[] =
    review.data ?? [];
  const names = useReferenceNames([
    {
      collection: 'users',
      ids: rows.flatMap((row) => [
        ...(row.exemptedById ? [row.exemptedById] : []),
        ...(row.ownerId ? [row.ownerId] : []),
      ]),
    },
    {
      collection: 'models',
      ids: rows.flatMap((row) => (row.modelId ? [row.modelId] : [])),
    },
  ]);
  if (review.isLoading) return <Skeleton className='h-40 w-full rounded-xl' />;
  if (rows.length === 0) return <Empty />;
  return (
    <>
      <div className='overflow-x-auto rounded-lg border border-border bg-card'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('deviceSync.review.columns.device')}</TableHead>
              {/* The serial to find it by in MDM, and the model, which
                  says which platform it belongs on (2026-10-15). */}
              <TableHead>{t('fields.serialNo')}</TableHead>
              <TableHead>{t('fields.model')}</TableHead>
              <TableHead>{t('deviceSync.review.columns.holder')}</TableHead>
              {/* Who answers for it, as on 信息不一致 (2026-10-17): their
                  MDM 跟进 has it. */}
              <TableHead>{t('fields.owner')}</TableHead>
              {/* Who said so and when beside the reason, not under it
                  (2026-10-16), and in one column (2026-10-21), so the row's
                  恢复 stays in view. */}
              {view === 'exempted' ? (
                <>
                  <TableHead>{t('deviceSync.review.columns.reason')}</TableHead>
                  <TableHead>{t('deviceSync.review.columns.marked')}</TableHead>
                </>
              ) : null}
              {permissions.update ? (
                <TableHead className='text-right'>
                  {t('common.actions')}
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <CellText>
                    <RecordLink
                      to={`/devices/${row.id}`}
                      className='font-medium text-link'
                    >
                      {deviceLabel(row)}
                    </RecordLink>
                  </CellText>
                </TableCell>
                <TableCell className='tabular-nums'>
                  {row.serialNo ?? '—'}
                </TableCell>
                <TableCell>
                  <CellText className='max-w-56'>
                    {row.modelId
                      ? (names.models?.get(row.modelId) ?? '…')
                      : '—'}
                  </CellText>
                </TableCell>
                <TableCell>
                  <CellText className='max-w-48'>
                    {row.assigneeType && row.assigneeId ? (
                      <HolderLink
                        holderType={row.assigneeType}
                        holderId={row.assigneeId}
                      />
                    ) : (
                      '—'
                    )}
                  </CellText>
                </TableCell>
                <TableCell>
                  <CellText className='max-w-48'>
                    {row.ownerId ? (names.users?.get(row.ownerId) ?? '…') : '—'}
                  </CellText>
                </TableCell>
                {view === 'exempted' ? (
                  <>
                    {/* The reason takes what room the row has left, cut
                        short only past it (2026-10-22). */}
                    <TableCell className='w-full max-w-0'>
                      <CellText className='max-w-none'>{row.reason}</CellText>
                    </TableCell>
                    <TableCell className='text-muted-foreground tabular-nums'>
                      <CellText className='max-w-none'>
                        {marked(
                          row.exemptedById
                            ? (names.users?.get(row.exemptedById) ?? '…')
                            : null,
                          row.exemptedAt,
                        )}
                      </CellText>
                    </TableCell>
                  </>
                ) : null}
                {permissions.update ? (
                  <TableCell>
                    <RowActions
                      advice={
                        view === 'unmanaged'
                          ? advice.get(adviceKey(row.id, 'unmanaged'))
                          : undefined
                      }
                      error={rowFailure(action, row.id, {
                        open: Boolean(exempting),
                      })}
                      actions={[
                        view === 'exempted'
                          ? {
                              label: t('deviceSync.review.restore'),
                              disabled: action.isPending,
                              onSelect: () =>
                                action.mutate({
                                  kind: 'unexempt',
                                  deviceId: row.id,
                                }),
                            }
                          : {
                              label: t('deviceSync.review.exempt'),
                              onSelect: () => {
                                // The reason MDM 跟进 gave, when it
                                // suggested this.
                                const suggested = advice.get(
                                  adviceKey(row.id, 'unmanaged'),
                                );
                                setReason(
                                  suggested?.action === 'exempt'
                                    ? (suggested.reason ?? '')
                                    : '',
                                );
                                action.reset();
                                setExempting(row);
                              },
                            },
                      ]}
                    />
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ConfirmDialog
        open={Boolean(exempting)}
        onOpenChange={(open) => !open && setExempting(undefined)}
        title={t('deviceSync.review.exemptTitle')}
        description={t('deviceSync.review.exemptDescription', {
          name: exempting ? deviceLabel(exempting) : '',
        })}
        busy={action.isPending}
        error={action.error}
        confirmDisabled={!reason.trim()}
        onConfirm={() => {
          if (!exempting || !reason.trim()) return;
          action.mutate(
            { kind: 'exempt', deviceId: exempting.id, reason: reason.trim() },
            { onSuccess: () => setExempting(undefined) },
          );
        }}
      >
        <div className='flex flex-col gap-2'>
          <Label htmlFor='exempt-reason'>{t('deviceSync.review.reason')}</Label>
          <Textarea
            id='exempt-reason'
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t('deviceSync.review.exemptPlaceholder')}
          />
        </div>
      </ConfirmDialog>
    </>
  );
}

/**
 * Platform records off the register: the ones nobody has decided on, with
 * 补登记 / 关联到已有设备 / 不纳入台账, or the ones kept off, with 恢复.
 */
/**
 * The platform's maker and model, the maker left out when the model already
 * starts with it, as Intune's often does ("HP ZHAN66 16+ G1i").
 */
function platformModel(
  manufacturer: string | null,
  model: string | null,
): string {
  if (!model) return manufacturer ?? '—';
  if (
    !manufacturer ||
    model.toLowerCase().startsWith(manufacturer.toLowerCase())
  )
    return model;
  return `${manufacturer} ${model}`;
}

const NONE_UNLINKED: readonly Unlinked[] = [];

function RecordsView({
  view,
  unlinked = NONE_UNLINKED,
  onUnlinked,
}: {
  readonly view: 'unregistered' | 'silent' | 'ignored';
  /** Registered from a record and not linked to it yet, on either list. */
  readonly unlinked?: readonly Unlinked[];
  readonly onUnlinked?: (
    change: (current: readonly Unlinked[]) => readonly Unlinked[],
  ) => void;
}): ReactElement {
  const { t } = useTranslation();
  const review = useDeviceReview(view);
  const linkedRecords = useDeviceReview('linked');
  const action = useDeviceReviewAction();
  // The link that completes 补登记, apart from the rows' own decisions.
  const registeredLink = useDeviceReviewAction();
  const permissions = useDevicePermissions();
  const [linking, setLinking] = useState<UnregisteredDevice>();
  const [target, setTarget] = useState<string | null>(null);
  // Read once, for how long ago the platform last heard from a record.
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [now] = useState(() => Date.now());
  const [ignoring, setIgnoring] = useState<UnregisteredDevice>();
  const [reason, setReason] = useState('');
  const advice = useAdvice();
  const rows = review.data ?? [];
  const people = useReferenceNames([
    {
      collection: 'users',
      ids: rows.flatMap((row) => (row.ignoredById ? [row.ignoredById] : [])),
    },
  ]);
  // 补登记: the device list's own create form, filled with what the
  // platform knows; the new device is linked by its serial when saved.
  // 补登记 opens 创建设备 here (2026-10-15), filled with all the platform
  // record gives: serial, name, model and with it category and maker, the
  // maker by name otherwise, the user's department, and a note of where it
  // came from. Saved, the device is linked by its serial and the row goes.
  const [registering, setRegistering] = useState<UnregisteredDevice>();
  // What was just put right, with the way to it: the row itself is gone —
  // registered, or linked (2026-10-16), and whether it now differs.
  const [done, setDone] = useState<{
    readonly kind: 'registered' | 'linked';
    readonly record: ItamRecord;
    readonly differs?: boolean;
  }>();
  const picked = useItamRecord(DEVICES_PATH, target ?? undefined);
  // The platform records that device already has.
  const pickedRecords = useManagedDevices(target ?? undefined);
  const settings = useItamSettings();
  const queryClient = useQueryClient();
  const registerValues = (row: UnregisteredDevice) => {
    const notes = [
      t('deviceSync.review.registerNotes.source', {
        source: t(`deviceSync.sources.${row.source}`),
      }),
      row.userName
        ? t('deviceSync.review.registerNotes.user', { user: row.userName })
        : null,
      row.osName
        ? t('deviceSync.review.registerNotes.os', {
            os: [row.osName, row.osVersion].filter(Boolean).join(' '),
          })
        : null,
    ]
      .filter(Boolean)
      .join(t('deviceSync.review.registerNotes.separator'));
    return Object.fromEntries(
      Object.entries({
        serialNo: row.serialNo,
        name: row.deviceName,
        modelId: row.suggestedModelId,
        categoryId: row.suggestedCategoryId,
        manufacturerId: row.suggestedManufacturerId,
        departmentId: row.suggestedDepartmentId,
        locationId: row.suggestedLocationId,
        // In use by the platform's primary user when they are a person on
        // the register (2026-10-16): otherwise it would be saved 库存中
        // and come straight back as 状态不符.
        ...(row.personId
          ? { startStatus: 'inUse', assigneeId: row.personId }
          : {}),
        notes,
      }).filter(([, value]) => Boolean(value)),
    );
  };
  /**
   * Links a device just registered to the record it came from. Only then is
   * it done (2026-12-24): one that fails says so, and is tried again on the
   * device already made rather than by registering another.
   */
  const linkRegistered = async (
    row: UnregisteredDevice,
    record: ItamRecord,
  ) => {
    const others = (current: readonly Unlinked[]) =>
      current.filter((entry) => entry.row.id !== row.id);
    try {
      await registeredLink.mutateAsync({
        kind: 'link',
        managedId: row.id,
        deviceId: String(record.id),
      });
      onUnlinked?.(others);
      setDone({ kind: 'registered', record });
    } catch (error) {
      // Read again before saying so: a serial both have was linked as the
      // device was made, whatever became of this request.
      await queryClient.invalidateQueries({
        queryKey: ['itam', DEVICE_SYNC_PATH],
      });
      onUnlinked?.((current) => [...others(current), { row, record, error }]);
    }
  };
  // Failed links whose record turned out to be the device's already: done, and
  // off the list for good. Only left out while the link stands, one unlinked
  // by hand later came back as a failure, its record no longer to register.
  useEffect(() => {
    const settled = failedLinks(unlinked, linkedRecords.data, true);
    if (view !== 'unregistered' || settled.length === 0) return;
    onUnlinked?.((current) =>
      current.filter((entry) => !settled.includes(entry)),
    );
    setDone({ kind: 'registered', record: settled[settled.length - 1].record });
  }, [view, unlinked, linkedRecords.data, onUnlinked]);
  if (review.isLoading) return <Skeleton className='h-40 w-full rounded-xl' />;
  const registerDialog = (
    <DeviceCreateDialog
      open={Boolean(registering)}
      onOpenChange={(open) => !open && setRegistering(undefined)}
      initial={registering ? registerValues(registering) : undefined}
      // The serial links the new device to this record once saved, so it
      // is not to be changed here (2026-10-16); without one, it is typed.
      locked={
        registering?.serialNo
          ? { serialNo: 'deviceSync.review.serialFromPlatform' }
          : undefined
      }
      // The record it was registered from is linked to it at once
      // (2026-10-16): matching by serial leaves a record a person once
      // unlinked alone, and this one is the new device's own.
      onCreated={async (created) => {
        if (!registering) return;
        onUnlinked?.((current) => [
          ...current,
          { row: registering, record: created },
        ]);
        await linkRegistered(registering, created);
      }}
    />
  );
  // Under the tab's own list alone: the two lists that register share them.
  const toRetry =
    view === 'unregistered'
      ? failedLinks(unlinked, linkedRecords.data, false)
      : [];
  // What was just registered, with the way to it: the row itself is gone.
  const notice = (
    <>
      {toRetry.map(({ row, record, error }) => (
        <Alert key={row.id} variant='destructive'>
          <CircleAlert aria-hidden />
          <AlertDescription className='space-y-2'>
            <p>
              {t('deviceSync.review.registeredNotLinked', {
                device: [record.deviceNo, record.name]
                  .filter(Boolean)
                  .map(String)
                  .join(' / '),
                record: row.deviceName ?? row.externalId,
              })}{' '}
              {failureText(error)}
            </p>
            <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
              <PendingButton
                variant='outline'
                busy={registeredLink.isPending}
                onClick={() => void linkRegistered(row, record)}
              >
                {t('deviceSync.review.retryLink')}
              </PendingButton>
              <RecordLink to={`/devices/${String(record.id)}`}>
                {t('common.view')}
              </RecordLink>
            </div>
          </AlertDescription>
        </Alert>
      ))}
      {done ? (
        <p className='text-sm'>
          {t(
            done.kind === 'registered'
              ? 'deviceSync.review.registered'
              : 'deviceSync.review.linked',
          )}{' '}
          <RecordLink to={`/devices/${String(done.record.id)}`}>
            {[done.record.deviceNo, done.record.name]
              .filter(Boolean)
              .map(String)
              .join(' / ')}
          </RecordLink>
          {done.differs ? (
            <span className='text-warning-foreground'>
              {' '}
              {t('deviceSync.review.linkedDiffers')}
            </span>
          ) : null}
        </p>
      ) : null}
    </>
  );
  const conflicts =
    linking && picked.data && target
      ? linkConflicts(
          picked.data,
          linking,
          settings.data?.deviceSync,
          now,
          pickedRecords.data?.data ?? [],
        )
      : [];
  const suggestedFor = (row: UnregisteredDevice) =>
    view === 'unregistered'
      ? advice.get(adviceKey(row.id, 'unregistered'))
      : undefined;
  // 补登记 leads when it can be done, 关联 otherwise; the rest under "···"
  // (2026-10-21). Each as the reader may carry it out.
  const actionsFor = (
    row: UnregisteredDevice,
  ): readonly (RowAction | false)[] => {
    if (view === 'ignored')
      return [
        // The rule brings a personal device back, not a row.
        Boolean(permissions.create) &&
          !row.ignoredByRule && {
            label: t('deviceSync.review.restore'),
            disabled: action.isPending,
            onSelect: () =>
              action.mutate({ kind: 'restore', managedId: row.id }),
          },
      ];
    // What MDM 跟进 suggested picks the button, and fills in the device or
    // the reason it gave.
    const suggested = suggestedFor(row);
    // Registered already, its link still to be made: that device is offered
    // to link, and another is not made.
    const made = unlinked.find((entry) => entry.row.id === row.id)?.record;
    // A serial already on the register would be refused as a duplicate: that
    // record is linked, not registered (2026-10-16).
    const register = Boolean(
      permissions.create &&
      permissions.update &&
      !made &&
      row.matchState === 'unlinked' &&
      row.candidates.length === 0,
    ) && {
      label: t('deviceSync.review.register'),
      onSelect: () => {
        setDone(undefined);
        setRegistering(row);
      },
    };
    const link = Boolean(permissions.update) && {
      label: t('deviceSync.review.link'),
      onSelect: () => {
        setTarget(
          (made ? String(made.id) : null) ??
            (suggested?.action === 'link' ? suggested.target : null) ??
            row.candidates[0]?.id ??
            null,
        );
        action.reset();
        setLinking(row);
      },
    };
    const ignore = Boolean(permissions.create) && {
      label: t('deviceSync.review.ignore'),
      onSelect: () => {
        setReason(
          suggested?.action === 'ignore' ? (suggested.reason ?? '') : '',
        );
        action.reset();
        setIgnoring(row);
      },
    };
    return suggested?.action === 'ignore'
      ? [ignore, register, link]
      : suggested?.action === 'link'
        ? [link, register, ignore]
        : [register, link, ignore];
  };
  // Whoever may do nothing here has no column of nothing (2026-12-24).
  const acts = Boolean(
    permissions.create || (view !== 'ignored' && permissions.update),
  );
  if (rows.length === 0)
    return (
      <>
        {notice}
        <Empty />
        {registerDialog}
      </>
    );
  return (
    <>
      {notice}
      {registerDialog}
      <div className='overflow-x-auto rounded-lg border border-border bg-card'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('deviceSync.fields.deviceName')}</TableHead>
              <TableHead>{t('fields.serialNo')}</TableHead>
              <TableHead>
                {t('deviceSync.review.columns.platformModel')}
              </TableHead>
              <TableHead>{t('deviceSync.fields.user')}</TableHead>
              {view === 'ignored' ? (
                <>
                  <TableHead>{t('deviceSync.review.columns.reason')}</TableHead>
                  <TableHead>{t('deviceSync.review.columns.marked')}</TableHead>
                </>
              ) : (
                <TableHead>{t('deviceSync.fields.lastSync')}</TableHead>
              )}
              {acts ? (
                <TableHead className='text-right'>
                  {t('common.actions')}
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  {/* The name gives way; where it is reported, its tag and
                      the console link stay. */}
                  <CellText>
                    <span className='flex min-w-0 items-center gap-2 [&>*]:shrink-0'>
                      <span className='min-w-0 shrink! truncate'>
                        <RecordName row={row} />
                      </span>
                      {/* Which platforms report it: one row per device. */}
                      <span className='text-xs text-muted-foreground'>
                        {row.sources
                          .map((source) => t(`deviceSync.sources.${source}`))
                          .join(' · ')}
                      </span>
                      {row.ownership === 'personal' ? (
                        <Badge variant='outline'>
                          {t('deviceSync.ownership.personal')}
                        </Badge>
                      ) : null}
                      {row.consoleUrl ? (
                        <a
                          href={row.consoleUrl}
                          target='_blank'
                          rel='noreferrer'
                          aria-label={t('deviceSync.openIn', {
                            source: t(`deviceSync.sources.${row.source}`),
                          })}
                          className='text-muted-foreground underline-offset-4 hover:underline'
                        >
                          <ExternalLink className='size-3.5' />
                        </a>
                      ) : null}
                    </span>
                  </CellText>
                </TableCell>
                <TableCell className='tabular-nums'>
                  {row.serialNo ?? '—'}
                  {row.matchState === 'ambiguous' ? (
                    <span className='block text-xs text-warning-foreground'>
                      {t('deviceSync.review.sharedSerial', {
                        count: row.candidates.length,
                      })}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell>
                  <CellText className='max-w-56'>
                    {platformModel(row.manufacturer, row.model)}
                  </CellText>
                </TableCell>
                <TableCell>
                  <CellText className='max-w-48'>
                    {row.personId ? (
                      <HolderLink holderType='person' holderId={row.personId} />
                    ) : (
                      (row.userName ?? '—')
                    )}
                  </CellText>
                </TableCell>
                {view === 'ignored' ? (
                  <>
                    <TableCell className='w-full max-w-0'>
                      <CellText className='max-w-none'>
                        {row.ignoredByRule
                          ? t('deviceSync.review.byRule')
                          : row.ignoreReason}
                      </CellText>
                    </TableCell>
                    {/* A personal device is kept off by the rule, not by
                        anybody, on no particular day. */}
                    <TableCell className='text-muted-foreground tabular-nums'>
                      <CellText className='max-w-none'>
                        {marked(
                          row.ignoredById
                            ? (people.users?.get(row.ignoredById) ?? '…')
                            : null,
                          row.ignoredAt,
                        )}
                      </CellText>
                    </TableCell>
                  </>
                ) : (
                  <TableCell className='tabular-nums'>
                    {formatDate(row.lastSyncAt, true)}
                  </TableCell>
                )}
                {acts ? (
                  <TableCell>
                    <RowActions
                      advice={suggestedFor(row)}
                      error={rowFailure(action, row.id, {
                        open: Boolean(linking ?? ignoring),
                      })}
                      actions={actionsFor(row)}
                    />
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ConfirmDialog
        open={Boolean(linking)}
        onOpenChange={(open) => !open && setLinking(undefined)}
        title={t('deviceSync.review.linkTitle')}
        description={t('deviceSync.review.linkDescription', {
          name: linking?.deviceName ?? linking?.externalId ?? '',
        })}
        busy={action.isPending}
        error={action.error}
        confirmDisabled={!target}
        onConfirm={() => {
          if (!linking || !target) return;
          const record = picked.data;
          const differs = conflicts.some(
            (conflict) =>
              conflict === 'userMismatch' ||
              conflict === 'statusMismatch' ||
              conflict === 'stale',
          );
          action.mutate(
            { kind: 'link', managedId: linking.id, deviceId: target },
            {
              onSuccess: () => {
                setLinking(undefined);
                onUnlinked?.((current) =>
                  current.filter((entry) => entry.row.id !== linking.id),
                );
                if (record) setDone({ kind: 'linked', record, differs });
              },
            },
          );
        }}
      >
        <div className='flex flex-col gap-2'>
          {linking && linking.candidates.length > 0 ? (
            <div className='flex flex-col gap-1'>
              <Label>{t('deviceSync.review.candidates')}</Label>
              {linking.candidates.map((candidate) => (
                <label
                  key={candidate.id}
                  className='flex items-center gap-2 text-sm'
                >
                  {/* ui-component-exception: a native radio as the marker of a whole clickable candidate row */}
                  <input
                    type='radio'
                    name='candidate'
                    checked={target === candidate.id}
                    onChange={() => setTarget(candidate.id)}
                  />
                  {candidate.label}
                </label>
              ))}
            </div>
          ) : null}
          <Label>{t('deviceSync.review.pickDevice')}</Label>
          <ReferenceSelect
            reference={{ collection: 'devices' }}
            value={target}
            onChange={(value) => setTarget(value)}
            initialSearch={linking?.serialNo ?? ''}
          />
          {linking && picked.data && target ? (
            <LinkPreview
              device={picked.data}
              row={linking}
              conflicts={conflicts}
            />
          ) : null}
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(ignoring)}
        onOpenChange={(open) => !open && setIgnoring(undefined)}
        title={t('deviceSync.review.ignoreTitle')}
        description={t('deviceSync.review.ignoreDescription', {
          name: ignoring?.deviceName ?? ignoring?.externalId ?? '',
        })}
        busy={action.isPending}
        error={action.error}
        confirmDisabled={!reason.trim()}
        onConfirm={() => {
          if (!ignoring || !reason.trim()) return;
          action.mutate(
            { kind: 'ignore', managedId: ignoring.id, reason: reason.trim() },
            { onSuccess: () => setIgnoring(undefined) },
          );
        }}
      >
        <div className='flex flex-col gap-2'>
          <Label htmlFor='ignore-reason'>{t('deviceSync.review.reason')}</Label>
          <Textarea
            id='ignore-reason'
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t('deviceSync.review.reasonPlaceholder')}
          />
        </div>
      </ConfirmDialog>
    </>
  );
}
