import { useTranslation } from '@nocobase/i18n/client';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

import type { DocumentKind } from './document-kinds.js';
import { todayIso } from './format.js';
import { useWorkScope, type WorkScope } from './work-scope.js';
import {
  MY_WORK_PREVIEW,
  myWorkKey,
  useMyWork,
  type MyWorkItem,
  type MyWorkRecord,
} from './workbench.js';

/**
 * A record on a card, with the kind tag the merged approval card needs. The
 * kind, not its label: the tag carries the icon of that kind's own
 * navigation entry, which a translated string could not say.
 */
export interface CardRecord extends MyWorkRecord {
  readonly tag?: DocumentKind;
  /**
   * The to-do it came from, on a column that merges several (人员变动,
   * 设备跟进): how it is drawn, and the small tag that says which it is.
   */
  readonly origin?: string;
}

export interface WorkCard {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly records: readonly CardRecord[];
  /** Where "see all" goes; several when one card merges several to-dos. */
  readonly links: readonly { readonly label: string; readonly url: string }[];
  /**
   * MDM 核对: each tab a count that opens it (2026-10-15; the differences
   * too, by kind, rather than a card a device, 2026-10-22). Only those with
   * something in them.
   */
  readonly summary?: readonly {
    readonly key: 'checks' | 'unregistered' | 'unmanaged';
    readonly count: number;
    readonly url: string;
    /** 信息不一致's count of each kind. */
    readonly kinds?: Partial<
      Record<'stale' | 'userMismatch' | 'statusMismatch', number>
    >;
  }[];
}

/**
 * The to-dos waiting on the signed-in user, merged and tagged for display.
 *
 * Both places that show them read this: the workbench's compact strip below,
 * and 我的待办, which lays the same cards out as a queue beside the item
 * being worked on. Which records are waiting, and the merging of the two
 * kinds of approval into one card, is decided once.
 */
export function useWorkCards(scope?: WorkScope): readonly WorkCard[] {
  const { t } = useTranslation();
  const work = useMyWork(scope);
  return workCards(work.data ?? [], t);
}

/**
 * How many to-dos the cards of `scope` hold together — the number beside
 * 待办 in the sidebar — from the counts alone, without each card's rows
 * (2026-12-18): the same cards `useWorkCards` builds, so the two agree.
 */
export function useWorkCount(scope?: WorkScope): number {
  const { t } = useTranslation();
  const chosen = useWorkScope();
  const own = scope ?? chosen;
  // While a board shows the same scope's cards, their count is this one:
  // asking for the counts as well would make every refresh two requests,
  // each working the to-dos out again. The counts are asked for only when
  // nothing on screen holds the cards.
  const shown = useShownQuery<readonly MyWorkItem[]>(myWorkKey(own));
  const counts = useMyWork(own, { records: false, enabled: !shown.watched });
  const items = (shown.watched ? shown.data : undefined) ?? counts.data ?? [];
  return workCards(items, t).reduce((sum, card) => sum + card.count, 0);
}

/**
 * A query some component on screen observes, and what it holds — read from
 * the cache without observing it, so reading does not make it fetch.
 */
function useShownQuery<T>(queryKey: readonly unknown[]): {
  readonly watched: boolean;
  readonly data: T | undefined;
} {
  const cache = useQueryClient().getQueryCache();
  const subscribe = useCallback(
    (changed: () => void) => cache.subscribe(changed),
    [cache],
  );
  const find = () => cache.find({ queryKey, exact: true });
  const watched = useSyncExternalStore(
    subscribe,
    () => (find()?.getObserversCount() ?? 0) > 0,
  );
  const data = useSyncExternalStore(
    subscribe,
    () => find()?.state.data as T | undefined,
  );
  return { watched, data };
}

function workCards(
  items: readonly MyWorkItem[],
  t: (key: string) => string,
): readonly WorkCard[] {
  const find = (key: string) => items.find((item) => item.key === key);
  const cards: WorkCard[] = [];

  // 待我审批 is one card for both kinds of request, each record tagged with
  // the kind it is. The two stay separate to-dos underneath, because each
  // has its own count and its own list to land on.
  const purchase = find('pendingPurchaseApprovals');
  const disposal = find('pendingDisposalApprovals');
  if (purchase || disposal) {
    const tagged = (
      item: MyWorkItem | undefined,
      tag: DocumentKind,
    ): CardRecord[] =>
      (item?.records ?? []).map((record) => ({ ...record, tag }));
    cards.push({
      key: 'pendingApprovals',
      label: t('workbench.work.pendingApprovals'),
      count: (purchase?.count ?? 0) + (disposal?.count ?? 0),
      // Oldest first across both kinds: what has waited longest comes first.
      records: [
        ...tagged(purchase, 'purchaseOrders'),
        ...tagged(disposal, 'disposals'),
      ]
        .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
        .slice(0, MY_WORK_PREVIEW),
      links: [purchase, disposal].flatMap((item) =>
        item && item.count > MY_WORK_PREVIEW
          ? [{ label: t(`workbench.work.${item.key}`), url: item.url }]
          : [],
      ),
    });
  }

  // A record whose title is only a number says nothing about what it is, so
  // it carries a tag; a device (编号 / 名称) and an audit task (its name)
  // name themselves and take none.
  const TAGGED: Readonly<Record<string, DocumentKind>> = {
    pendingOrders: 'purchaseOrders',
    awaitingReceipt: 'purchaseOrders',
    activeRepairs: 'repairs',
    pendingDisposalExecution: 'disposals',
  };
  for (const key of [
    // First after the approvals: 人员变动, somebody leaving with the
    // company's equipment or joining without theirs yet (2026-10-17: one
    // column for 离职交接 and 入职准备, so fewer columns run off the board).
    'people',
    // 借出逾期 next (2026-10-22): late, and a person to chase.
    'loansDueToday',
    // MDM 核对 after it (2026-10-22): devices too, seen otherwise than the
    // register says. Device sync, only while a platform is connected.
    'deviceChecks',
    // 待下单 and 待到货入库 as one column, 采购中 (2026-10-06).
    'purchasing',
    // 维修中 a column of its own again, after 采购中 (2026-10-22; one with
    // 借出逾期 as 设备跟进 from 2026-10-17, which mixed a process with
    // devices that are late).
    'activeRepairs',
    'pendingDisposalExecution',
    'activeAudits',
  ]) {
    if (key === 'people') {
      const merged = mergedCard(
        key,
        [find('leaverRecovery'), find('pendingOnboarding')],
        t,
        TAGGED,
      );
      if (merged) cards.push(merged);
      continue;
    }
    if (key === 'purchasing') {
      const merged = purchasingCard(
        find('pendingOrders'),
        find('awaitingReceipt'),
        t,
      );
      if (merged) cards.push(merged);
      continue;
    }
    const item = find(key);
    if (!item) continue;
    const tag = TAGGED[key];
    // MDM 核对 counts every tab, one card each (2026-10-22: the
    // differences were a card a device, which read as a list of their own).
    const devicesChecked = key === 'deviceChecks';
    const summary = devicesChecked
      ? [
          ...(item.count > 0
            ? [
                {
                  key: 'checks' as const,
                  count: item.count,
                  url: '/device-sync?view=checks',
                  ...(item.summary?.checks
                    ? { kinds: item.summary.checks }
                    : {}),
                },
              ]
            : []),
          ...(['unregistered', 'unmanaged'] as const).flatMap((view) => {
            const count = item.summary?.[view] ?? 0;
            return count > 0
              ? [{ key: view, count, url: `/device-sync?view=${view}` }]
              : [];
          }),
        ]
      : [];
    cards.push({
      key,
      label: t(`workbench.work.${key}`),
      count: devicesChecked
        ? summary.reduce((sum, entry) => sum + entry.count, 0)
        : item.count,
      ...(summary.length > 0 ? { summary } : {}),
      records: devicesChecked
        ? []
        : tag
          ? item.records.map((record) => ({ ...record, tag }))
          : item.records,
      links:
        !devicesChecked && item.count > MY_WORK_PREVIEW
          ? [{ label: t('workbench.seeAll'), url: item.url }]
          : [],
    });
  }

  return cards;
}

/**
 * One column for several to-dos (人员变动): each record remembers
 * the to-do it came from (`origin`), the counts add up, and each to-do keeps
 * its own "see all" past the preview. The to-dos stay separate underneath,
 * each granted and scoped by its own act.
 */
function mergedCard(
  key: 'people',
  items: readonly (MyWorkItem | undefined)[],
  t: (key: string) => string,
  tagged: Readonly<Record<string, DocumentKind>>,
): WorkCard | undefined {
  const present = items.filter((item): item is MyWorkItem => Boolean(item));
  if (present.length === 0) return undefined;
  return {
    key,
    label: t(`workbench.work.${key}`),
    count: present.reduce((sum, item) => sum + item.count, 0),
    records: present
      .flatMap((item) =>
        item.records.map((record) => ({
          ...record,
          origin: item.key,
          ...(tagged[item.key] ? { tag: tagged[item.key] } : {}),
        })),
      )
      .slice(0, MY_WORK_PREVIEW),
    links: present.flatMap((item) =>
      item.count > MY_WORK_PREVIEW
        ? [{ label: t(`workbench.work.${item.key}`), url: item.url }]
        : [],
    ),
  };
}

/**
 * 采购中: an approved purchase order from the moment nobody has placed it
 * until its goods are all in — 待下单 and 待到货入库, which follow one order
 * through and are the same people's to do, in one column (2026-10-06). The
 * two stay separate to-dos underneath, each granted by its own act (`order`,
 * `receive`), so the column holds only what the reader can move on. The
 * card's status says which step it is at. Overdue deliveries come first,
 * then the orders still to place (needed soonest first), then the rest of
 * the deliveries (expected soonest first).
 */
function purchasingCard(
  toPlace: MyWorkItem | undefined,
  toReceive: MyWorkItem | undefined,
  t: (key: string) => string,
): WorkCard | undefined {
  if (!toPlace && !toReceive) return undefined;
  const today = todayIso();
  const tagged = (item: MyWorkItem | undefined): CardRecord[] =>
    (item?.records ?? []).map((record) => ({
      ...record,
      tag: 'purchaseOrders',
    }));
  const receiving = tagged(toReceive);
  const overdue = receiving.filter(
    (record) => record.date !== null && record.date < today,
  );
  return {
    key: 'purchasing',
    label: t('workbench.work.purchasing'),
    count: (toPlace?.count ?? 0) + (toReceive?.count ?? 0),
    records: [
      ...overdue,
      ...tagged(toPlace),
      ...receiving.filter((record) => !overdue.includes(record)),
    ].slice(0, MY_WORK_PREVIEW),
    links: [toPlace, toReceive].flatMap((item) =>
      item && item.count > MY_WORK_PREVIEW
        ? [{ label: t(`workbench.work.${item.key}`), url: item.url }]
        : [],
    ),
  };
}
