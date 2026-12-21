import {
  InboxPage as InboxBlock,
  infoCategory,
  todayCategory,
  type InboxCollectionCategory,
  type InboxCollectionInput,
  type InboxCollectionState,
  type InboxRegistry,
} from '@nocobase/app-plugin-notification-in-app/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  ArrowLeft,
  MonitorCheck,
  Recycle,
  ShoppingCart,
  Sparkles,
} from 'lucide-react';
import { lazy, useEffect, useMemo, useRef, type ReactElement } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';

import { ApprovalReviewCard } from '@/components/itam/ai/approval-review';
import {
  FollowUpFocusContext,
  followUpPlace,
  followUpTitle,
} from '@/lib/itam/device-sync-followup';
import {
  itamInboxSource,
  itamNoticeRenderer,
} from '@/components/itam/inbox-notices';
import { ItamInboxTabs } from '@/components/itam/inbox-tabs';
import { PagePane, RecordPane } from '@/components/itam/record-drawer-body';
import { OpenFullPageContext } from '@/lib/itam/detail-chrome';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { useInbox, type AgentRun } from '@/lib/itam/agents';
import { relativeTime } from '@/lib/itam/format';
import { cn } from '@/lib/utils';

/**
 * 收件箱 (2026-10-16, after NocoCRM's `pages/inbox.tsx`): the in-app
 * notification plugin's inbox page (since template 2.0; a copy of the UI
 * Library's inbox block before), its count in the menu the runs waiting on
 * the reader. Its two views are AI 建议 (first, the default, shown only
 * while there is one) and 通知 — the plugin's To do and All, relabelled —
 * as tabs over the list (`ItamInboxTabs`) in place of the plugin's rail.
 * Application change: its registry adds the work agents' suggestions
 * waiting on the reader — 审批审阅's reviews and MDM 跟进 — to the To do
 * view, as a collection category read from ITAM's API, listed waiting first
 * and then those handled lately, decided on the right with the same card as
 * on the request's page. The plugin's decision category is left out:
 * nothing in ITAM sends a notice of kind decision. `/notifications`, where
 * the bell led, opens here. ITAM's own notifications show the record they
 * are about under the detail pane's header, at the comment they concern
 * (`inbox-notices.ts`).
 */

const REVIEWS_CATEGORY = 'itam-reviews';
const REVIEW_PARAM = 'review';

export default function InboxPage(): ReactElement {
  const { t } = useTranslation();
  const label = t('agentInbox.category');
  const inbox = useInbox();
  const suggestions = reviewItems(inbox.data);
  const shown = suggestions.length > 0;
  const registry = useMemo<InboxRegistry>(
    () => ({
      renderers: [itamNoticeRenderer],
      feeds: [],
      categories: [
        ...(shown ? [reviewsCategory(label)] : []),
        todayCategory,
        infoCategory,
      ],
    }),
    [shown, label],
  );
  const [params] = useSearchParams();
  // Opened without a view, from the menu, on the suggestions for whoever
  // has any (the plugin's default is All, which the tabs name `view=all`);
  // an address picking a notification (`item`) stays on it.
  if (shown && !params.has('view') && !params.has('item')) {
    const next = new URLSearchParams(params);
    next.set('view', 'todo');
    return <Navigate replace to={{ search: `?${next.toString()}` }} />;
  }
  const waiting = suggestions.filter(
    (run) => run.status === 'pending' || (run.leftToDo ?? 0) > 0,
  ).length;
  return (
    // The views are ITAM's two tabs over the list (the list's footer, which
    // the plugin draws in the bar at the list's top), so the plugin's own
    // tabs and its kind filter, everything in that bar but ITAM's tabs, are
    // hidden; without suggestions there are no tabs and the whole bar goes.
    // Application change: the plugin's InboxPage has no option for either, so
    // this rests on its tabs' test id and on the footer sharing the kind
    // filter's row, which tests/client/itam-inbox-bar.test.ts holds the
    // plugin to (its 3.0.0-beta.2 moved both). The title starts where every
    // ITAM page's does, under the header's first icon, not the plugin's 8px
    // further in (2026-12-21).
    <div
      className={cn(
        'contents [&_div:has(>header>div>h1)]:px-6',
        shown
          ? '[&_[data-slot=tabs]:has(>[data-testid=nocobase-inbox-views])]:hidden [&_div:has(>[data-itam-inbox-tabs])>:not([data-itam-inbox-tabs])]:hidden [&_div:has(>div>[data-itam-inbox-tabs])]:border-b-0 [&_div:has(>div>[data-itam-inbox-tabs])]:p-0'
          : '[&_div:has(>[data-slot=tabs]>[data-testid=nocobase-inbox-views])]:hidden',
      )}
    >
      {/* The categories are fixed for a mounted inbox, whose collections are
          hooks: a change remounts it. The title stands alone, as 待办's
          does (2026-12-21); left out, the description would be the
          plugin's own sentence, so it is empty. */}
      <InboxBlock
        key={shown ? 'suggestions' : 'notifications'}
        registry={registry}
        source={itamInboxSource}
        title={t('navigation.inbox')}
        description=''
        listFooter={
          shown ? (
            <ItamInboxTabs
              labels={{
                todo: t('inbox.views.todo'),
                all: t('inbox.views.all'),
              }}
              registry={registry}
              waiting={waiting}
            />
          ) : undefined
        }
      />
    </div>
  );
}

/**
 * The runs the inbox lists. An MDM 跟进 run again is listed among the
 * handled, as replaced (2026-10-21): the card goes down there rather than
 * out of sight. One replaced before it worked anything out says nothing
 * (2026-10-22): it is left out.
 */
function reviewItems(
  data: ReturnType<typeof useInbox>['data'],
): readonly AgentRun[] {
  return [...(data?.open ?? []), ...(data?.handled ?? [])].filter(
    (run) => run.status !== 'superseded' || run.result !== null,
  );
}

function reviewsCategory(label: string): InboxCollectionCategory {
  return {
    type: 'collection',
    id: REVIEWS_CATEGORY,
    label: () => label,
    param: REVIEW_PARAM,
    params: [],
    // Only To do: in All the group would follow every notification loaded.
    views: ['todo'],
    useCollection: useReviewsCollection,
    Detail: ReviewDetail,
  };
}

// MDM 核对, shown beside an MDM 跟进: loaded when one is opened.
const DeviceSyncReviewPage = lazy(() => import('./device-sync.js'));

// An MDM 跟进 carried out with items left by hand waits still (2026-10-22).
const isOpen = (run: AgentRun): boolean =>
  run.status === 'pending' ||
  run.status === 'running' ||
  run.status === 'failed' ||
  (run.leftToDo ?? 0) > 0;

function useReviewsCollection({
  filter,
  selectedId,
  onSelect,
  params,
}: InboxCollectionInput): InboxCollectionState {
  const inbox = useInbox();
  // Each MDM 跟进 its own entry, the reader's devices' and the asset
  // managers' apart: they were one for a day (2026-10-21).
  const items = useMemo(() => reviewItems(inbox.data), [inbox.data]);
  const chosen = filter.kind === REVIEWS_CATEGORY;
  // Beside the list on a wide screen, the first suggestion stands open
  // before any pick, as the inbox's first item does; narrow, the list and
  // the entry take turns, so nothing opens by itself.
  const first = (chosen ? items : items.filter(isOpen))[0]?.id;
  const nothingOpen =
    filter.view === 'todo' && !selectedId && !params.get('item');
  // onSelect is a new function on every render of the inbox.
  const selectRef = useRef(onSelect);
  useEffect(() => {
    selectRef.current = onSelect;
  });
  useEffect(() => {
    if (!nothingOpen || !first) return;
    if (!window.matchMedia?.('(min-width: 64rem)').matches) return;
    selectRef.current(first);
  }, [nothingOpen, first]);
  const list = (
    <ReviewList
      items={items}
      selectedId={selectedId}
      onSelect={onSelect}
      loading={inbox.isLoading}
      error={inbox.error}
    />
  );
  return {
    // Shown while there is any, handled or not, so the way to the handled
    // ones stays in reach when nothing waits.
    count: items.length,
    loaded: !inbox.isLoading,
    // What waits on the reader is counted on the AI 建议 tab
    // (ItamInboxTabs), the plugin's counting only its in-app items.
    group: list,
    list,
  };
}

function ReviewList({
  items,
  selectedId,
  onSelect,
  loading,
  error,
}: {
  readonly items: readonly AgentRun[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly loading: boolean;
  readonly error: Error | null;
}): ReactElement | null {
  const { t, i18n } = useTranslation();
  if (loading) return <Skeleton className='h-16 w-full rounded-lg' />;
  if (error)
    return <p className='px-3 text-sm text-destructive'>{error.message}</p>;
  if (!items.length) return null;
  // A review the reader redid is replaced, not handled elsewhere.
  const redone = new Set(items.map((run) => run.revisesId).filter(Boolean));
  // As NocoCRM's inbox (2026-10-21): what waits, or a line saying nothing
  // does, then the handled ones under their heading and a rule, each led by
  // what became of it.
  const waiting = items.filter(isOpen);
  const handled = items.filter((run) => !isOpen(run));
  // Drawn as the notifications are (2026-10-22): the card pulled out by its
  // padding so its words start under the tabs' icons, a bar in the gutter
  // for what waits, the title and the time, then one line; its kind as the
  // menu icon of what it is about, rather than a line of its own.
  const row = (run: AgentRun) => {
    const open = isOpen(run);
    const selected = run.id === selectedId;
    const summary = run.result?.summary;
    const Kind =
      run.agent === 'deviceSync'
        ? MonitorCheck
        : run.subjectType === 'disposals'
          ? Recycle
          : ShoppingCart;
    return (
      // ui-component-exception: the row reaches past the list's padding so its hover lines up with the list edge
      <li
        key={run.id}
        className='-mx-[calc(--spacing(3)+1px)] w-[calc(100%+--spacing(6)+2px)]'
      >
        {/* ui-component-exception: a whole multi-line list row that selects the decision */}
        <button
          type='button'
          data-decision-item=''
          aria-current={selected ? 'true' : undefined}
          onClick={() => onSelect(run.id)}
          className={cn(
            'relative grid w-full gap-1 rounded-lg border border-transparent p-3 text-left transition-[background-color,opacity] duration-200',
            selected ? 'bg-hover' : 'hover:bg-hover',
            !open && 'opacity-55',
          )}
        >
          <span
            aria-hidden='true'
            className={cn(
              'absolute top-3 bottom-3 -left-px w-0.5 rounded-full',
              selected
                ? 'bg-primary'
                : open
                  ? 'bg-warning-foreground'
                  : 'bg-transparent',
            )}
          />
          <span className='flex min-w-0 items-baseline gap-1.5'>
            <Kind
              className='size-3.5 shrink-0 self-center text-muted-foreground'
              role='img'
              aria-label={
                run.agent === 'deviceSync'
                  ? t('deviceSyncRun.title')
                  : t('review.title')
              }
            />
            <span className='min-w-0 truncate text-sm font-medium'>
              {titleOf(run, t)}
            </span>
            <time
              className='ml-auto shrink-0 text-xs text-muted-foreground tabular-nums'
              dateTime={run.updatedAt}
            >
              {relativeTime(
                run.updatedAt,
                i18n.language,
                t('comments.justNow'),
              )}
            </time>
          </span>
          {open ? (
            <span className='line-clamp-1 text-xs text-muted-foreground'>
              {lineOf(run, t)}
            </span>
          ) : (
            <span className='line-clamp-1 text-xs text-muted-foreground'>
              <Badge
                variant='secondary'
                className={
                  run.status === 'accepted'
                    ? 'bg-success text-success-foreground'
                    : undefined
                }
              >
                {redone.has(run.id) ? t('review.redone') : lineOf(run, t)}
              </Badge>
              {summary ? ` ${summary}` : null}
            </span>
          )}
        </button>
      </li>
    );
  };
  return (
    <section
      className='flex flex-col gap-1'
      aria-label={t('agentInbox.category')}
    >
      {waiting.length ? (
        <ul className='flex flex-col gap-0.5'>{waiting.map(row)}</ul>
      ) : (
        <p className='py-2 text-sm text-muted-foreground'>
          {t('agentInbox.nothingWaiting')}
        </p>
      )}
      {handled.length ? (
        <div className='flex flex-col gap-1 pt-4'>
          <h3 className='border-b border-border pb-1.5 text-xs font-medium text-muted-foreground'>
            {t('agentInbox.handled')}
          </h3>
          <ul className='flex flex-col gap-0.5'>{handled.map(row)}</ul>
        </div>
      ) : null}
    </section>
  );
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** What a run is about: the request, or the differences a sync left. */
function titleOf(run: AgentRun, t: Translate): string {
  if (run.agent === 'deviceSync') return followUpTitle(run, t);
  return run.title ?? run.subjectId;
}

/** One line saying where a run stands. */
function lineOf(run: AgentRun, t: Translate): string {
  if (run.agent === 'deviceSync') {
    if (run.status === 'running') return t('deviceSyncRun.working');
    if (run.leftToDo)
      return t('deviceSyncRun.notesLeft', { count: run.leftToDo });
    if (run.status === 'accepted')
      return t(
        run.decision === 'settled'
          ? 'deviceSyncRun.allHandledBelow'
          : 'deviceSyncRun.accepted',
      );
    if (run.status === 'superseded') return t('deviceSyncRun.superseded');
    if (run.status === 'pending') return run.result?.summary ?? '';
  }
  if (run.status === 'running') return t('review.working');
  if (run.status === 'failed')
    return t(`review.failed.${run.failure ?? 'failed'}`, {
      defaultValue: t('review.failed.failed'),
    });
  if (run.status === 'accepted')
    return t(`review.decided.${run.decision ?? 'approved'}`);
  if (run.status === 'dismissed')
    return t(
      run.agent === 'deviceSync'
        ? 'deviceSyncRun.setAside'
        : 'review.dismissed',
    );
  if (run.status === 'superseded') return t('review.superseded');
  return run.agent === 'approvalReview' && run.result
    ? `${t(`review.recommendation.${run.result.recommendation}`)} · ${run.result.summary}`
    : '';
}

/**
 * A suggestion beside the list, or on a narrow screen in its place: there
 * the list and the entry take turns, so the entry leads back to the list,
 * as the inbox's own items do.
 */
export function ReviewDetail({
  id,
  onBack,
}: {
  readonly id: string | null;
  readonly onBack: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className='min-w-0'>
      <div className='px-4 pt-3 lg:hidden'>
        <Button variant='ghost' size='sm' className='-ml-1.5' onClick={onBack}>
          <ArrowLeft data-icon='inline-start' />
          {t('common.backToList')}
        </Button>
      </div>
      <ReviewDetailBody id={id} />
    </div>
  );
}

function ReviewDetailBody({
  id,
}: {
  readonly id: string | null;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const inbox = useInbox();
  const run = [
    ...(inbox.data?.open ?? []),
    ...(inbox.data?.handled ?? []),
  ].find((item) => item.id === id);
  // As the notifications' pane says it (2026-10-22): centred, with the
  // suggestions' sparkle.
  if (!run)
    return (
      <div className='flex h-full items-center justify-center p-6'>
        <Empty className='min-h-48'>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <Sparkles />
            </EmptyMedia>
            <EmptyTitle>{t('agentInbox.nothingPicked')}</EmptyTitle>
            <EmptyDescription>
              {t('agentInbox.nothingPickedHint')}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  // MDM 核对 itself (2026-10-17), as a review shows its request: the page's
  // 等你决定 carries the picked suggestion however it ended (2026-10-22;
  // a handled one had its own card above the page, saying it twice).
  if (run.agent === 'deviceSync')
    return (
      <div className='min-w-0'>
        {/* The page's 等你决定 shows the picked run alone; 打开 leads to
            the page itself (2026-10-21). */}
        <FollowUpFocusContext.Provider value={run.id}>
          <OpenFullPageContext.Provider value={(to) => void navigate(to)}>
            {/* On its own tab (2026-10-22). */}
            <PagePane
              key={run.id}
              to={`/device-sync?view=${followUpPlace(run).tab}`}
              page={DeviceSyncReviewPage}
              onLeave={(path) => void navigate(path)}
            />
          </OpenFullPageContext.Provider>
        </FollowUpFocusContext.Provider>
      </div>
    );
  const recordPath = `${run.subjectType === 'purchaseOrders' ? '/purchases' : '/disposals'}/${encodeURIComponent(run.subjectId)}`;
  // The request itself, as a notification shows its record (2026-10-16):
  // its own page, whose 等你决定 carries the review while it waits on the
  // reader. One already handled is no longer on the page, so its card,
  // folded to how it ended, sits above it.
  return (
    <div className='min-w-0'>
      {isOpen(run) ? null : (
        <div className='px-6 pt-6'>
          <ApprovalReviewCard key={run.id} run={run} />
        </div>
      )}
      <OpenFullPageContext.Provider value={(to) => void navigate(to)}>
        <RecordPane
          key={run.id}
          to={recordPath}
          onLeave={(path) => void navigate(path)}
          fallback={
            <p className='p-6 text-sm text-muted-foreground'>
              {t('common.notFound')}
            </p>
          }
        />
      </OpenFullPageContext.Provider>
    </div>
  );
}
