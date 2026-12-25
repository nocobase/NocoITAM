import { useTranslation } from '@nocobase/i18n/client';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronRight, RefreshCw, Sparkles } from 'lucide-react';
import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from 'react';
import { Link } from 'react-router';

import { Badge } from '#components/ui/badge';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';
import {
  useAskFollowUp,
  useResumeFollowUp,
  useDismissReview,
  useInbox,
  useSettleFollowUp,
  useOtherFollowUps,
  type DeviceSyncRun,
} from '@/lib/itam/agents';
import {
  FollowUpFocusContext,
  followUpParts,
  followUpPlace,
  followUpTitle,
  itemTab,
  type FollowUpTab,
} from '@/lib/itam/device-sync-followup';
import { useReferenceNames } from '@/lib/itam/references';
import { cn } from '@/lib/utils';
import { useApi } from '@/lib/itam/api';
import { useDeviceReview } from '@/lib/itam/device-sync';
import { relativeTime } from '@/lib/itam/format';
import { PLANS_PATH, type Plan } from '@/lib/itam/plans';

import { PendingButton } from '#components/pending-button';

import { AiShortcut } from './ai-shortcut.js';
import { PlanCard, PlanDecision } from './plan-card.js';
import { failureText } from '@/lib/itam/failure-text';
import { TEXT_BUTTON } from '@/lib/itam/text-button';

/**
 * MDM 跟进's card (2026-10-17): what a device sync left for the reader —
 * the differences counted in one line, the plan Asset Steward proposed for
 * those a plan can settle (the plan's own card: tick, carry out, withdraw),
 * and a line for each it leaves to the reader, with the way to MDM 核对.
 * 忽略 sets it aside and withdraws its plan. Carried out or withdrawn on
 * the plan card, the suggestion goes with it.
 */
export function DeviceSyncRunCard({
  run,
  onDecided,
  onReview = false,
}: {
  readonly run: DeviceSyncRun;
  readonly onDecided?: () => void;
  /** Shown on MDM 核对 itself, which needs no way to it. */
  readonly onReview?: boolean;
}): ReactElement {
  const { t, i18n } = useTranslation();
  const dismiss = useDismissReview();
  const result = run.result;
  const plan = useRunPlan(run);
  const when = relativeTime(
    run.updatedAt,
    i18n.language,
    t('comments.justNow'),
  );
  const toReview = onReview ? null : (
    <Button
      variant='outline'
      render={<Link to='/device-sync' />}
      nativeButton={false}
    >
      <RefreshCw data-icon='inline-start' />
      {t('deviceSyncRun.openReview')}
    </Button>
  );

  if (run.status === 'running')
    return (
      <p
        role='status'
        className='flex items-center gap-2 text-sm text-muted-foreground'
      >
        <Spinner />
        {t('deviceSyncRun.working')}
      </p>
    );
  if (run.status === 'failed')
    return (
      <div className='space-y-3 text-sm'>
        <p className='text-destructive'>
          {t(`review.failed.${run.failure ?? 'failed'}`, {
            defaultValue: t('review.failed.failed'),
          })}
        </p>
        <p className='text-muted-foreground'>
          {t(
            onReview
              ? 'deviceSyncRun.failedHintHere'
              : 'deviceSyncRun.failedHint',
          )}
        </p>
        {toReview}
      </div>
    );
  const decided = run.status !== 'pending';
  return (
    <div className='space-y-4 text-sm'>
      {decided ? (
        <p className='flex items-center gap-2 text-muted-foreground'>
          <Check className='size-4 text-(--status-success)' aria-hidden />
          {run.status === 'accepted'
            ? t(
                run.decision === 'settled'
                  ? 'deviceSyncRun.allHandledBelow'
                  : 'deviceSyncRun.accepted',
              )
            : run.status === 'dismissed'
              ? t('deviceSyncRun.setAside')
              : t('deviceSyncRun.superseded')}
          <span className='tabular-nums'>· {when}</span>
        </p>
      ) : null}
      {result?.summary ? <p className='font-medium'>{result.summary}</p> : null}
      {plan.data ? <PlanCard plan={plan.data} /> : null}
      {result?.notes.length ? (
        <section className='space-y-1'>
          <h3 className='text-xs text-muted-foreground'>
            {t('deviceSyncRun.notes')}
          </h3>
          <ul className='list-disc space-y-1.5 pl-5'>
            {result.notes.map((note, at) => (
              <FollowUpNote key={`${String(at)}-${note}`} note={note} />
            ))}
          </ul>
        </section>
      ) : null}
      {toReview || !decided ? (
        <div className='flex flex-wrap items-center gap-2'>
          {toReview}
          {!decided ? (
            <Button
              variant='ghost'
              // Its padding taken back, as the plan's 暂不处理 (2026-10-22).
              className={`-mx-2.5 ${TEXT_BUTTON}`}
              disabled={dismiss.isPending}
              onClick={() =>
                dismiss.mutate(run, { onSuccess: () => onDecided?.() })
              }
            >
              {t('deviceSyncRun.setAside')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {failureText(dismiss.error) ? (
        <p className='text-destructive'>{failureText(dismiss.error)}</p>
      ) : null}
    </div>
  );
}

/** How a run's plan is read: by its id, when it proposed one. */
const planQuery = (api: ReturnType<typeof useApi>, run: DeviceSyncRun) => {
  const planId = run.result?.planId ?? null;
  return {
    queryKey: ['itam', PLANS_PATH, planId],
    queryFn: async () =>
      (
        await api.request<{ data: Plan }>({
          path: `${PLANS_PATH}/${encodeURIComponent(String(planId))}`,
        })
      ).data,
    enabled: Boolean(planId),
  };
};

/** The plan a run proposed, if it proposed one. */
function useRunPlan(run: DeviceSyncRun) {
  const api = useApi();
  return useQuery(planQuery(api, run));
}

/**
 * One follow-up on MDM 核对 (2026-10-21): a header line with what it is
 * about and how many steps wait, and the plan's own 拒绝 / 确认执行 —
 * declining it sets the follow-up aside too, so there is no separate 忽略
 * then; without a plan, 忽略. Beneath, open while it waits and folded once
 * decided, the steps to tick and what is left to look at.
 */
function FollowUpReviewCard({
  run,
}: {
  readonly run: DeviceSyncRun;
}): ReactElement {
  const { t } = useTranslation();
  const dismiss = useDismissReview();
  const plan = useRunPlan(run);
  const [open, setOpen] = useState<boolean>();
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(() => new Set());
  // Ticked afresh once carried out (2026-10-22): what is left starts
  // ticked, as the plan did at first.
  const stage = `${run.status}:${plan.data?.status ?? ''}`;
  const [seenStage, setSeenStage] = useState(stage);
  if (stage !== seenStage) {
    setSeenStage(stage);
    setSkipped(new Set());
  }
  const listed = useListed();
  const handled = handledOf(run, listed);
  // What was settled on its row is left out, as if unticked.
  const leftOut = new Set([...skipped, ...handled]);
  const notes = run.result?.notes ?? [];
  const pendingPlan = plan.data?.status === 'pending' ? plan.data : null;
  const decided = run.status !== 'pending';
  const allHandled =
    pendingPlan !== null &&
    pendingPlan.steps.length > 0 &&
    pendingPlan.steps.every((step) => handled.has(step.position));
  // What MDM 核对 no longer lists, by lists read after the run was written:
  // a note's item settled on its row is 已处理 (2026-10-22), and once every
  // item is, so is the follow-up.
  const fresh = listed !== null && !(listed.at < Date.parse(run.updatedAt));
  const items = run.result?.items ?? [];
  const gone = (item: { subject: string; kind: string }) =>
    fresh && !listed.keys.has(`${item.subject}|${item.kind}`);
  // By its item's key (2026-10-22); a run of before them, by its label.
  const noteItems = run.result?.noteItems ?? [];
  const noteHandled = (note: string, at: number) => {
    const key = noteItems[at];
    const item = key
      ? items.find((entry) => `${entry.subject}|${entry.kind}` === key)
      : items.find(
          (entry) =>
            note.startsWith(`${entry.label}：`) ||
            note.startsWith(`${entry.label}:`),
        );
    return item !== undefined && gone(item);
  };
  const allItemsHandled = items.length > 0 && items.every(gone);
  // Every item settled on its row, the noted ones too: it closes by
  // itself, as handled (2026-10-21; notes counted 2026-10-22), once — a
  // failure shows, with 暂不处理 back. Not while its plan is being decided:
  // the plan's own refresh would race it.
  const settle = useSettleFollowUp();
  const settleOnce = settle.mutate;
  // Asked for by hand: its button stays, busy, while the request runs.
  const [retrying, setRetrying] = useState(false);
  const ask = useAskFollowUp();
  const resume = useResumeFollowUp();
  const waiting = run.status === 'pending';
  const settles =
    allItemsHandled && (!run.result?.planId || pendingPlan !== null);
  // By the run's id, not its object (2026-12-24): the inbox reads it again
  // while anything works, and each read sent the refused close once more.
  const settledRun = useRef<string>(undefined);
  useEffect(() => {
    if (!settles || !waiting || settledRun.current === run.id) return;
    settledRun.current = run.id;
    settleOnce(run);
  }, [settles, waiting, settleOnce, run]);
  const closing = settles && !settle.isError;
  if (run.status === 'running' || run.status === 'failed')
    return (
      <div className='space-y-3 rounded-lg border border-l-4 border-l-primary bg-card p-4'>
        <h3 className='text-sm font-medium'>{followUpTitle(run, t)}</h3>
        <DeviceSyncRunCard run={run} onReview />
      </div>
    );
  const facts = [
    // How many steps wait is the 确认执行 button's to say (2026-10-21).
    pendingPlan && handled.size
      ? allHandled
        ? t('deviceSyncRun.allHandledBelow')
        : t('deviceSyncRun.handledBelow', { count: handled.size })
      : null,
    // No count of notes to look at (2026-10-22): they are listed beneath.
    // Carried out or set aside, a tag says so.
    decided && run.status !== 'accepted' && run.status !== 'dismissed'
      ? t('deviceSyncRun.superseded')
      : null,
  ].filter(Boolean);
  // Carried out with notes still listed (2026-10-22): open on them, as
  // what is left to do by hand.
  const notesLeft =
    run.status === 'accepted' && notes.length > 0 && stillListed(run, listed);
  // Steps a carried-out plan left out, on items still listed: ticked again
  // on the card as at first, and carried out (2026-10-22).
  // Carried out later from here: done, like the rest (2026-10-22).
  const resumed = new Set(run.result?.resumed ?? []);
  const retry = new Set(
    run.status === 'accepted' && plan.data?.status === 'executed' && listed
      ? plan.data.steps
          .filter(
            (step) =>
              step.status === 'removed' &&
              !resumed.has(step.position) &&
              (run.result?.advice ?? []).some(
                (entry) =>
                  entry.steps?.includes(step.position) &&
                  listed.keys.has(`${entry.subject}|${entry.kind}`),
              ),
          )
          .map((step) => step.position)
      : [],
  );
  const retryTicked = [...retry].filter((position) => !skipped.has(position));
  return (
    <Collapsible
      // Open while it waits, as asked (2026-10-21); folded once decided,
      // unless notes are left to do.
      open={open ?? (!decided || notesLeft)}
      onOpenChange={setOpen}
      // The blue-green bar of an AI suggestion, as the approval assistant's
      // (2026-10-23).
      className='rounded-lg border border-l-4 border-l-primary bg-card'
    >
      {/* Beside the inbox's list the pane is narrow (2026-10-21): the
          buttons drop below the title rather than squeeze it into a column. */}
      <div className='flex flex-wrap items-center gap-x-2 gap-y-1.5 px-4 py-2.5'>
        {/* At most 16rem wide before the buttons wrap, never wider than
            the card (2026-10-22: a phone's card overflowed). */}
        <CollapsibleTrigger className='group flex min-w-[min(16rem,100%)] flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 text-left text-sm'>
          <ChevronRight
            className='size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-90'
            aria-hidden
          />
          <span className='font-medium'>{followUpTitle(run, t)}</span>
          {decidedTag(run, t) ? (
            <DecidedTag
              label={
                // Carried out, and the rest settled by hand since.
                run.status === 'accepted' && allItemsHandled
                  ? t('deviceSyncRun.allHandledBelow')
                  : (decidedTag(run, t) ?? '')
              }
              at={run.decidedAt ?? run.updatedAt}
            />
          ) : null}
          {facts.length ? (
            <span className='whitespace-nowrap text-muted-foreground'>
              · {facts.join(' · ')}
            </span>
          ) : null}
        </CollapsibleTrigger>
        {/* Wraps in a narrow pane rather than pushing 确认执行 out of the
            card (2026-10-22). */}
        <div className='ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5'>
          {/* This part alone, worked out again (2026-10-22): the page's
              header button does both. */}
          <AiShortcut
            disabled={ask.isPending}
            onClick={() => ask.mutate(followUpPlace(run))}
          >
            {t('deviceSyncRun.rerun')}
          </AiShortcut>
          {retry.size ? (
            <Button
              disabled={resume.isPending || retryTicked.length === 0}
              onClick={() =>
                resume.mutate(
                  { id: run.id, steps: retryTicked },
                  { onSuccess: () => setSkipped(new Set()) },
                )
              }
            >
              {t('ai.plans.execute', { count: retryTicked.length })}
            </Button>
          ) : null}
          {/* Every item settled on its row: it is closing by itself. */}
          {closing ? null : pendingPlan ? (
            <PlanDecision
              plan={pendingPlan}
              skipped={leftOut}
              declineLabel={t('deviceSyncRun.setAside')}
            />
          ) : !decided ? (
            <Button
              variant='ghost'
              // Its padding taken back, as the plan's 暂不处理 (2026-10-22).
              className={`-mx-2.5 ${TEXT_BUTTON}`}
              disabled={dismiss.isPending}
              onClick={() => dismiss.mutate(run)}
            >
              {t('deviceSyncRun.setAside')}
            </Button>
          ) : null}
        </div>
      </div>
      <CollapsibleContent className='space-y-3 border-t px-4 py-3 text-sm'>
        {plan.data ? (
          <PlanCard
            plan={plan.data}
            bare
            skipped={skipped}
            onSkippedChange={setSkipped}
            settled={handled}
            settledLabel={t('deviceSyncRun.stepHandledBelow')}
            tickable={retry}
            doneSince={resumed}
          />
        ) : null}
        {notes.length ? (
          // Below the steps, a rule between them (2026-10-22).
          <section
            className={cn(
              'space-y-1',
              plan.data && 'border-t border-border pt-3',
            )}
          >
            <h4 className='text-xs text-muted-foreground'>
              {t('deviceSyncRun.notes')}
            </h4>
            <ul className='list-disc space-y-1.5 pl-5'>
              {notes.map((note, at) => (
                <FollowUpNote
                  key={`${String(at)}-${note}`}
                  note={note}
                  handled={
                    noteHandled(note, at)
                      ? t('deviceSyncRun.stepHandledBelow')
                      : undefined
                  }
                />
              ))}
            </ul>
          </section>
        ) : null}
      </CollapsibleContent>
      {waiting && (settle.error || (retrying && settle.isPending)) ? (
        <div className='flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-3 text-sm'>
          {settle.error ? (
            <p role='alert' className='text-destructive'>
              {failureText(settle.error)}
            </p>
          ) : null}
          {/* Tried by itself once; again only when asked, one at a time. */}
          {settles ? (
            <PendingButton
              variant='outline'
              busy={settle.isPending}
              onClick={() => {
                setRetrying(true);
                settle.mutate(run);
              }}
            >
              <RefreshCw data-icon='inline-start' />
              {t('listFeedback.retry')}
            </PendingButton>
          ) : null}
        </div>
      ) : null}
      {[dismiss.error, resume.error, ask.error].map((error, at) =>
        failureText(error) ? (
          <p
            key={['dismiss', 'resume', 'ask'][at]}
            role='alert'
            className='px-4 pb-3 text-sm text-destructive'
          >
            {failureText(error)}
          </p>
        ) : null,
      )}
    </Collapsible>
  );
}

/**
 * What MDM 核对 lists now, by item and kind, and since when; null until all
 * three load.
 */
interface Listed {
  readonly keys: ReadonlySet<string>;
  /** The oldest of the three lists' reads. */
  readonly at: number;
}

function useListed(): Listed | null {
  const checks = useDeviceReview('checks');
  const unregistered = useDeviceReview('unregistered');
  const unmanaged = useDeviceReview('unmanaged');
  return useMemo(
    () =>
      checks.data && unregistered.data && unmanaged.data
        ? {
            keys: new Set([
              ...checks.data.map((row) => `${row.deviceId}|${row.kind}`),
              ...unregistered.data.map((row) => `${row.id}|unregistered`),
              ...unmanaged.data.map((row) => `${row.id}|unmanaged`),
            ]),
            at: Math.min(
              checks.dataUpdatedAt,
              unregistered.dataUpdatedAt,
              unmanaged.dataUpdatedAt,
            ),
          }
        : null,
    [
      checks.data,
      unregistered.data,
      unmanaged.data,
      checks.dataUpdatedAt,
      unregistered.dataUpdatedAt,
      unmanaged.dataUpdatedAt,
    ],
  );
}

const NO_STEPS: ReadonlySet<number> = new Set();

/**
 * A run's plan steps whose item MDM 核对 no longer lists. Only by lists read
 * after the run was written (2026-10-22): lists cached from before a new
 * import know none of its items, and closed its follow-up as settled the
 * moment it appeared.
 */
function handledOf(
  run: DeviceSyncRun,
  listed: Listed | null,
): ReadonlySet<number> {
  if (!listed || listed.at < Date.parse(run.updatedAt)) return NO_STEPS;
  return new Set(
    (run.result?.advice ?? [])
      .filter((entry) => !listed.keys.has(`${entry.subject}|${entry.kind}`))
      .flatMap((entry) => entry.steps ?? []),
  );
}

/** The tab another person's follow-up is for, by its items. */
const otherTab = (row: { readonly items: readonly { kind: string }[] }) =>
  itemTab(row.items[0]?.kind ?? 'checks');

const isOpenRun = (run: { readonly status: string }) =>
  run.status === 'running' ||
  run.status === 'pending' ||
  run.status === 'failed';

/**
 * 等你决定 on MDM 核对 (2026-10-17), as on a request's page: the reader's
 * MDM 跟进 suggestions still open — their devices', and as an asset manager
 * the platform records' — newest first, each its card. One carried out or
 * set aside while the page was open stays, folded to how it ended; one a
 * newer run replaced goes. Beside a run in 收件箱, that run alone. For an
 * asset manager, the other people's open suggestions follow, to read.
 */
export function DeviceSyncFollowUpBlock({
  tab,
  onCards,
}: {
  /** The tab of MDM 核对 it stands under: its follow-ups alone (2026-10-22). */
  readonly tab?: FollowUpTab;
  /**
   * How many cards it shows, folded ones included (2026-10-22): the tab
   * offers to start a follow-up only while there is none to run again.
   */
  readonly onCards?: (count: number) => void;
} = {}): ReactElement | null {
  const { t } = useTranslation();
  const focus = useContext(FollowUpFocusContext);
  const inbox = useInbox();
  const runs = [...(inbox.data?.open ?? []), ...(inbox.data?.handled ?? [])]
    .filter((run): run is DeviceSyncRun => run.agent === 'deviceSync')
    .filter((run) => !focus || run.id === focus)
    .filter((run) => !tab || followUpPlace(run).tab === tab)
    // In a fixed place (2026-10-22): the reader's devices' first, then the
    // asset managers' — running one again does not move it — and newest
    // first within each.
    .sort(
      (a, b) =>
        Number(a.subjectId.startsWith('shared:')) -
          Number(b.subjectId.startsWith('shared:')) ||
        b.createdAt.localeCompare(a.createdAt),
    );
  // The runs open while the page was: once decided here they stay.
  const [shown, setShown] = useState<readonly string[]>([]);
  // Carried out with items listed counts as shown too (2026-10-22): settled
  // by hand to the last, it stays, folded, as 已全部处理.
  const listed = useListed();
  const opened = runs
    .filter(
      (run) =>
        isOpenRun(run) ||
        (run.status === 'accepted' && stillListed(run, listed)),
    )
    .map((run) => run.id);
  if (opened.some((id) => !shown.includes(id)))
    setShown([...new Set([...shown, ...opened])]);
  // Replaced by a newer run is gone, not decided: its card would offer a
  // plan nobody should carry out any more.
  const others = useOtherFollowUps();
  const hasOthers =
    !focus && (others.data ?? []).some((row) => !tab || otherTab(row) === tab);
  // One decided here stays, folded, until a newer one of the same subject
  // comes (2026-10-22): asking again left the old card under the new one.
  const newer = (run: DeviceSyncRun) =>
    runs.some(
      (other) =>
        other.subjectId === run.subjectId && other.createdAt > run.createdAt,
    );
  // Carried out or set aside stays while what it was about is still listed
  // (2026-10-22): its notes may be left to do, and it offers to run again.
  // One just carried out here stays till the page is left.
  // Beside it in 收件箱, the picked one however it ended (2026-10-22): no
  // card of its own above the page any more.
  const visible = runs.filter(
    (run) =>
      Boolean(focus) ||
      isOpenRun(run) ||
      (!newer(run) &&
        (run.status === 'dismissed' || run.status === 'accepted') &&
        (stillListed(run, listed) ||
          (shown.includes(run.id) && run.status === 'accepted'))),
  );
  const cards = visible.length;
  useEffect(() => {
    onCards?.(cards);
  }, [cards, onCards]);
  if (!visible.length && !hasOthers) return null;
  // Asset Steward's part of the page on a tinted panel (2026-10-21), so the
  // lists below it read as the page's own. Each follow-up its own card: the
  // reader's devices' and the asset managers' were one for a day
  // (2026-10-21), and read better apart.
  return (
    <div className='space-y-3 rounded-xl bg-muted p-4'>
      {visible.length ? (
        <section className='space-y-2'>
          <h2 className='flex items-center gap-1.5 text-sm font-semibold'>
            <Sparkles className='size-4 text-primary' aria-hidden />
            {/* Named for what it is (2026-10-23), not 等你决定. */}
            {t('deviceSyncRun.title')}
          </h2>
          {visible.map((run) => (
            <FollowUpReviewCard key={run.id} run={run} />
          ))}
        </section>
      ) : null}
      {/* Beneath, folded, even while the reader's own are worked out again
          (2026-10-22; hidden then for a day): the place does not jump. */}
      {hasOthers ? <OthersFollowUps tab={tab} /> : null}
    </div>
  );
}

/**
 * The other people's MDM 跟进, open or set aside,, for an asset manager to read
 * (2026-10-17): whose devices, the suggestion, what its plan would do and
 * what is left to look at. Their person carries it out, so nothing here
 * acts. Nothing for anybody else.
 */
function OthersFollowUps({
  tab,
}: {
  readonly tab?: FollowUpTab;
}): ReactElement | null {
  const { t } = useTranslation();
  const others = useOtherFollowUps();
  const rows = (others.data ?? []).filter(
    (row) => !tab || otherTab(row) === tab,
  );
  const names = useReferenceNames([
    { collection: 'users', ids: rows.map((row) => row.deciderId) },
  ]);
  if (!rows.length) return null;
  return (
    <Collapsible className='space-y-2'>
      <CollapsibleTrigger className='group flex items-center gap-1 text-sm font-semibold'>
        <ChevronRight
          className='size-4 transition-transform group-data-[panel-open]:rotate-90'
          aria-hidden
        />
        {/* No hint that they are only to read (2026-10-22): no card here
            offers anything to do. */}
        {t('deviceSyncRun.others', { count: rows.length })}
      </CollapsibleTrigger>
      <CollapsibleContent className='space-y-2'>
        {rows.map((row) => (
          <article
            key={row.id}
            className='space-y-2 rounded-lg border bg-card p-4 text-sm'
          >
            {/* A row, so a 暂不处理 tag sits centred on the title. */}
            <h3 className='flex flex-wrap items-center gap-x-2 gap-y-1 font-medium'>
              {/* Nothing counted yet while it works: the name alone. */}
              {row.items.length
                ? t('deviceSyncRun.otherDevices', {
                    name: names.users?.get(row.deciderId) ?? '…',
                    parts: followUpParts(row.items, t, false),
                  })
                : t('deviceSyncRun.otherOwn', {
                    name: names.users?.get(row.deciderId) ?? '…',
                  })}
              {decidedTag(row, t) ? (
                <DecidedTag
                  label={
                    // Carried out, and the rest settled by hand since.
                    row.status === 'accepted' && row.allHandled
                      ? t('deviceSyncRun.allHandledBelow')
                      : (decidedTag(row, t) ?? '')
                  }
                  at={row.decidedAt ?? row.createdAt}
                />
              ) : row.allHandled ? (
                // Still waiting on its person, though nothing is left.
                <Badge variant='secondary' className='font-normal'>
                  {t('deviceSyncRun.allHandledBelow')}
                </Badge>
              ) : null}
            </h3>
            {row.status === 'running' ? (
              // With the spinner, as one's own card says it (2026-10-22).
              <p
                role='status'
                className='flex items-center gap-2 text-muted-foreground'
              >
                <Spinner />
                {t('deviceSyncRun.working')}
              </p>
            ) : row.status === 'failed' ? (
              <p className='text-muted-foreground'>
                {t(`review.failed.${row.failure ?? 'failed'}`, {
                  defaultValue: t('review.failed.failed'),
                })}
              </p>
            ) : (
              <>
                {/* No count line (2026-10-22): the title counts, the steps and notes say the rest. */}
                {row.steps.length ? (
                  <section className='space-y-1'>
                    <h4 className='text-xs text-muted-foreground'>
                      {t('deviceSyncRun.steps')}
                    </h4>
                    <ul className='list-disc space-y-0.5 pl-5'>
                      {row.steps.map((step, at) => (
                        <li
                          key={`${String(at)}-${step.title}`}
                          className={
                            step.handled ? 'text-muted-foreground' : undefined
                          }
                        >
                          {step.title}
                          {step.handled ? (
                            <Badge
                              variant='secondary'
                              className='ml-2 align-[1px]'
                            >
                              {t('deviceSyncRun.stepHandledBelow')}
                            </Badge>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
                {row.notes.length ? (
                  <section className='space-y-1'>
                    <h4 className='text-xs text-muted-foreground'>
                      {t('deviceSyncRun.notes')}
                    </h4>
                    <ul className='list-disc space-y-1.5 pl-5'>
                      {row.notes.map((note, at) => (
                        <FollowUpNote
                          key={`${String(at)}-${note}`}
                          note={note}
                          handled={
                            row.handledNotes.includes(at)
                              ? t('deviceSyncRun.stepHandledBelow')
                              : undefined
                          }
                        />
                      ))}
                    </ul>
                  </section>
                ) : null}
              </>
            )}
          </article>
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * A note: what to do, and beneath it, muted, why (2026-10-22). Notes kept
 * before then are one line.
 */
function FollowUpNote({
  note,
  handled,
}: {
  note: string;
  /** Settled on its row since (2026-10-22): muted, with this tag. */
  handled?: string;
}) {
  const [line, ...why] = note.split('\n');
  return (
    <li className={handled ? 'text-muted-foreground' : undefined}>
      {line}
      {handled ? (
        <Badge variant='secondary' className='ml-2 align-[1px]'>
          {handled}
        </Badge>
      ) : null}
      {why.length ? (
        <p className='text-xs text-muted-foreground'>{why.join(' ')}</p>
      ) : null}
    </li>
  );
}

/**
 * How a follow-up ended, as a tag (2026-10-22): carried out, settled on its
 * rows, or set aside. Nothing for one still open.
 */
function decidedTag(
  run: { readonly status: string; readonly decision?: string | null },
  t: (key: string) => string,
): string | null {
  if (run.status === 'dismissed') return t('deviceSyncRun.setAside');
  if (run.status === 'accepted')
    return t(
      run.decision === 'settled'
        ? 'deviceSyncRun.allHandledBelow'
        : 'deviceSyncRun.accepted',
    );
  return null;
}

/** Whether MDM 核对 still lists any of a follow-up's items; no till known. */
function stillListed(
  run: {
    readonly result?: {
      readonly items?: readonly { subject: string; kind: string }[];
    } | null;
  },
  listed: Listed | null,
): boolean {
  return (
    listed !== null &&
    (run.result?.items ?? []).some((item) =>
      listed.keys.has(`${item.subject}|${item.kind}`),
    )
  );
}

/** How a follow-up ended as a tag, and when. */
function DecidedTag({ label, at }: { label: string; at: string }) {
  const { t, i18n } = useTranslation();
  return (
    <span className='inline-flex items-center gap-1.5 text-sm font-normal whitespace-nowrap text-muted-foreground'>
      <Badge variant='secondary'>{label}</Badge>
      <span className='tabular-nums'>
        {relativeTime(at, i18n.language, t('comments.justNow'))}
      </span>
    </span>
  );
}
