import { resolveListState } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  ArrowRight,
  BookOpenText,
  BriefcaseBusiness,
  CalendarClock,
  Cloud,
  GitCompareArrows,
  ChevronLeft,
  ChevronRight,
  Columns3,
  List,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import { Link } from 'react-router';

import {
  AUDIT_CARD,
  DISPOSAL_CARD,
  PURCHASE_ORDER_CARD,
  PURCHASING_CARD,
  LOAN_CARD,
  REPAIR_CARD,
} from '@/components/itam/board-card-specs';
import { AssetTypeBadge } from '@/components/itam/asset-type-badge';
import { BoardCards, type BoardCardSpec } from '@/components/itam/board-cards';
import {
  BOARD_CARD_CLASS,
  BOARD_COLUMN_CLASS,
} from '@/components/itam/board-styles';
import { DifferenceTag } from '@/components/itam/difference-tag';
import { DocumentTypeBadge } from '@/components/itam/document-type-badge';
import { Page } from '@/components/itam/page-header';
import { QueryState } from '@/components/itam/query-state';
import { SegmentedControl } from '@/components/itam/segmented-control';
import { WorkScopeToggle } from '@/components/itam/work-scope-toggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDragPan } from '@/hooks/use-drag-pan';
import { useIsMobile } from '@/hooks/use-mobile';
import { useItamList, useItamSettings, type ItamRecord } from '@/lib/itam/api';
import type { DocumentKind } from '@/lib/itam/document-kinds';
import {
  AUDITS_PATH,
  DISPOSALS_PATH,
  REPAIRS_PATH,
} from '@/lib/itam/operations';
import { PURCHASE_ORDERS_PATH } from '@/lib/itam/procurement';
import { daysOverdue, formatDate } from '@/lib/itam/format';
import {
  useWorkCards,
  type CardRecord,
  type WorkCard,
} from '@/lib/itam/my-work';
import { useOpenRecord } from '@/lib/itam/record-drawer';
import { cn } from '@/lib/utils';
import {
  REMINDER_GROUPS,
  REMINDER_ROUTES,
  useMyWork,
  useReminders,
  type ReminderSummary,
} from '@/lib/itam/workbench';
import { CountPill } from '@/components/itam/count-pill';

/**
 * The workbench is the team's to-do board (2026-10-05): 需要关注 as a band
 * above it and a line counting what waits (2026-10-17), then one column per
 * kind of to-do — 看板, or 列表 with each column a section down the page —
 * each listing its records as cards that open in the record drawer. It answers "what is waiting" and nothing else —
 * where the devices stand and what expires are the reports' to say, with a
 * period and filters. 全部 / 我负责的 narrows every column to the reader's
 * part; the board stays live (`useLiveWork` in the app layout).
 *
 * A column with nothing in it stays where it is, dimmed, saying 暂无待办: a
 * column that disappears at zero cannot be told from one the reader does
 * not have, and a board whose columns move is one the eye has to search.
 */
type WorkView = 'board' | 'list';
const WORK_VIEWS: readonly WorkView[] = ['board', 'list'];
// Remembered in this browser, a convenience: blocked storage opens the board.
const VIEW_KEY = 'nocoitam:workbench-view';
function readView(): WorkView {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'board';
  } catch {
    return 'board';
  }
}

/** Whether a sticky element is held at the top of what scrolls it. */
function usePinned(ref: RefObject<HTMLElement | null>): boolean {
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    let root = element.parentElement;
    while (root && !/auto|scroll/.test(getComputedStyle(root).overflowY))
      root = root.parentElement;
    // Held at the top it reaches into the pixel cut off there.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry)
          setPinned(
            entry.intersectionRatio < 1 &&
              entry.boundingClientRect.top <= (entry.rootBounds?.top ?? 0),
          );
      },
      { root, rootMargin: '-1px 0px 0px 0px', threshold: [1] },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return pinned;
}

export default function WorkbenchPage(): ReactElement {
  const { t } = useTranslation();
  const cards = useWorkCards();
  const work = useMyWork();
  const loading = work.isLoading;
  const [chosen, setChosen] = useState<WorkView>(readView);
  // A phone reads the list (2026-11-03): a column of the board took two
  // thirds of the screen, the next cut off at the edge and each one's empty
  // foot running down the window. Its choice of view is kept for a wider
  // screen.
  const phone = useIsMobile();
  const view = phone ? 'list' : chosen;
  // Held on its empty space, the board drags sideways (useDragPan).
  const pan = useDragPan();
  const layout = view === 'board' ? 'column' : 'section';
  // The bar pinned atop: its height is what the board leaves it.
  const barRef = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState(0);
  useEffect(() => {
    const element = barRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() =>
      setBar(element.getBoundingClientRect().height),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const pinned = usePinned(barRef);
  const columns = loading ? (
    <Column title={t('workbench.myWork')} layout={layout}>
      <Skeleton className='h-24 w-full rounded-lg' />
    </Column>
  ) : (
    cards.map((card) => (
      <WorkColumn key={card.key} card={card} layout={layout} />
    ))
  );
  return (
    <Page wide>
      {/* No title on screen (2026-12-21): the header above names the page.
          It stays the page's heading for assistive technology. */}
      <h1 className='sr-only'>{t('workbench.title')}</h1>
      {/* 需要关注 first (2026-10-17): risks, not work, read before the
          to-dos and scrolled away with the page. */}
      <AttentionBand />
      {/* The switches and what waits stay pinned as the page scrolls: one
          count per column, which jumps to it — a column off the right edge
          is still said. */}
      <div
        ref={barRef}
        // The switches keep the top right (2026-10-22): wrapped as one row,
        // they fell to a line of their own under the counts; now the counts
        // keep to one line within their own side (2026-12-21). Too narrow for
        // both, the switches take a line above the counts rather than
        // covering them: wrap-reverse puts the later item on top, which
        // also turns items-end into the top edge. On the board no ground of
        // its own while it sticks (2026-10-22, tried): the columns scroll
        // their own cards, so nothing passes under it. The list does pass
        // under it, and showed between and through the switches, so there it
        // takes the page's ground while pinned (2026-12-21) — only then, as
        // at rest the page's backdrop runs behind it.
        // Its own padding the room either side (2026-10-22): the page's
        // spacing on top of it set the counts far from the band and board.
        // On a phone (2026-11-03) one line, the counts scrolling sideways
        // beside the switches: wrapped, the counts took four lines or five
        // and, pinned, covered half the screen.
        className={cn(
          'sticky top-0 z-10 -mx-6 mb-1 flex items-end justify-between gap-x-4 gap-y-2 px-6 py-2.5 max-md:items-center max-md:gap-x-2 md:flex-wrap-reverse',
          view === 'list' && pinned && 'bg-background/95 backdrop-blur-sm',
        )}
      >
        {loading ? <span /> : <WorkCounts cards={cards} offset={bar + 8} />}
        {/* 全部 / 我负责的 before 看板 / 列表, as on the lists (2026-12-22). */}
        <div className='ml-auto flex shrink-0 items-center gap-2'>
          <WorkScopeToggle />
          {phone ? null : (
            <WorkViewToggle
              value={view}
              onChange={(next) => {
                setChosen(next);
                try {
                  localStorage.setItem(VIEW_KEY, next);
                } catch {
                  // Storage unavailable: kept until the page is left.
                }
              }}
            />
          )}
        </div>
      </div>
      <QueryState query={work}>
        {view === 'board' ? (
          // The board is the window's height less the header and the pinned
          // bar, and scrolls with the page (2026-10-17): scrolled past the
          // band, it has the rest of the window, each column scrolling its
          // own cards and the sideways scrollbar at its foot — as the status
          // boards do.
          <div
            className='scroll-shown -mx-1 flex min-h-80 shrink-0 cursor-grab gap-3 overflow-x-auto px-1 pb-2 data-[panning]:cursor-grabbing data-[panning]:select-none'
            style={{
              height: `calc(100dvh - var(--spacing) * 22 - ${String(bar)}px)`,
            }}
            {...pan}
          >
            {columns}
          </div>
        ) : (
          // 列表: every column a section down the page, its cards across, so
          // nothing hides past the right edge (2026-10-17).
          <div className='space-y-4'>{columns}</div>
        )}
      </QueryState>
    </Page>
  );
}

/** 看板 / 列表, beside 全部 / 我负责的 and drawn as it is. */
function WorkViewToggle({
  value,
  onChange,
}: {
  readonly value: WorkView;
  readonly onChange: (view: WorkView) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      value={value}
      onChange={onChange}
      label={t('workbench.view.label')}
      iconOnly
      options={WORK_VIEWS.map((option) => ({
        value: option,
        label: t(`workbench.view.${option}`),
        icon: option === 'board' ? Columns3 : List,
      }))}
    />
  );
}

/**
 * Marks the column a count led to (2026-12-21): a light wash and edge of the
 * theme's colour that stays while the page scrolls there, then fades. Several
 * columns are in view at once, and one already in view does not move.
 */
function highlightColumn(column: HTMLElement): void {
  const on = {
    backgroundColor: 'color-mix(in oklab, var(--primary) 9%, transparent)',
    boxShadow:
      'inset 0 0 0 1.5px color-mix(in oklab, var(--primary) 45%, transparent)',
  };
  // jsdom has no Web Animations.
  if (typeof column.animate !== 'function') return;
  column.animate([{ ...on, offset: 0 }, { ...on, offset: 0.6 }, {}], {
    // Lit for some 1.6 s: a long list takes over a second to scroll there.
    duration: 2600,
  });
}

/**
 * What is waiting, one count per column, each a link to its column: the
 * board scrolls sideways to it, the list down. A column holding nothing
 * keeps its place, greyed and not a link (2026-10-30), so the bar does not
 * vanish when everything is done.
 */
function WorkCounts({
  cards,
  offset,
}: {
  readonly cards: readonly WorkCard[];
  /** The pinned bar's height: a column lands below it, its title in view. */
  readonly offset: number;
}): ReactElement | null {
  const strip = useRef<HTMLDivElement>(null);
  const empty = cards.length === 0;
  // Which ends have counts scrolled out of view.
  const [hidden, setHidden] = useState({ left: false, right: false });
  const measure = () => {
    const element = strip.current;
    if (!element) return;
    const left = element.scrollLeft > 1;
    const right =
      element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
    setHidden((was) =>
      was.left === left && was.right === right ? was : { left, right },
    );
  };
  // The names and counts change its width as well as the window does.
  useEffect(measure, [cards]);
  useEffect(() => {
    const element = strip.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [empty]);
  if (empty) return null;
  // One strip, its frame the 需要关注 card's above (2026-12-21; a capsule each, its
  // count in a pill, from 2026-10-17): the name, then its count, eight
  // bubbles fewer. The strip is the ground they need over the cards while
  // the bar is pinned.
  return (
    // One line at every width (2026-12-21; on a phone since 2026-11-03),
    // the names closer together below `xl` and, where they still do not fit,
    // scrolled sideways within the frame: wrapped, one left over took a line
    // of its own. No scrollbar: it would make the strip taller than the
    // switches. A mouse cannot swipe, so an end with more has an arrow.
    <nav className='flex min-w-0 flex-1 basis-80'>
      <div className='relative flex max-w-full overflow-hidden rounded-2xl border border-border/60 bg-card'>
        <div
          ref={strip}
          onScroll={measure}
          className='flex min-w-0 items-center overflow-x-auto px-1 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
        >
          {cards.map((card) => (
            // ui-component-exception: a to-do's name and count, a jump to its column
            <button
              key={card.key}
              type='button'
              disabled={card.count === 0}
              className='flex h-7 shrink-0 items-center gap-1.5 rounded-full px-1.5 text-sm text-muted-foreground transition-colors outline-none xl:px-2.5 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50'
              onClick={() => {
                const target = document.getElementById(`work-${card.key}`);
                if (!target) return;
                target.style.scrollMarginTop = `${String(offset)}px`;
                target.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                  inline: 'start',
                });
                highlightColumn(target);
              }}
            >
              {card.label}
              <span className='font-semibold text-foreground tabular-nums'>
                {card.count}
              </span>
            </button>
          ))}
        </div>
        {(['left', 'right'] as const).map((side) =>
          hidden[side] ? (
            <CountsArrow
              key={side}
              side={side}
              onClick={() => {
                const element = strip.current;
                element?.scrollBy({
                  left: element.clientWidth * (side === 'left' ? -0.7 : 0.7),
                  behavior: 'smooth',
                });
              }}
            />
          ) : null,
        )}
      </div>
    </nav>
  );
}

/**
 * Brings the counts past one end of the strip into view. For the mouse only,
 * so hidden from assistive technology: the keyboard reaches every count, and
 * the strip scrolls to the one focused.
 */
function CountsArrow({
  side,
  onClick,
}: {
  readonly side: 'left' | 'right';
  readonly onClick: () => void;
}): ReactElement {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-y-0 flex items-center from-card from-60% to-transparent',
        side === 'left'
          ? 'left-0 bg-linear-to-r pr-4 pl-0.5'
          : 'right-0 bg-linear-to-l pr-0.5 pl-4',
      )}
    >
      <Button
        tabIndex={-1}
        variant='ghost'
        size='icon-sm'
        className='pointer-events-auto rounded-full text-muted-foreground'
        onClick={onClick}
      >
        <Icon />
      </Button>
    </span>
  );
}

/** One column: a heading with an optional count, then what it holds. */
function Column({
  id,
  title,
  count,
  dimmed = false,
  layout = 'column',
  action,
  footer,
  children,
}: {
  readonly id?: string;
  readonly title: string;
  readonly count?: number;
  readonly dimmed?: boolean;
  /** A board's column, or a section of the list running down the page. */
  readonly layout?: 'column' | 'section';
  /** A link at the heading's far end, about the column as a whole. */
  readonly action?: ReactNode;
  readonly footer?: ReactNode;
  readonly children: ReactNode;
}): ReactElement {
  if (layout === 'section')
    return (
      <section
        id={id}
        aria-label={title}
        className={cn(
          'scroll-mt-2 pb-2',
          BOARD_COLUMN_CLASS,
          dimmed && 'opacity-60',
        )}
      >
        <header className='flex h-11 items-center gap-2 px-3.5'>
          <span className='shrink-0 text-sm font-semibold'>{title}</span>
          {count === undefined ? null : <CountPill>{count}</CountPill>}
          {action ? (
            <span className='ml-auto flex min-w-0'>{action}</span>
          ) : null}
        </header>
        <div className='flex flex-col gap-2 px-2'>
          {children}
          {footer}
        </div>
      </section>
    );
  return (
    <section
      id={id}
      aria-label={title}
      // The status boards' column: a tint of the foreground, since the page
      // is the muted grey, at least 15rem and sharing the room up to 22rem.
      className={cn(
        'flex max-w-[22rem] min-w-[15rem] flex-1 basis-[15rem] scroll-ml-1 flex-col',
        BOARD_COLUMN_CLASS,
        dimmed && 'opacity-60',
      )}
    >
      <header className='flex h-11 shrink-0 items-center gap-2 px-3.5'>
        {/* The title keeps its width; a link beside it gives way
            (2026-10-23: in English 人员变动's read "Staff c…" beside
            "Onboarding supply"). */}
        <span className='shrink-0 text-sm font-semibold'>{title}</span>
        {count === undefined ? null : <CountPill>{count}</CountPill>}
        {action ? <span className='ml-auto flex min-w-0'>{action}</span> : null}
      </header>
      <div className='flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2'>
        {children}
        {footer}
      </div>
    </section>
  );
}

/** A list section's cards before 展开: two rows of however many fit. */
const SECTION_ROWS = 2;

/**
 * How many cards a list section's grid lays side by side, from its width:
 * `CARD_GRID`'s 16rem minimum and its gap. Four until it is measured.
 */
function useCardsPerRow(
  ref: { readonly current: HTMLElement | null },
  enabled: boolean,
): number {
  const [perRow, setPerRow] = useState(4);
  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const rem = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      );
      const gap = rem * 0.5;
      setPerRow(
        Math.max(1, Math.floor((element.clientWidth + gap) / (rem * 16 + gap))),
      );
    };
    // Measured as soon as it is observed, then on every change of width.
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, enabled]);
  return perRow;
}

function WorkColumn({
  card,
  layout,
}: {
  readonly card: WorkCard;
  readonly layout: 'column' | 'section';
}): ReactElement {
  const { t } = useTranslation();
  // In the list, a section shows two rows and folds the rest (2026-10-17),
  // so one busy kind of to-do does not push every other below the fold.
  const gridRef = useRef<HTMLDivElement>(null);
  const perRow = useCardsPerRow(gridRef, layout === 'section');
  const [expanded, setExpanded] = useState(false);
  const limit = perRow * SECTION_ROWS;
  const shown =
    layout === 'section' && !expanded && card.records.length > limit
      ? { ...card, records: card.records.slice(0, limit) }
      : card;
  const folded = card.records.length - shown.records.length;
  const foldable = layout === 'section' && card.records.length > limit;
  return (
    <Column
      id={`work-${card.key}`}
      title={card.label}
      count={card.count}
      dimmed={card.count === 0}
      layout={layout}
      action={
        // MDM 核对, empty column or not: the page has no menu entry,
        // and what is settled there — ignored records, the rules — is
        // not on the board.
        // 查看详情 rather than 查看全部 (2026-10-22): the column holds counts,
        // not a few of a longer list.
        card.key === 'deviceChecks' ? (
          <Link
            to='/device-sync'
            className='flex items-center gap-0.5 text-xs text-link'
          >
            {t('workbench.seeDetails')}
            <ArrowRight aria-hidden='true' className='size-3' />
          </Link>
        ) : null
      }
      footer={
        card.links.length > 0 ? (
          <div className='flex flex-col gap-1 px-1.5'>
            {card.links.map((link) => (
              <Link
                key={link.url}
                to={link.url}
                className='flex items-center gap-1 text-xs text-link'
              >
                {link.label}
                <ArrowRight aria-hidden='true' className='size-3' />
              </Link>
            ))}
          </div>
        ) : null
      }
    >
      {card.count === 0 ? (
        <p className='mx-1 rounded-xl border border-dashed border-border py-5 text-center text-xs text-muted-foreground'>
          {t('workbench.nothingPending')}
        </p>
      ) : (
        <>
          {card.summary?.length ? (
            // In the list, the same width as the cards beside them.
            <div
              className={
                layout === 'section' ? CARD_GRID : 'flex flex-col gap-2'
              }
            >
              {card.summary.map((entry) => (
                <SummaryCard key={entry.key} entry={entry} />
              ))}
            </div>
          ) : null}
          {card.records.length > 0 ? (
            <div ref={gridRef}>
              <ColumnCards card={shown} grid={layout === 'section'} />
            </div>
          ) : null}
          {foldable ? (
            // ui-component-exception: an inline Show more / less text action under the cards
            <button
              type='button'
              className='mx-1.5 w-fit text-xs text-link'
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded
                ? t('common.showLess')
                : t('workbench.showMoreCards', { count: folded })}
            </button>
          ) : null}
        </>
      )}
    </Column>
  );
}

/** MDM 核对's tabs' icons, as its page draws them. */
const SUMMARY_ICONS = {
  checks: GitCompareArrows,
  unregistered: Cloud,
  unmanaged: BookOpenText,
} as const;

/**
 * MDM 核对's 只在 MDM or 只在台账 (2026-10-15): a count rather than its
 * records — a record not on the register has no 负责人 and no drawer, and
 * each set is settled on its own tab, which the card opens. Drawn like a
 * 需要关注 card, since it is a number to act on rather than a record.
 */
function SummaryCard({
  entry,
}: {
  readonly entry: NonNullable<WorkCard['summary']>[number];
}): ReactElement {
  const { t } = useTranslation();
  const SummaryIcon = SUMMARY_ICONS[entry.key];
  return (
    <Link to={entry.url} className={cn('block', BOARD_CARD_CLASS)}>
      <span className='flex items-center gap-2'>
        {/* The tab's own icon on MDM 核对 (2026-10-22). */}
        <SummaryIcon
          aria-hidden='true'
          className='size-4 shrink-0 text-muted-foreground'
        />
        {/* As large as its words (2026-10-22). */}
        <span className='text-sm font-semibold tabular-nums'>
          {entry.count}
        </span>
        <span className='text-sm font-semibold'>
          {t(`deviceSync.review.views.${entry.key}`)}
        </span>
      </span>
      <span className='mt-1 block text-xs text-muted-foreground'>
        {entry.key === 'checks'
          ? // Each kind with its count (2026-10-22).
            (['stale', 'userMismatch', 'statusMismatch'] as const)
              .filter((kind) => (entry.kinds?.[kind] ?? 0) > 0)
              .map(
                (kind) =>
                  `${t(`deviceSync.checks.kinds.${kind}`)} ${String(entry.kinds?.[kind])}`,
              )
              .join(' · ') || t('workbench.work.mdmChecks')
          : t(
              entry.key === 'unregistered'
                ? 'workbench.work.mdmUnregistered'
                : 'workbench.work.mdmUnmanaged',
            )}
      </span>
    </Link>
  );
}

/**
 * The documents that have a board of their own, and the card it draws them
 * with: on the workbench they read exactly as on their page (2026-10-05).
 */
const DOCUMENT_BOARDS: Partial<
  Record<DocumentKind, { readonly path: string; readonly spec: BoardCardSpec }>
> = {
  purchaseOrders: { path: PURCHASE_ORDERS_PATH, spec: PURCHASE_ORDER_CARD },
  disposals: { path: DISPOSALS_PATH, spec: DISPOSAL_CARD },
  auditTasks: { path: AUDITS_PATH, spec: AUDIT_CARD },
  repairs: { path: REPAIRS_PATH, spec: REPAIR_CARD },
};

/** Which document a row is: its tag, or — a stocktake names itself — its column. */
function kindOf(column: string, record: CardRecord): DocumentKind | undefined {
  return record.tag ?? (column === 'activeAudits' ? 'auditTasks' : undefined);
}

/** The full rows of one kind of document, by id, keyed `kind:id`. */
function useDocumentRows(
  kind: DocumentKind,
  ids: readonly string[],
): readonly (readonly [string, ItamRecord])[] {
  const list = useItamList<ItamRecord>(
    DOCUMENT_BOARDS[kind]?.path ?? '',
    { ids, page: 1, pageSize: Math.max(ids.length, 1) },
    { enabled: ids.length > 0 && Boolean(DOCUMENT_BOARDS[kind]) },
  );
  return ids.length === 0
    ? []
    : (list.data?.data ?? []).map((row) => [`${kind}:${String(row.id)}`, row]);
}

/**
 * A column's records. A purchase order, a disposal or a stocktake is drawn
 * by its board's own card, from its full row — the to-do carries only its
 * number and date, so the rows are read by id, one request per kind. Until
 * they arrive, and for everything without a board of its own (a repair, a
 * loan, a leaver), the to-do's own card stands in.
 */
/** The list view's cards: side by side, as many as the width takes. */
const CARD_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-2';

function ColumnCards({
  card,
  grid = false,
}: {
  readonly card: WorkCard;
  readonly grid?: boolean;
}): ReactElement {
  const openRecord = useOpenRecord();
  const idsOf = (kind: DocumentKind) =>
    card.records
      .filter((record) => kindOf(card.key, record) === kind)
      .map((record) => record.id);
  const rows = new Map<string, ItamRecord>([
    ...useDocumentRows('purchaseOrders', idsOf('purchaseOrders')),
    ...useDocumentRows('disposals', idsOf('disposals')),
    ...useDocumentRows('auditTasks', idsOf('auditTasks')),
    ...useDocumentRows('repairs', idsOf('repairs')),
  ]);
  const entries = card.records.map((record) => {
    const kind = kindOf(card.key, record);
    const board = kind ? DOCUMENT_BOARDS[kind] : undefined;
    const row = kind ? rows.get(`${kind}:${record.id}`) : undefined;
    // An overdue loan is a device, not a document: the to-do itself carries
    // what its card says (the borrower, the date it was due back).
    if ((record.origin ?? card.key) === 'loansDueToday')
      return {
        spec: LOAN_CARD,
        row: { ...record },
        url: record.url,
        badge: <AssetTypeBadge value='device' className='shrink-0' />,
      };
    return board && row
      ? {
          // 采购中 holds orders at several steps, so its cards say which.
          spec: card.key === 'purchasing' ? PURCHASING_CARD : board.spec,
          row,
          url: record.url,
          // Which approvals are this reader's to decide is the card's own
          // 待我审批 tag (`row.awaitingMe`), as on the list: a 待你审批 at
          // the foot as well said it twice (2026-10-22).
        }
      : null;
  });
  if (entries.length > 0 && entries.every((entry) => entry !== null)) {
    const urls = new Map(
      entries.map((entry) => [
        `${entry.spec.nameField}:${String(entry.row.id)}`,
        entry.url,
      ]),
    );
    return (
      <BoardCards
        className={grid ? CARD_GRID : undefined}
        entries={entries}
        onOpen={({ spec, row }) => {
          const url = urls.get(`${spec.nameField}:${String(row.id)}`);
          if (url) openRecord(url);
        }}
      />
    );
  }
  return (
    <ul className={grid ? CARD_GRID : 'flex flex-col gap-2'}>
      {card.records.map((record) => (
        // ui-component-exception: to-do cards of the board, each opening its record
        <li key={record.url}>
          <RecordCard column={record.origin ?? card.key} record={record} />
        </li>
      ))}
    </ul>
  );
}

/** One record on the board; a leaver reads as a person (`LeaverCard`). */
function RecordCard({
  column,
  record,
}: {
  readonly column: string;
  readonly record: CardRecord;
}): ReactElement {
  const { t } = useTranslation();
  const openRecord = useOpenRecord();
  if (column === 'leaverRecovery')
    return <LeaverCard record={record} tagged={Boolean(record.origin)} />;
  if (column === 'pendingOnboarding')
    return (
      <LeaverCard record={record} joining tagged={Boolean(record.origin)} />
    );
  return (
    // ui-component-exception: a whole record card that opens the record
    <button
      type='button'
      onClick={() => {
        openRecord(record.url);
      }}
      className={BOARD_CARD_CLASS}
    >
      <div className='flex items-center gap-2'>
        {/* A record whose title is only a number says what kind
          it is; a device or a person names itself. */}
        {record.tag ? (
          <DocumentTypeBadge kind={record.tag} className='shrink-0' />
        ) : null}
        <span className='min-w-0 truncate text-sm font-semibold'>
          {record.title}
        </span>
      </div>
      {record.subtitle ? (
        <p className='mt-1 truncate text-sm text-muted-foreground'>
          {record.subtitle}
        </p>
      ) : null}
      {/* 设备核对: what the platform says otherwise (device sync). */}
      {record.check ? (
        <p className='mt-1.5 flex min-w-0 items-center gap-1.5 text-xs'>
          <DifferenceTag critical={record.check.critical}>
            {t(`deviceSync.checks.kinds.${record.check.kind}`)}
          </DifferenceTag>
          {record.check.userName ? (
            <span className='min-w-0 truncate text-muted-foreground'>
              {t('deviceSync.checks.platformUser', {
                user: record.check.userName,
              })}
            </span>
          ) : null}
        </p>
      ) : null}
      <p className='mt-2 flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums'>
        {record.date ? <span>{formatDate(record.date)}</span> : null}
        {/* Where a record stands for several things — a leaver
          holds a number of them — how many are the reader's own;
          where it is the one thing, that it is theirs. The
          column lists everybody's. */}
        {record.count === undefined ? null : (
          <span className='ml-auto'>
            {t('workbench.work.mine', { count: record.count })}
          </span>
        )}
        {record.mine ? (
          <span className='ml-auto'>
            {column === 'pendingApprovals'
              ? t('workbench.work.awaitingYou')
              : t('workbench.work.yours')}
          </span>
        ) : null}
      </p>
    </button>
  );
}

/**
 * A leaver's card. A person is not a document, so it reads as one: who they
 * are and when they left, then how far their handover has got — the bar is
 * the thing a column of leavers is scanned for, since each of them is a job
 * of several parts and the name alone says nothing about which ones are
 * nearly done. The reader's own share sits beside it, as on every card.
 */
function LeaverCard({
  record,
  joining = false,
  tagged = false,
}: {
  readonly record: CardRecord;
  /** 入职准备 rather than 离职交接: the date joins, and progress is 已配备. */
  readonly joining?: boolean;
  /** In 人员变动, beside the other kind: a tag says which this is. */
  readonly tagged?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const openRecord = useOpenRecord();
  const progress = record.progress;
  const ratio =
    progress && progress.total > 0 ? progress.done / progress.total : 0;
  // Negative while the first day is ahead.
  const since = daysOverdue(record.date);
  const countdown = joining
    ? since < 0
      ? t('workbench.work.joinsIn', { count: -since })
      : since === 0
        ? t('workbench.work.joinsToday')
        : t('workbench.work.joinedAgo', { count: since })
    : // How long a leaver has been gone (2026-10-22): what has not come
      // back gets later by the day.
      since > 0
      ? t('workbench.work.leftAgo', { count: since })
      : since === 0
        ? t('workbench.work.leavesToday')
        : t('workbench.work.leavesIn', { count: -since });
  return (
    // ui-component-exception: a whole record card that opens the record
    <button
      type='button'
      onClick={() => {
        openRecord(record.url);
      }}
      className={BOARD_CARD_CLASS}
    >
      {/* No avatar (2026-10-22): the tag and name lead the card. */}
      <div className='min-w-0'>
        <div className='flex min-w-0 items-center gap-1.5'>
          {tagged ? (
            // 离职 and 入职 told apart at a glance: the one to recover
            // from, the one to equip.
            // Outlined with its icon (2026-10-22), as the documents' kind
            // tags in the columns beside it.
            <Badge
              variant='secondary'
              data-tag='kind'
              data-kind={joining ? 'joining' : 'leaving'}
              className='shrink-0'
            >
              {joining ? (
                <UserPlus className='size-3' aria-hidden='true' />
              ) : (
                <UserMinus className='size-3' aria-hidden='true' />
              )}
              {t(
                joining
                  ? 'workbench.work.tagJoining'
                  : 'workbench.work.tagLeaving',
              )}
            </Badge>
          ) : null}
          {/* A long name truncates beside the tag rather than running out
              of the card. */}
          <span className='min-w-0 truncate text-sm font-semibold'>
            {record.title}
          </span>
        </div>
        {/* The job on a line of its own (2026-10-22), whole under a long
            name rather than squeezed out beside it. */}
        {/* Each fact with its icon, spaced as the other cards' lines
            (2026-10-22). */}
        <div className='mt-1.5 space-y-0.5'>
          {record.subtitle ? (
            <p className='flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground'>
              <BriefcaseBusiness
                aria-hidden='true'
                className='size-3.5 shrink-0'
              />
              <span className='min-w-0 truncate'>{record.subtitle}</span>
            </p>
          ) : null}
          {record.date ? (
            // Each phrase whole: on a narrow card the countdown moves under
            // the date rather than either breaking mid-phrase.
            <p className='flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground tabular-nums'>
              <CalendarClock aria-hidden='true' className='size-3.5 shrink-0' />
              <span className='whitespace-nowrap'>
                {t(
                  joining ? 'workbench.work.joinsOn' : 'workbench.work.leftOn',
                  {
                    date: formatDate(record.date),
                  },
                )}
              </span>
              {/* A joiner's column runs from next week to months out, so
                  each card says how far off the first day is; a leaver's,
                  how long ago the last one was. */}
              <span className='font-medium whitespace-nowrap text-foreground'>
                {countdown}
              </span>
            </p>
          ) : null}
        </div>
        {/* Device sync: their devices still synced after they left. */}
        {!joining && record.onlineAfterLeaving ? (
          <p className='mt-1 text-xs font-medium text-warning-foreground'>
            {t('deviceSync.onlineAfterLeaving', {
              count: record.onlineAfterLeaving,
            })}
          </p>
        ) : null}
      </div>
      {progress || record.count !== undefined ? (
        <div className='mt-3'>
          {progress ? (
            <div
              aria-hidden='true'
              className='h-1.5 overflow-hidden rounded-full bg-muted'
            >
              <div
                className='h-full rounded-full bg-primary transition-[width]'
                style={{ width: `${Math.round(ratio * 100)}%` }}
              />
            </div>
          ) : null}
          <p className='mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums'>
            {progress ? (
              <span>
                {t(
                  joining ? 'onboarding.progress' : 'people.recovery.progress',
                  {
                    done: progress.done,
                    total: progress.total,
                  },
                )}
              </span>
            ) : null}
            {record.count === undefined ? null : (
              <span className='ml-auto'>
                {t('workbench.work.mine', { count: record.count })}
              </span>
            )}
            {/* What a joiner still needs bought (2026-10-22), red once the
                last day to order it has passed: said until then only on
                their 入职配备 card. */}
            {joining && record.shortfall ? (
              <span
                className={cn(
                  'ml-auto font-medium',
                  record.orderOverdue
                    ? 'text-destructive'
                    : 'text-warning-foreground',
                )}
              >
                {record.orderOverdue
                  ? `${t('onboarding.shortfall', { count: record.shortfall })} · ${t('onboarding.orderNow')}`
                  : t('onboarding.shortfallTotal', {
                      count: record.shortfall,
                    })}
              </span>
            ) : null}
          </p>
        </div>
      ) : null}
    </button>
  );
}

/**
 * Only the critical rules colour their count. Severity is a property of the
 * rule rather than of how bad today is, and most rules are `warning` — a
 * colour on most rows differentiates nothing. The order already carries
 * severity; the colour is kept for the exception.
 */
const SEVERITY_TEXT: Readonly<Record<string, string>> = {
  critical: 'text-destructive',
};

/** What 需要关注 lists last (2026-10-28): stock running low. */
const LAST_REMINDERS: readonly string[] = [
  'lowAccessories',
  'lowConsumables',
  'lowComponents',
];

/**
 * What 需要关注 lists first, in this order (2026-10-28): what is happening
 * to the entitlements — the subscriptions, then the perpetual licences'
 * maintenance — and a joiner's order now late. The rest follow worst first, then low stock.
 */
const LEFT_REMINDERS: readonly string[] = [
  'entitlementOverAllocated',
  'entitlementRenewing',
  'entitlementEnding',
  'entitlementEnded',
  'entitlementIdle',
  'entitlementMaintenance',
  'onboardingOrderOverdue',
];

/** The rows 需要关注 shows in one column before the rest are asked for. */
const ATTENTION_FOLDED = 5;

/**
 * 需要关注, the board's first column: the rule-layer reminders, one row each,
 * grouped. Every rule stays listed, the empty ones last **within their
 * group** and dimmed: a rule that vanishes at zero cannot be told from one
 * that was never set up, and "0" is an answer — it says the check ran.
 */
function AttentionBand(): ReactElement | null {
  const { t } = useTranslation();
  const settings = useItamSettings();
  const thresholds = settings.data?.thresholds;
  const reminders = useReminders(true);
  // One column, below `lg`: the first rows, the rest a press away.
  const [expanded, setExpanded] = useState(false);
  const rank = { critical: 0, warning: 1, info: 2 } as const;
  // The groups give the order a rule keeps among equals; a card no longer
  // shows its group, since its own sentence says what it is about.
  const order = new Map(
    REMINDER_GROUPS.flatMap((group) => group.kinds).map((kind, index) => [
      kind,
      index,
    ]),
  );
  const entries = reminders.data ?? [];
  // Worst first, then the biggest: a card per rule that found something.
  const found = entries
    .filter((entry) => entry.count > 0)
    .sort(
      (a, b) =>
        rank[a.severity] - rank[b.severity] ||
        b.count - a.count ||
        (order.get(a.kind) ?? 0) - (order.get(b.kind) ?? 0),
    );
  const label = (kind: string) =>
    t(`workbench.reminders.${kind}`, {
      warrantyDays: thresholds?.warrantyDays ?? 30,
      idleDays: thresholds?.idleDays ?? 90,
      auditDays: thresholds?.auditDays ?? 365,
      subscriptionExpiryDays: thresholds?.subscriptionExpiryDays ?? 7,
      maintenanceExpiryDays: thresholds?.maintenanceExpiryDays ?? 30,
      idleSeatPercent: Math.round((thresholds?.idleSeatRatio ?? 0.3) * 100),
    });

  const placed = [...LEFT_REMINDERS, ...LAST_REMINDERS];
  const rows = [
    ...LEFT_REMINDERS.flatMap((kind) =>
      found.filter((entry) => entry.kind === kind),
    ),
    ...found.filter((entry) => !placed.includes(entry.kind)),
    ...LAST_REMINDERS.flatMap((kind) =>
      found.filter((entry) => entry.kind === kind),
    ),
  ];

  // As wide as the longest count in either column (2026-12-30), so the rules
  // line up and thousands do not run under them; half a digit to spare, as
  // semibold tabular figures can be wider than `ch` says.
  const countWidth = `${
    Math.max(...rows.map((entry) => String(entry.count).length), 1) + 0.5
  }ch`;

  // In one column (below `lg`) only the worst rows show until the rest are
  // asked for (2026-11-03): fourteen of them pushed the board off a phone's
  // screen. Two columns show them all.
  const folded = expanded ? 0 : Math.max(0, rows.length - ATTENTION_FOLDED);
  // Nothing at risk, no band (2026-10-22); nor for a reader who may not see
  // the risks. A check that failed is not "nothing at risk" (2026-12-24).
  const failed =
    reminders.error &&
    resolveListState({ data: entries, error: reminders.error }, 1) !==
      'forbidden';
  if (!reminders.isLoading && !failed && found.length === 0) return null;
  return (
    // A band across the top (2026-10-17): risks rather than to-dos, so it
    // takes no column of the board. On white (2026-10-22; the columns'
    // quiet ground before), the warning said by the heading's icon rather
    // than a yellow wash.
    <section
      aria-label={t('workbench.attention')}
      // Closer to the counts than the page's own spacing (2026-10-22).
      className='mb-3 shrink-0 rounded-2xl border border-border/60 bg-card px-4 pt-3 pb-1.5'
    >
      {/* A small heading again (2026-12-21; none from 2026-10-22): with the
          page's title gone, it is what says these rows are risks. */}
      <h2 className='mb-1 px-1.5 text-sm font-semibold'>
        {t('workbench.attention')}
      </h2>
      <QueryState query={reminders}>
        {reminders.isLoading ? (
          <Skeleton className='h-12 w-full rounded-lg' />
        ) : (
          <>
            {/* Rows (2026-10-22, chosen over cards): two to a line on a
              wide screen, one on a narrow, each the number, the rule and the
              first record it found, a hairline between them. */}
            <div className='grid grid-cols-1 gap-x-8 lg:grid-cols-2'>
              {/* The entitlements and the joiner's late order first, then
                the devices and the stock worst first (2026-10-28), read
                down the left column and on down the right; the left holds
                the odd one. One column on a narrow screen. */}
              {(
                [
                  ['left', rows.slice(0, Math.ceil(rows.length / 2))],
                  ['right', rows.slice(Math.ceil(rows.length / 2))],
                ] as const
              ).map(([side, column]) =>
                column.length === 0 ? null : (
                  <div key={side} className='flex min-w-0 flex-col'>
                    {column.map((entry) => (
                      <Link
                        key={entry.kind}

                        to={REMINDER_ROUTES[entry.kind]}
                        title={t(`workbench.reminderCaptions.${entry.kind}`, {
                          subscriptionExpiryDays:
                            thresholds?.subscriptionExpiryDays ?? 7,
                          maintenanceExpiryDays:
                            thresholds?.maintenanceExpiryDays ?? 30,
                          idleSeatPercent: Math.round(
                            (thresholds?.idleSeatRatio ?? 0.3) * 100,
                          ),
                        })}
                        // A risk row says what is at risk without being opened
                        // (2026-10-05). Only a critical rule is red; severity is the
                        // rule's, not today's. A hairline between rows, none above
                        // the first of a column nor under the last (2026-10-22).
                        className={cn(
                          'flex min-w-0 items-baseline gap-2 border-t border-border/60 px-1.5 py-1.5 transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                          // None above a column's first; below `lg` the right
                          // column runs on from the left, so it keeps its own.
                          side === 'left'
                            ? 'first:border-t-0'
                            : 'lg:first:border-t-0',
                          // Folded away in one column; two columns show it.
                          folded > 0 &&
                            rows.indexOf(entry) >= ATTENTION_FOLDED &&
                            'max-lg:hidden',
                        )}
                      >
                        <span
                          className={cn(
                            // From the left, under the heading (2026-12-21).
                            'min-w-6 shrink-0 text-sm font-semibold tabular-nums',
                            SEVERITY_TEXT[entry.severity],
                          )}
                          style={{ width: countWidth }}
                        >
                          {entry.count}
                        </span>
                        {/* Cut short rather than run into the next column
                    (2026-10-26: Russian labels are twice as long). The
                    records after it give way first, whole (2026-11-04):
                    without room for a useful piece of them they wrap to a
                    second line this one-line box clips, where squeezed they
                    ran under the label. The whole label shows on hover. */}
                        <span className='flex h-[1lh] min-w-0 flex-1 flex-wrap items-baseline gap-x-3 overflow-hidden text-sm'>
                          <span
                            className='max-w-full truncate'
                            title={label(entry.kind)}
                          >
                            {label(entry.kind)}
                          </span>
                          <PreviewLine entry={entry} />
                        </span>
                      </Link>
                    ))}
                  </div>
                ),
              )}
            </div>
            {rows.length > ATTENTION_FOLDED ? (
              // ui-component-exception: an inline Show more / less text row under the list on phones
              <button
                type='button'
                // Under the rows' hairline, as a row of its own.
                className='block w-full border-t border-border/60 py-2 text-center text-xs text-link lg:hidden'
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded
                  ? t('common.showLess')
                  : t('workbench.attentionShowMore', { count: folded })}
              </button>
            ) : null}
            {/* A rule that found nothing is left out (2026-10-22; listed
              dimmed as 0 from 2026-10-06), and with nothing found the band
              is not drawn at all. */}
          </>
        )}
      </QueryState>
    </section>
  );
}

/**
 * Under a risk card's number: the records it found, by name — with the date
 * a dated rule turns on, or used against total where that is the point —
 * and how many more.
 */
function PreviewLine({
  entry,
}: {
  readonly entry: ReminderSummary;
}): ReactElement | null {
  const { t } = useTranslation();
  if (entry.preview.length === 0) return null;
  const first = entry.preview[0];
  // An entitlement coming up says how many seats are used, and how many
  // of those leavers hold (2026-10-17): Figma 3/6 (离职 1).
  const names = entry.preview.map((item) =>
    [
      item.label,
      item.figures ? `${item.figures[0]}/${item.figures[1]}` : null,
      item.leavers
        ? t('workbench.attentionLeavers', { count: item.leavers })
        : null,
    ]
      .filter(Boolean)
      .join(' '),
  );
  // The first alone, and how many besides (2026-10-22): a list of names
  // cut off at the card's edge read as broken.
  const more = entry.count - 1;
  // 最早 only when there are several to be soonest among.
  const date = first?.date
    ? entry.count > 1
      ? t('workbench.attentionSoonest', { date: formatDate(first.date) })
      : formatDate(first.date)
    : undefined;
  // One line: the names give way to the edge, and how many more stays.
  return (
    <span className='flex min-w-0 flex-[1_1_6rem] justify-end gap-1 text-xs text-muted-foreground'>
      <span className='min-w-0 truncate'>
        {[date, names[0]].filter(Boolean).join(' · ')}
      </span>
      {more > 0 ? (
        <span className='shrink-0'>
          · {t('workbench.attentionMore', { count: more })}
        </span>
      ) : null}
    </span>
  );
}
