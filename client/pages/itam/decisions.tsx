import { useTranslation } from '@nocobase/i18n/client';
import {
  ArrowLeft,
  MonitorCheck,
  Recycle,
  ShoppingCart,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { ApprovalReviewCard } from '@/components/itam/ai/approval-review';
import { PageHeader } from '@/components/itam/page-header';
import { PagePane, RecordPane } from '@/components/itam/record-drawer-body';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { useInbox, type AgentRun } from '@/lib/itam/agents';
import { OpenFullPageContext } from '@/lib/itam/detail-chrome';
import {
  FollowUpFocusContext,
  followUpPlace,
  followUpTitle,
} from '@/lib/itam/device-sync-followup';
import { relativeTime } from '@/lib/itam/format';
import { lazyChunk } from '@/lib/chunk-reload';
import { cn } from '@/lib/utils';

/**
 * 待决定 (2026-12-22, as NocoCRM's `pages/crm-decisions.tsx`): what the work
 * agents found in the background and left for the reader to decide —
 * 审批助手's reviews and the MDM 差异跟进 — on a page of its own, apart from
 * the notifications, which are the in-app plugin's inbox (`inbox.tsx`). The
 * list on the left, those not handled under their heading and counted, then
 * those handled in the last 30 days; the chosen one on the right, in the
 * address (`?entry=`), decided there as on its own page. Beside the list the
 * first waiting is open until one is chosen, and stays open once decided.
 * Until then they were 收件箱's AI 建议 tab, beside its 通知.
 */

const ENTRY_PARAM = 'entry';
// The server lists those handled in the last 30 days (`AgentRuns.inbox`).
const HANDLED_DAYS = 30;

// MDM 核对, shown beside an MDM 跟进: loaded when one is opened.
const DeviceSyncReviewPage = lazyChunk(() => import('./device-sync.js'));

/**
 * The runs the page lists. An MDM 跟进 run again is listed among the
 * handled, as replaced (2026-10-21): the card goes down there rather than
 * out of sight. One replaced before it worked anything out says nothing
 * (2026-10-22): it is left out.
 */
function listed(
  data: ReturnType<typeof useInbox>['data'],
): readonly AgentRun[] {
  return [...(data?.open ?? []), ...(data?.handled ?? [])].filter(
    (run) => run.status !== 'superseded' || run.result !== null,
  );
}

// An MDM 跟进 carried out with items left by hand waits still (2026-10-22).
const isOpen = (run: AgentRun): boolean =>
  run.status === 'pending' ||
  run.status === 'running' ||
  run.status === 'failed' ||
  (run.leftToDo ?? 0) > 0;

export default function DecisionsPage(): ReactElement {
  const { t } = useTranslation();
  const inbox = useInbox();
  const [params, setParams] = useSearchParams();
  const items = listed(inbox.data);
  const waiting = items.filter(isOpen);
  const handled = items.filter((run) => !isOpen(run));
  const chosen = params.get(ENTRY_PARAM);
  // Beside the list, the first is open until one is chosen. It is kept once
  // open, so deciding it does not take it from under the reader.
  const [first, setFirst] = useState<string | null>(null);
  if (!first && waiting[0]) setFirst(waiting[0].id);
  const shown = chosen ?? first;
  const choose = (id: string | null): void => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set(ENTRY_PARAM, id);
      else next.delete(ENTRY_PARAM);
      return next;
    });
  };
  return (
    <div className='flex h-full min-h-0 flex-col'>
      <div className='shrink-0 border-b px-6 py-5'>
        <PageHeader
          title={t('decisions.title')}
          description={t('decisions.description')}
        />
      </div>
      {inbox.isLoading ? (
        <div className='p-6'>
          <Skeleton className='h-16 w-full rounded-lg lg:w-[26rem]' />
        </div>
      ) : inbox.error && !inbox.data ? (
        <p className='p-6 text-sm text-destructive'>{inbox.error.message}</p>
      ) : !items.length ? (
        <p className='p-8 text-center text-sm text-muted-foreground'>
          {t('decisions.empty')}
        </p>
      ) : (
        <div className='flex min-h-0 flex-1'>
          {/* Narrow, the list or the chosen one at a time. */}
          <div
            className={cn(
              'scrollbar-none min-h-0 w-full overflow-y-auto border-r bg-sidebar/60 px-2 pb-3 lg:w-[26rem] lg:shrink-0',
              chosen && 'max-lg:hidden',
            )}
          >
            <DecisionList
              waiting={waiting}
              handled={handled}
              selectedId={shown}
              onSelect={choose}
            />
          </div>
          <div
            className={cn(
              'min-h-0 min-w-0 flex-1 overflow-y-auto',
              !chosen && 'max-lg:hidden',
            )}
          >
            <DecisionDetail
              run={items.find((run) => run.id === shown)}
              onBack={() => choose(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** What a run is about: the request, or the differences a sync left. */
function titleOf(run: AgentRun, t: Translate): string {
  if (run.agent === 'deviceSync') return followUpTitle(run, t);
  return run.title ?? run.subjectId;
}

/** The kind of what a run is about, with its menu icon. */
function kindOf(
  run: AgentRun,
  t: Translate,
): { readonly icon: LucideIcon; readonly label: string } {
  if (run.agent === 'deviceSync')
    return { icon: MonitorCheck, label: t('deviceSyncRun.title') };
  return run.subjectType === 'disposals'
    ? { icon: Recycle, label: t('disposals.object') }
    : { icon: ShoppingCart, label: t('procurement.object') };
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
 * The suggestions, as NocoCRM's `DecisionList` draws them: those waiting
 * under 未处理 with their count, then those handled under 已处理, each
 * heading over a rule across the column and held at its top while its group
 * scrolls under it. Each card reads in two lines — what it is about, with
 * its kind and time at the right, then where it stands — and only the one
 * chosen carries the bar in the gutter. A handled one steps back by its
 * name and says first what became of it.
 */
export function DecisionList({
  waiting,
  handled,
  selectedId,
  onSelect,
}: {
  readonly waiting: readonly AgentRun[];
  readonly handled: readonly AgentRun[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
}): ReactElement {
  const { t, i18n } = useTranslation();
  // A review the reader redid is replaced, not handled elsewhere.
  const redone = new Set(handled.map((run) => run.revisesId).filter(Boolean));
  const heading = (id: string, label: ReactNode, count?: number) => (
    <h2
      id={id}
      className='sticky top-0 z-10 -mx-2 h-9 border-b border-border bg-card'
    >
      <span className='flex h-full items-center px-5 text-sm font-medium text-foreground'>
        {label}
        {count === undefined ? null : (
          // As the menu draws its counts: a round grey pill.
          <span className='ml-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground/8 px-1.5 text-xs font-medium tabular-nums dark:bg-foreground/15'>
            {count}
          </span>
        )}
      </span>
    </h2>
  );
  const row = (run: AgentRun) => {
    const selected = run.id === selectedId;
    const decided = !isOpen(run);
    const kind = kindOf(run, t);
    const Kind = kind.icon;
    const summary = run.result?.summary;
    return (
      <li key={run.id}>
        {/* ui-component-exception: a whole two-line list row that selects the suggestion */}
        <button
          type='button'
          data-decision-item=''
          aria-current={selected ? 'true' : undefined}
          onClick={() => onSelect(run.id)}
          className={cn(
            'relative flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-[background-color,border-color]',
            selected
              ? 'border-border bg-card shadow-xs'
              : 'border-transparent hover:bg-accent/60',
          )}
        >
          <span
            aria-hidden='true'
            className={cn(
              'absolute top-3 bottom-3 left-0 w-0.5 rounded-full',
              selected ? 'bg-primary' : 'bg-transparent',
            )}
          />
          <Kind
            aria-hidden='true'
            className='mt-0.5 size-4 shrink-0 text-muted-foreground'
          />
          <span className='grid min-w-0 flex-1 gap-1'>
            <span className='flex min-w-0 items-baseline gap-1.5'>
              <span
                className={cn(
                  'min-w-0 truncate text-sm font-medium',
                  decided && 'text-muted-foreground',
                )}
              >
                {titleOf(run, t)}
              </span>
              <span className='ml-auto shrink-0 text-xs text-muted-foreground tabular-nums'>
                {kind.label} ·{' '}
                <time dateTime={run.updatedAt}>
                  {relativeTime(
                    run.updatedAt,
                    i18n.language,
                    t('comments.justNow'),
                  )}
                </time>
              </span>
            </span>
            {decided ? (
              <span className='line-clamp-1 text-xs leading-5.5 text-muted-foreground'>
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
            ) : (
              <span className='line-clamp-1 text-xs leading-5.5 text-muted-foreground'>
                {lineOf(run, t)}
              </span>
            )}
          </span>
        </button>
      </li>
    );
  };
  return (
    <div>
      <section
        aria-labelledby='decisions-waiting'
        className='-mx-2 space-y-2 border-b border-border px-2 pb-3'
      >
        {heading('decisions-waiting', t('decisions.waiting'), waiting.length)}
        {waiting.length ? (
          <ul className='space-y-0.5'>{waiting.map(row)}</ul>
        ) : (
          <p className='px-3 py-2 text-sm text-muted-foreground'>
            {t('decisions.empty')}
          </p>
        )}
      </section>
      {handled.length ? (
        <section
          aria-labelledby='decisions-handled'
          className='-mx-2 space-y-2 px-2 pb-3'
        >
          {heading('decisions-handled', t('decisions.handled'))}
          <ul className='space-y-0.5'>{handled.map(row)}</ul>
          {/* How far back they go, and where the older ones are. */}
          <p className='px-3 pt-1 text-xs text-muted-foreground'>
            {t('decisions.handledWindow', { days: HANDLED_DAYS })}
          </p>
        </section>
      ) : null}
    </div>
  );
}

/**
 * The chosen suggestion beside the list, or on a narrow screen in its place:
 * there the list and the entry take turns, so the entry leads back to the
 * list.
 */
export function DecisionDetail({
  run,
  onBack,
}: {
  readonly run: AgentRun | undefined;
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
      <DecisionDetailBody run={run} />
    </div>
  );
}

function DecisionDetailBody({
  run,
}: {
  readonly run: AgentRun | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (!run)
    return (
      <div className='flex h-full items-center justify-center p-6'>
        <Empty className='min-h-48'>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <Sparkles />
            </EmptyMedia>
            <EmptyTitle>{t('decisions.nothingPicked')}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      </div>
    );
  // MDM 核对 itself (2026-10-17), as a review shows its request: the page's
  // 等你决定 carries the picked suggestion however it ended (2026-10-22).
  if (run.agent === 'deviceSync')
    return (
      <div className='min-w-0'>
        <FollowUpFocusContext.Provider value={run.id}>
          <OpenFullPageContext.Provider value={(to) => void navigate(to)}>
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
  // The request itself: its own page, whose 等你决定 carries the review
  // while it waits on the reader. One already handled is no longer on the
  // page, so its card, folded to how it ended, sits above it.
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
