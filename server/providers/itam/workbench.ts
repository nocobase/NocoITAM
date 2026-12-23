import { snapshotVisibility, type OwnedRecord } from './master-data.js';
import { readSet } from './read-visibility.js';
import type { RecoveryItem } from './recovery.js';
import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import { addDays, today as todayIso } from './dates.js';
import type { DatabaseManager } from '@nocobase/db';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import {
  awaitsApproval,
  type ApprovalService,
  type ApprovalSubject,
} from './approvals.js';
import type { CheckKind, DeviceReviewService } from './device-review.js';
import { compileAuthzScope } from './authz-filter.js';
import { asText, decodeRow, type Row } from './collection-query.js';
import { OWNED_BY_USER, RECOVERABLE_DEVICE_STATUSES } from './recovery.js';
import { nameOf, referenceNames } from './reference-names.js';
import {
  isJoiner,
  isPrepared,
  type OnboardingPlan,
  type OnboardingService,
} from './onboarding.js';

/**
 * "My work" on the workbench: what waits for the signed-in user right now.
 * Each item is computed only when the caller may read the collection it
 * comes from, under that collection's record filter.
 */
interface Decider {
  (
    collection: string,
    action: string,
  ): Promise<DatabaseAuthorizationConditions | undefined>;
}

/** One record behind a to-do, for the workbench's expanded row. */
interface MyWorkRecord {
  readonly id: string;
  /** How the record names itself: its number, or its number and name. */
  readonly title: string;
  /** What the title does not say on its own — a person's job. */
  readonly subtitle?: string | null;
  /** The date that makes it a to-do, as stored. */
  readonly date: string | null;
  /** Application route of the record; the workbench opens it in the drawer. */
  readonly url: string;
  /**
   * How many things behind this record are the reader's own, where the record
   * stands for several — a leaver holds a number of things, and only some of
   * them answer to the person reading. Absent where the record is the work.
   */
  readonly count?: number;
  /**
   * The record itself answers to the reader, where the record *is* the work —
   * a device whose loan is overdue. The card lists everybody's, because the
   * act is granted by permission, so each row says whether this one is the
   * reader's rather than leaving the list looking like all of it is.
   */
  /** The 负责人's name, where the card names whom to ask (an overdue loan). */
  readonly owner?: string | null;
  readonly mine?: boolean;
  /**
   * How far a leaver's handover has got: of what was in their name when they
   * left, how much is settled — the same count their 归属 tab reads. Absent
   * when nothing was written down at leaving.
   */
  readonly progress?: { readonly done: number; readonly total: number };
  /**
   * 设备核对 (device sync, 2026-10-15): which difference a device shows,
   * and whether it is a device that should not be anywhere (lost or
   * disposed, yet online).
   */
  readonly check?: {
    readonly kind: CheckKind;
    readonly critical: boolean;
    /** The platform's primary user, where that is the difference. */
    readonly userName?: string | null;
  };
  /**
   * A leaver's devices, by the platforms' primary user, that synced after
   * their leave date (device sync, 2026-10-15).
   */
  readonly onlineAfterLeaving?: number;
  /**
   * A joiner's items stock cannot cover, and whether the last day to order
   * one has passed (2026-10-22): the card says 缺 N, red as 应尽快下单.
   */
  readonly shortfall?: number;
  readonly orderOverdue?: boolean;
}

/** What a joiner is short of, as their workbench card says it. */
function shortOf(
  plan: OnboardingPlan,
  today: string,
): Pick<MyWorkRecord, 'shortfall' | 'orderOverdue'> {
  const short = plan.lines.filter((line) => !line.waived && line.shortfall > 0);
  if (short.length === 0) return {};
  return {
    shortfall: short.reduce((sum, line) => sum + line.shortfall, 0),
    orderOverdue: short.some(
      (line) => line.orderBy !== null && line.orderBy < today,
    ),
  };
}

interface MyWorkItem {
  readonly key:
    | 'pendingPurchaseApprovals'
    | 'pendingDisposalApprovals'
    | 'pendingOrders'
    | 'pendingOnboarding'
    | 'awaitingReceipt'
    | 'pendingDisposalExecution'
    | 'activeRepairs'
    | 'activeAudits'
    | 'loansDueToday'
    | 'leaverRecovery'
    | 'deviceChecks';
  readonly count: number;
  /** Application route with the matching filter. */
  readonly url: string;
  /** The first few records behind it, oldest or soonest first. */
  readonly records: readonly MyWorkRecord[];
  /**
   * MDM 核对 only (2026-10-15): beside its differences, how many platform
   * records are on no register device (只在 MDM) and how many devices in use
   * are on no platform (只在台账). Counts rather than records: each is one
   * errand on its tab of MDM 核对, where the column links. 只在 MDM is absent
   * for a reader who may not register devices.
   */
  readonly summary?: {
    /**
     * The differences by kind (2026-10-22): the workbench shows them as one
     * card, as it does the other two tabs, rather than a card a device.
     */
    readonly checks?: Partial<
      Record<'stale' | 'userMismatch' | 'statusMismatch', number>
    >;
    readonly unregistered?: number;
    readonly unmanaged: number;
  };
}

export interface WorkbenchService {
  /**
   * The team's queue, one for everybody (2026-10-05): every card lists
   * everyone's records, so whatever waits is seen by the whole of IT
   * rather than only in the inbox of whoever it is addressed to — somebody
   * away no longer hides work. `scope: 'mine'` narrows each card back to
   * what is the reader's: the approvals that name them, the orders and
   * disposals they own or wrote, their repairs and stocktakes, the loans of
   * devices they own and the leavers holding something they own. A row's
   * buttons follow their own rules either way — another person's approval
   * is still theirs to decide.
   */
  myWork(
    userId: string,
    decide: Decider,
    options?: {
      readonly scope?: 'all' | 'mine';
      readonly countsOnly?: boolean;
    },
  ): Promise<readonly MyWorkItem[]>;
}

/**
 * How many records a to-do column lists before it says "see all": a
 * board column lists its work rather than a preview of it (2026-10-05).
 */
const MY_WORK_PREVIEW = 50;

export const workbenchServiceToken: ServiceToken<WorkbenchService> =
  createServiceToken<WorkbenchService>('itam/workbench-service');

/**
 * An audit task is mine when I answer for it or am named to run it. Its
 * 负责人 took the place its creator held (2026-10-05): the creator is
 * stamped once, so a task handed over stayed on the old organiser's list.
 */
function isMine(row: Row, userId: string): boolean {
  const executors =
    typeof row.executorIds === 'string'
      ? (JSON.parse(row.executorIds) as string[])
      : Array.isArray(row.executorIds)
        ? (row.executorIds as string[])
        : [];
  return row.ownerId === userId || executors.includes(userId);
}

export function createWorkbenchService(dependencies: {
  database: DatabaseManager;
  approvals: ApprovalService;
  readOnly?: () => boolean;
  /** For 入职准备; a container without it shows no such column. */
  onboarding?: OnboardingService;
  /** For 设备核对 and the leavers' online tag; absent, neither shows. */
  review?: DeviceReviewService;
}): WorkbenchService {
  const { database, approvals, onboarding, review } = dependencies;

  const count = async (
    table: string,
    conditions: DatabaseAuthorizationConditions,
    refine: (
      query: ReturnType<ReturnType<DatabaseManager['query']>['selectFrom']>,
    ) => ReturnType<ReturnType<DatabaseManager['query']>['selectFrom']>,
  ): Promise<number> => {
    const row = await refine(
      database
        .query()
        .selectFrom(table)
        .where((eb) => compileAuthzScope(eb, conditions.scope)),
    )
      .select((eb) => [eb.fn.countAll().as('total')])
      .executeTakeFirst<{ total: number | string }>();
    return Number(row?.total ?? 0);
  };

  /**
   * Who has left with something still unsettled — a device in a status
   * offboarding acts on, a stock holding, an unreleased seat, or an open
   * record still naming them — counted per person, everybody's and the
   * reader's share. 离职交接 lists the people in it; its 已完成 is the
   * people who left lately and are not in it, so the two read one rule.
   */
  const unsettled = async (
    userId: string,
    decide: Decider,
    peopleConditions: DatabaseAuthorizationConditions,
    mineOnly: boolean,
  ): Promise<{
    readonly open: Map<string, number>;
    readonly mine: Map<string, number>;
    /**
     * What is still unsettled, per person, keyed the way their belongings
     * snapshot keys it (`device:<id>`, `ownerId` records as
     * `<collection>:<id>`), so progress can be read against the snapshot.
     */
    readonly keys: Map<string, Set<string>>;
    /**
     * The kinds and collections that were looked at: one the reader may not
     * act on was never counted, so its snapshot entries are neither done
     * nor waiting from this reader's side.
     */
    readonly checked: Set<string>;
  }> => {
    /** Everybody's, and the reader's share of it, per person. */
    const open = new Map<string, number>();
    const mine = new Map<string, number>();
    const keys = new Map<string, Set<string>>();
    const checked = new Set<string>();
    const note = (holder: string, key: string): void => {
      open.set(holder, (open.get(holder) ?? 0) + 1);
      const held = keys.get(holder) ?? new Set<string>();
      held.add(key);
      keys.set(holder, held);
    };
    const add = (
      rows: readonly Row[],
      column: string,
      kind: 'device' | 'stock' | 'seat',
    ): void => {
      checked.add(kind);
      for (const row of rows) {
        const holder = asText(row[column]);
        if (!holder) continue;
        if (mineOnly) {
          open.set(holder, 1);
          mine.set(holder, 1);
          continue;
        }
        note(holder, `${kind}:${String(row.id)}`);
        if (asText(row.ownerId) === userId)
          mine.set(holder, (mine.get(holder) ?? 0) + 1);
      }
    };
    const readable = (table: string, scope: DatabaseAuthorizationConditions) =>
      database
        .query()
        .selectFrom(table)
        .where((eb) => compileAuthzScope(eb, scope.scope));

    // Only holdings of visible leavers can contribute. Narrow before
    // reading any inventory, and skip it entirely for an empty queue.
    const left = await readable('people', peopleConditions)
      .where('employmentStatus', '=', 'left')
      .select(['id', 'userId'])
      .execute<Row>();
    if (!left.length) return { open, mine, keys, checked };
    const ids = left.map((row) => String(row.id));
    // Each half counts only when the reader may carry out its own act,
    // not merely read it: a to-do nobody can act on is not a to-do, and
    // reading is the weaker test — a permission set with people and
    // devices but no 归还 would see a card of buttons that refuse.

    const access = await readSet(
      (name) => decide(name, 'read'),
      [
        'devices',
        'stockHoldings',
        'stockItems',
        'entitlementSeats',
        'entitlements',
      ],
    );
    const deviceConditions =
      (await decide('devices', 'return')) && access.get('devices');
    if (
      deviceConditions &&
      access.can('devices', 'id', 'assigneeId', 'assigneeType', 'status')
    ) {
      const devices = readable('devices', deviceConditions)
        .where('assigneeId', 'in', ids)
        .where('assigneeType', '=', 'person')
        // Only the statuses offboarding has anything to say about, so
        // the count agrees with the page it opens.
        .where('status', 'in', [...RECOVERABLE_DEVICE_STATUSES]);
      add(
        await (
          mineOnly
            ? devices
                .where('ownerId', '=', userId)
                .select(['assigneeId', 'ownerId'])
                .distinct()
            : devices.select(['id', 'assigneeId', 'ownerId'])
        ).execute<Row>(),
        'assigneeId',
        'device',
      );
    }
    // Keep the parent scope in its own subquery. A grant can refer to
    // unqualified fields (including id) also present on the holding.
    for (const [parent, table, foreignKey, action, kind] of [
      ['stockItems', 'stockHoldings', 'stockItemId', 'issue', 'stock'],
      [
        'entitlements',
        'entitlementSeats',
        'entitlementId',
        'assignSeat',
        'seat',
      ],
    ] as const) {
      const conditions = (await decide(parent, action)) && access.get(parent);
      if (!conditions) continue;
      if (
        !access.can(
          parent,
          'id',
          ...(kind === 'stock' ? ['kind', 'name'] : []),
        ) ||
        !access.can(
          table,
          'id',
          'holderId',
          'holderType',
          foreignKey,
          kind === 'stock' ? 'quantity' : 'releasedAt',
        )
      )
        continue;
      let holdings = database
        .query()
        .selectFrom(table)
        .innerJoin(parent, parent + '.id', table + '.' + foreignKey)
        .where(access.within(parent))
        .where(access.within(table))
        .where(table + '.holderType', '=', 'person')
        .where(table + '.holderId', 'in', ids)
        .select([
          table + '.holderId as holderId',
          parent + '.ownerId as ownerId',
        ]);
      holdings =
        kind === 'stock'
          ? holdings.where('quantity', '>', 0)
          : holdings.where('releasedAt', 'is', null);
      const rows = await (
        mineOnly
          ? holdings.where(parent + '.ownerId', '=', userId).distinct()
          : holdings.select(table + '.id as id')
      ).execute<Row>();
      // Only a visible parent makes this kind count towards snapshot progress.
      if (
        rows.length ||
        (!mineOnly &&
          (await readable(parent, conditions).select('id').exists()))
      )
        add(rows, 'holderId', kind);
    }
    if (mineOnly) return { open, mine, keys, checked };
    // The other half: records that still name them. They are keyed by
    // sign-in, so a leaver with no linked account answers for none —
    // and they count towards the person being unsettled without
    // counting towards anybody's share, because handing one over is a
    // decision rather than a thing in somebody's name.
    const accounts = new Map(
      left
        .filter((row) => row.userId != null)
        .map((row) => [String(row.userId), String(row.id)]),
    );
    if (accounts.size > 0) {
      for (const entry of OWNED_BY_USER) {
        // Handing one over is a plain `update` of the field that names
        // them — which the service may still refuse on a purchase order
        // or a disposal, where only its 负责人 or the creator may
        // make it. That is the button's answer, not the row's.
        const conditions =
          (await decide(entry.collection, 'update')) &&
          (await decide(entry.collection, 'read'));
        if (!conditions) continue;
        checked.add(entry.collection);
        let query = readable(entry.collection, conditions).select([
          'id',
          entry.field,
        ]);
        // Only what is still waiting.
        if (entry.open)
          query = query.where(entry.open.column, 'in', [...entry.open.values]);
        if (entry.since)
          query = query.where(
            entry.since.column,
            '>=',
            addDays(todayIso(), -entry.since.days),
          );
        const rows = await query
          .where(entry.field, 'in', [...accounts.keys()])
          .execute<Row>();
        for (const row of rows) {
          const person = accounts.get(asText(row[entry.field]) ?? '');
          if (person) note(person, `${entry.collection}:${String(row.id)}`);
        }
      }
    }
    return { open, mine, keys, checked };
  };

  /**
   * 已处理 N / M for each leaver, counted the way their 归属 tab counts it:
   * of what their newest belongings snapshot wrote down at leaving, what is
   * no longer outstanding is done, and what is outstanding now is still to
   * do — including anything that came into their name afterwards. A leaver
   * with no snapshot has no denominator, so has no progress.
   */
  const handoverProgress = async (
    people: readonly string[],
    keys: ReadonlyMap<string, ReadonlySet<string>>,
    checked: ReadonlySet<string>,
    decide: Decider,
  ): Promise<Map<string, { done: number; total: number }>> => {
    const progress = new Map<string, { done: number; total: number }>();
    if (people.length === 0) return progress;
    const rows = await database
      .query()
      .selectFrom('historyEvents')
      .select(['subjectId', 'payload'])
      .where('subjectType', '=', 'people')
      .where('type', '=', 'belongingsSnapshot')
      .where('subjectId', 'in', [...people])
      // Newest first, so the first one seen per person is the one that
      // counts: somebody may have left, come back and left again.
      .orderBy('createdAt', 'desc')
      .execute<Row>();
    type Snapshot = { items?: RecoveryItem[]; owned?: OwnedRecord[] };
    const snapshots = new Map<string, Snapshot>();
    for (const row of rows) {
      const person = String(row.subjectId);
      if (!snapshots.has(person))
        snapshots.set(person, (decodeRow(row).payload as Snapshot) ?? {});
    }
    const latest = [...snapshots.values()];
    const { visibleItem, visibleOwner } = await snapshotVisibility(
      database,
      (name) => decide(name, 'read'),
      checked,
      latest.flatMap((row) => row.items ?? []),
      latest.flatMap((row) => row.owned ?? []),
    );
    for (const [person, payload] of snapshots) {
      const outstanding = keys.get(person) ?? new Set<string>();
      const snapshot = [
        ...(payload?.items ?? [])
          .filter((item) => checked.has(item.kind) && visibleItem(item))
          .map((item) => `${item.kind}:${item.id}`),
        ...(payload?.owned ?? [])
          .filter(visibleOwner)
          .map((record) => `${record.collection}:${record.id}`),
      ];
      const done = snapshot.filter((key) => !outstanding.has(key)).length;
      progress.set(person, { done, total: done + outstanding.size });
    }
    return progress;
  };

  return {
    async myWork(userId, decide, { scope = 'all', countsOnly = false } = {}) {
      const today = todayIso();
      const everyone = scope === 'all';
      // Whose records a card lists: everybody's, or the reader's own.
      const reader = everyone ? null : userId;
      const raisedBy = (
        query: ReturnType<ReturnType<DatabaseManager['query']>['selectFrom']>,
      ) =>
        reader === null
          ? query
          : query.where((eb) =>
              eb.or([
                eb('ownerId', '=', reader),
                eb('createdById', '=', reader),
              ]),
            );
      const items: MyWorkItem[] = [];
      // Each to-do carries the first few records behind it: the card shows
      // them straight away, so a count never says something is waiting
      // without saying what. They come back with the counts rather than on
      // demand, because the card is never collapsed.
      const take = async (
        table: string,
        conditions: DatabaseAuthorizationConditions,
        columns: readonly string[],
        refine: (
          query: ReturnType<ReturnType<DatabaseManager['query']>['selectFrom']>,
        ) => ReturnType<ReturnType<DatabaseManager['query']>['selectFrom']>,
      ) =>
        countsOnly
          ? []
          : refine(
              database
                .query()
                .selectFrom(table)
                .where((eb) => compileAuthzScope(eb, conditions.scope)),
            )
              .select([...columns])
              .limit(MY_WORK_PREVIEW)
              .execute<Row>();

      // A short preview already gives the exact count. Only a full page
      // (or the sidebar, which requests no previews) needs COUNT.
      const totalFor = (
        rows: readonly Row[],
        ...args: Parameters<typeof count>
      ) =>
        !countsOnly && rows.length < MY_WORK_PREVIEW
          ? rows.length
          : count(...args);

      await collectApprovals();
      await collectOrders();
      await collectDisposals();
      await collectRepairs();
      await collectAudits();

      async function collectApprovals() {
        // 待我审批 stays one item per kind of request, each with its own count
        // and its own list: one item counting both could only link to one of
        // them. The workbench shows them as a single card, tagging each record
        // with the kind it is.
        const approvalConditions = await decide('approvals', 'read');
        if (approvalConditions) {
          const pending = await approvals.pendingFor(
            reader,
            approvalConditions,
            'workbench',
          );
          // Which of them wait on this reader: in the team's view each card
          // says so (待你审批), since only the named approver can decide.
          const awaitingReader = new Set(
            pending
              .filter((row) => awaitsApproval(row, userId))
              .map(
                (row) => `${String(row.subjectType)}:${String(row.subjectId)}`,
              ),
          );
          const waiting: readonly {
            readonly key: MyWorkItem['key'];
            readonly subjectType: ApprovalSubject;
            readonly collection: string;
            readonly route: string;
            readonly url: string;
            readonly columns: readonly string[];
          }[] = [
            {
              key: 'pendingPurchaseApprovals',
              subjectType: 'purchaseOrder',
              collection: 'purchaseOrders',
              route: '/purchases',
              url: everyone
                ? '/purchases?status=pendingApproval'
                : '/purchases?view=myApproval',
              columns: ['id', 'orderNo', 'neededBy'],
            },
            {
              key: 'pendingDisposalApprovals',
              subjectType: 'disposal',
              collection: 'disposals',
              route: '/disposals',
              url: everyone
                ? '/disposals?status=pendingApproval'
                : '/disposals?view=myApproval',
              columns: ['id', 'disposalNo', 'requestedAt'],
            },
          ];
          for (const entry of waiting) {
            // Only for a reader who may decide that kind — the same condition
            // the list page shows its 待我审批 toggle under.
            if (!(await decide(entry.collection, 'approve'))) continue;
            const read = await decide(entry.collection, 'read');
            const mine = pending.filter(
              (row) => row.subjectType === entry.subjectType,
            );
            // Oldest first, the order `pendingFor` returns them in: what has
            // waited longest is what to decide first.
            const ids = mine
              .map((row) => String(row.subjectId))
              .slice(0, MY_WORK_PREVIEW);
            const rows =
              read && ids.length > 0
                ? await take(entry.collection, read, entry.columns, (query) =>
                    query.where('id', 'in', ids),
                  )
                : [];
            const byId = new Map(rows.map((row) => [String(row.id), row]));
            items.push({
              key: entry.key,
              count: mine.length,
              url: entry.url,
              records: ids.flatMap((id) => {
                const row = byId.get(id);
                if (!row) return [];
                const [, no, date] = entry.columns;
                return [
                  {
                    id,
                    title: String(row[no]),
                    date: asText(row[date]) ?? null,
                    url: `${entry.route}/${id}`,
                    mine: awaitingReader.has(`${entry.subjectType}:${id}`),
                  },
                ];
              }),
            });
          }
        }
      }

      async function collectOrders() {
        const orders = await decide('purchaseOrders', 'read');
        // 待下单: approved, and nobody has placed it yet. Without this an
        // approved order sat in 已通过 with nothing on the board asking for
        // it — 待审批 ends at the decision and 待到货入库 starts at 已下单
        // (2026-10-05). Whose it is follows the same rule as 待到货入库.
        if (orders && (await decide('purchaseOrders', 'order'))) {
          const toPlace = (
            query: ReturnType<
              ReturnType<DatabaseManager['query']>['selectFrom']
            >,
          ) => raisedBy(query.where('status', '=', 'approved'));
          const rows = await take(
            'purchaseOrders',
            orders,
            ['id', 'orderNo', 'neededBy'],
            // The one needed soonest first.
            (query) => toPlace(query).orderBy('neededBy', 'asc'),
          );
          items.push({
            key: 'pendingOrders',
            count: await totalFor(rows, 'purchaseOrders', orders, toPlace),
            url: '/purchases?status=approved',
            records: rows.map((row) => ({
              id: String(row.id),
              title: String(row.orderNo),
              date: asText(row.neededBy) ?? null,
              url: `/purchases/${String(row.id)}`,
            })),
          });
        }
        if (orders && (await decide('purchaseOrders', 'receive'))) {
          // The orders that are this reader's, by the same rule the service
          // uses for everything else on the order (`raisedTheOrder` in
          // `procurement.ts`: its 负责人, or whoever wrote it before handing it
          // over). Handing the order over hands this card over with it.
          const awaiting = (
            query: ReturnType<
              ReturnType<DatabaseManager['query']>['selectFrom']
            >,
          ) =>
            raisedBy(
              query.where('status', 'in', ['ordered', 'partiallyReceived']),
            );
          const rows = await take(
            'purchaseOrders',
            orders,
            ['id', 'orderNo', 'expectedAt'],
            (query) => awaiting(query).orderBy('expectedAt', 'asc'),
          );
          items.push({
            key: 'awaitingReceipt',
            count: await totalFor(rows, 'purchaseOrders', orders, awaiting),
            url: '/purchases?view=awaitingReceipt',
            records: rows.map((row) => ({
              id: String(row.id),
              title: String(row.orderNo),
              date: asText(row.expectedAt) ?? null,
              url: `/purchases/${String(row.id)}`,
            })),
          });
        }
      }

      async function collectDisposals() {
        // An approved disposal is waiting to be carried out, and it is its
        // 负责人's to carry out — or whoever wrote it before handing it over,
        // the same rule 待到货入库 goes by. The service also lets the approver
        // execute it (`NOT_INVOLVED`), but that is a permission, not their
        // work; the card stays narrower than the rule, never wider.
        const disposals = await decide('disposals', 'read');
        if (disposals && (await decide('disposals', 'execute'))) {
          const toExecute = (
            query: ReturnType<
              ReturnType<DatabaseManager['query']>['selectFrom']
            >,
          ) => raisedBy(query.where('status', '=', 'approved'));
          const rows = await take(
            'disposals',
            disposals,
            ['id', 'disposalNo', 'requestedAt'],
            (query) => toExecute(query).orderBy('requestedAt', 'asc'),
          );
          items.push({
            key: 'pendingDisposalExecution',
            count: await totalFor(rows, 'disposals', disposals, toExecute),
            url: '/disposals?status=approved',
            records: rows.map((row) => ({
              id: String(row.id),
              title: String(row.disposalNo),
              date: asText(row.requestedAt) ?? null,
              url: `/disposals/${String(row.id)}`,
            })),
          });
        }
      }

      async function collectRepairs() {
        // A repair that has not come back is open work: chase it, or finish it
        // when the device returns. `result` is the flag — there is no separate
        // status column. Only the reader's own: a repair is finished by its
        // 负责人 (2026-09-28), so somebody else's is not this reader's to-do.
        const repairs = await decide('repairs', 'complete');
        if (repairs) {
          const open = (
            query: ReturnType<
              ReturnType<DatabaseManager['query']>['selectFrom']
            >,
          ) => {
            const inProgress = query.where('result', '=', 'inProgress');
            return reader === null
              ? inProgress
              : inProgress.where('ownerId', '=', reader);
          };
          const rows = await take(
            'repairs',
            repairs,
            ['id', 'repairNo', 'expectedReturnAt'],
            (query) => open(query).orderBy('expectedReturnAt', 'asc'),
          );
          items.push({
            key: 'activeRepairs',
            count: await totalFor(rows, 'repairs', repairs, open),
            url: '/repairs?result=inProgress',
            records: rows.map((row) => ({
              id: String(row.id),
              title: String(row.repairNo),
              date: asText(row.expectedReturnAt) ?? null,
              url: `/repairs/${String(row.id)}`,
            })),
          });
        }
      }

      async function collectAudits() {
        const audits = await decide('auditTasks', 'read');
        if (audits) {
          // `executorIds` is JSON, which a scope may not reach into, so the
          // tasks in progress are read and narrowed here. The same rows give
          // the count and the records.
          const rows = await database
            .query()
            .selectFrom('auditTasks')
            .select(
              countsOnly
                ? ['executorIds', 'ownerId']
                : ['id', 'name', 'plannedEnd', 'executorIds', 'ownerId'],
            )
            .where((eb) => compileAuthzScope(eb, audits.scope))
            .where('status', 'in', ['inProgress', 'pendingDifferences'])
            .orderBy('plannedEnd', 'asc')
            .execute<Row>();
          const mine = rows.filter(
            (row) => reader === null || isMine(row, reader),
          );
          items.push({
            key: 'activeAudits',
            count: mine.length,
            url: '/audits?view=inProgress',
            records: countsOnly
              ? []
              : mine.slice(0, MY_WORK_PREVIEW).map((row) => ({
                  id: String(row.id),
                  title: String(row.name),
                  date: asText(row.plannedEnd) ?? null,
                  url: `/audits/${String(row.id)}`,
                })),
          });
        }
      }

      // 离职交接: somebody marked as left who still has anything unsettled —
      // something they hold, or a record that still names them.
      //
      // Every reader who may recover sees every one of them, and the row says
      // how much of it answers to this reader. It used to be scoped to the
      // owner of the thing held, reasoning that recovering a device belongs
      // to its 负责人 the way chasing a loan back does. Two things were wrong
      // with that. Returning one thing emptied the reader's share and the
      // whole person left their queue, at 已处理 1 / 8 — the membership rule
      // counted the reader's part while the progress beside it counted the
      // person's. And a leaver's own records, which no owner holds, gave
      // nobody a to-do at all: changing the name on a purchase order is the
      // creator's to make, and holding a device is not what makes somebody
      // the person to do it. Recovering is granted by permission, so the
      // owner scope was a convention, not the rule — and the one thing a
      // convention must not do is hide work in one person's inbox while
      // they are away.
      const peopleConditions = await decide('people', 'read');
      await collectLeavers();
      await collectJoiners();
      await collectOverdueLoans();
      await collectDeviceChecks();

      async function collectLeavers() {
        if (!peopleConditions) return;
        const { open, mine, keys, checked } = await unsettled(
          userId,
          decide,
          peopleConditions,
          countsOnly && !everyone,
        );

        // Narrowed to the reader: only a leaver holding something they own.
        if (reader !== null)
          for (const person of [...open.keys()])
            if (!mine.has(person)) open.delete(person);
        // Always a card, even when nobody is leaving: the board keeps an
        // empty column in its place (2026-10-05), and a card that vanished at
        // zero could not be told from one this reader does not have.
        const leavers = (
          query: ReturnType<ReturnType<DatabaseManager['query']>['selectFrom']>,
        ) =>
          query
            .where('employmentStatus', '=', 'left')
            .where('id', 'in', [...open.keys()]);
        // unsettled already restricted its keys to readable leavers.
        const total = open.size;
        const rows =
          total > 0
            ? await take(
                'people',
                peopleConditions,
                ['id', 'name', 'leaveDate', 'position'],
                leavers,
              )
            : [];
        const progress = await handoverProgress(
          rows.map((row) => String(row.id)),
          keys,
          checked,
          decide,
        );
        // Device sync: a leaver whose devices are still online after they
        // left — the card says how many.
        const online =
          review && rows.length
            ? await review.onlineAfterLeaving(
                rows.flatMap((row) => {
                  const leaveDate = asText(row.leaveDate);
                  return leaveDate ? [{ id: String(row.id), leaveDate }] : [];
                }),
              )
            : new Map<string, number>();
        items.push({
          key: 'leaverRecovery',
          count: total,
          url: '/people?employmentStatus=left',
          records: rows.map((row) => ({
            id: String(row.id),
            title: String(row.name),
            // A name alone says who, not what they did here; the job is
            // what tells the reader whose work is coming their way.
            subtitle: asText(row.position) ?? null,
            date: asText(row.leaveDate) ?? null,
            url: `/people/${String(row.id)}`,
            // Nothing of theirs is this reader's: say nothing rather than
            // 其中你负责 0 项, which is a line about the reader on a row
            // that is not about them.
            count: mine.get(String(row.id)) || undefined,
            progress: progress.get(String(row.id)),
            onlineAfterLeaving: online.get(String(row.id)) || undefined,
          })),
        });
      }

      async function collectJoiners() {
        // 入职准备 (2026-10-06): a joiner — somebody entered around their
        // first day rather than long after it (`isJoiner`) — however far off
        // that day, or started, whose kit is not yet in hand. It waited for
        // the fortnight before the first day until the same day: a joiner
        // entered a month ahead then sat on nobody's board, and the card now
        // says how far off the day is instead.
        // There is no cut-off after the first day: somebody still missing
        // half their kit a month in is still somebody to equip, and what they
        // will not get is marked 不需要 on their card. In hand means every
        // item held, reserved or 不需要 (`isPrepared`); with no kit for their
        // department, any device held or reserved. Once in hand the person is
        // stamped `onboardingCompletedAt` and not worked out again, so the
        // register's whole history of joiners is not recomputed on every
        // reading. Granted by `reserve`; under 我负责的 it is the joiners whose
        // 入职负责人 the reader is.
        if (
          !onboarding ||
          !peopleConditions ||
          !(await decide('devices', 'reserve'))
        )
          return;
        let candidates = database
          .query()
          .selectFrom('people')
          .where((eb) => compileAuthzScope(eb, peopleConditions.scope))
          .where((eb) =>
            eb.or([
              eb('employmentStatus', 'is', null),
              eb('employmentStatus', '!=', 'left'),
            ]),
          )
          .where('hireDate', 'is not', null)
          .where('onboardingCompletedAt', 'is', null);
        // Under 我负责的, the joiners whose 入职负责人 is the reader.
        if (reader !== null)
          candidates = candidates.where('onboardingOwnerId', '=', reader);
        const joiners = (
          await candidates
            .select(['id', 'name', 'position', 'hireDate', 'createdAt'])
            .orderBy('hireDate', 'asc')
            .execute<Row>()
        ).filter((row) => isJoiner(row.hireDate, row.createdAt));
        const waiting: MyWorkRecord[] = [];
        let open = 0;
        // Every joiner is worked out together, so one pass answers for all.
        const plans =
          joiners.length > 0
            ? await onboarding.plans()
            : new Map<string, OnboardingPlan>();
        async function markPrepared(id: string) {
          if (countsOnly || dependencies.readOnly?.()) return;
          await database
            .query()
            .updateTable('people')
            .set({ onboardingCompletedAt: new Date() })
            .where('id', '=', id)
            .execute();
        }
        for (const row of joiners) {
          const plan = plans.get(String(row.id));
          if (!plan) continue;
          if (isPrepared(plan)) {
            await markPrepared(String(row.id));
            continue;
          }
          open += 1;
          if (countsOnly || waiting.length >= MY_WORK_PREVIEW) continue;
          waiting.push({
            id: String(row.id),
            title: String(row.name),
            subtitle: asText(row.position) ?? null,
            date: asText(row.hireDate) ?? null,
            url: `/people/${String(row.id)}`,
            ...(plan.required > 0
              ? { progress: { done: plan.prepared, total: plan.required } }
              : {}),
            ...shortOf(plan, today),
          });
        }
        items.push({
          key: 'pendingOnboarding',
          count: open,
          url: '/people',
          records: waiting,
        });
      }

      async function collectOverdueLoans() {
        const devices = await decide('devices', 'read');
        if (devices && (await decide('devices', 'assign'))) {
          // Past its date, not due on it — a loan due this afternoon is not
          // yet anybody's to chase. The same set the nightly job notifies
          // about (`notifyOverdueLoans` in `maintenance.ts`); there is no
          // reminder for it, so this card is the one place that lists them.
          //
          // Everybody who may assign sees every one of them, each row saying
          // whether it is the reader's. It was scoped to `ownerId` on the
          // reasoning that chasing a device back belongs to its 负责人 — but
          // taking it back is granted by permission, so that was a
          // convention, and its cost is that a device lent by somebody on
          // holiday is overdue in one inbox nobody is reading. The 负责人 is
          // still who to ask; it is on the row rather than in the query.
          const dueBack = (
            query: ReturnType<
              ReturnType<DatabaseManager['query']>['selectFrom']
            >,
          ) => {
            const overdue = query
              .where('status', '=', 'onLoan')
              .where('expectedReturnDate', '<', today);
            return reader === null
              ? overdue
              : overdue.where('ownerId', '=', reader);
          };
          // The reader's own first, then the longest overdue: a list that now
          // holds everybody's starts with the part that is theirs. Two reads
          // rather than one ordered by a case expression, which also keeps a
          // device with no 负责人 out of a comparison against the reader.
          const columns = [
            'id',
            'deviceNo',
            'name',
            'expectedReturnDate',
            'ownerId',
            'assigneeType',
            'assigneeId',
          ];
          const soonest = (
            query: ReturnType<
              ReturnType<DatabaseManager['query']>['selectFrom']
            >,
          ) => dueBack(query).orderBy('expectedReturnDate', 'asc');
          const ours =
            reader !== null
              ? []
              : await take('devices', devices, columns, (query) =>
                  soonest(query).where('ownerId', '=', userId),
                );
          const seen = new Set(ours.map((row) => String(row.id)));
          const rows = [
            ...ours,
            ...(await take('devices', devices, columns, soonest)).filter(
              (row) => !seen.has(String(row.id)),
            ),
          ].slice(0, MY_WORK_PREVIEW);
          // Who has it, and who answers for it: the card says whom to chase,
          // and who to ask (2026-10-17).
          const borrowers = await referenceNames(
            database,
            rows.map((row) => ({
              assigneeType: row.assigneeType,
              assigneeId: row.assigneeId,
              ownerId: row.ownerId,
            })),
          );
          items.push({
            key: 'loansDueToday',
            count: await totalFor(rows, 'devices', devices, dueBack),
            url: '/devices?status=onLoan',
            records: rows.map((row) => ({
              id: String(row.id),
              title: `${String(row.deviceNo)} / ${String(row.name)}`,
              // The borrower's name, as data: the card words it.
              subtitle:
                asText(
                  nameOf(borrowers, row, 'assigneeId') as string | undefined,
                ) ?? null,
              date: asText(row.expectedReturnDate) ?? null,
              url: `/devices/${String(row.id)}`,
              mine: asText(row.ownerId) === userId,
              owner: row.ownerId
                ? (asText(
                    nameOf(borrowers, row, 'ownerId') as string | undefined,
                  ) ?? null)
                : null,
            })),
          });
        }
      }

      async function collectDeviceChecks() {
        // MDM 核对 (device sync, 2026-10-15): a device the platforms see
        // otherwise than the register — silent too long, in other hands, or
        // online while on the shelf. Its 负责人 answers for it, so 我负责的
        // narrows to theirs; everybody who may update devices sees all. The
        // column also counts the other two tabs, which were 需要关注 rules for
        // a day: 只在台账 by the same rule, since those devices have a 负责人,
        // and 只在 MDM in both views, since nobody's name is on a record that
        // is not on the register yet — the act it asks for is registering.
        const checkable = await decide('devices', 'read');
        if (
          review &&
          checkable &&
          (await decide('devices', 'update')) &&
          (await review.active())
        ) {
          const all = await review.checks();
          const unmanaged = await review.unmanaged();
          const ids = [
            ...all.map((check) => check.deviceId),
            ...unmanaged.map((device) => device.id),
          ];
          const visible = new Set(
            ids.length === 0
              ? []
              : (
                  await database
                    .query()
                    .selectFrom('devices')
                    .select('id')
                    .where((eb) => compileAuthzScope(eb, checkable.scope))
                    .where('id', 'in', ids)
                    .execute<{ id: string }>()
                ).map((row) => row.id),
          );
          const ours = (id: string, ownerId: string | null) =>
            visible.has(id) && (reader === null || ownerId === reader);
          const checks = all.filter((check) =>
            ours(check.deviceId, check.ownerId),
          );
          const registrable = Boolean(await decide('devices', 'create'));
          items.push({
            key: 'deviceChecks',
            count: checks.length,
            summary: {
              ...(checks.length
                ? {
                    checks: checks.reduce<
                      Partial<
                        Record<
                          'stale' | 'userMismatch' | 'statusMismatch',
                          number
                        >
                      >
                    >(
                      (byKind, check) => ({
                        ...byKind,
                        [check.kind]: (byKind[check.kind] ?? 0) + 1,
                      }),
                      {},
                    ),
                  }
                : {}),
              ...(registrable
                ? { unregistered: (await review.unregistered()).length }
                : {}),
              unmanaged: unmanaged.filter((device) =>
                ours(device.id, device.ownerId),
              ).length,
            },
            url: '/device-sync?view=checks',
            records: countsOnly
              ? []
              : checks.slice(0, MY_WORK_PREVIEW).map((check) => ({
                  id: check.deviceId,
                  title: [check.deviceNo, check.deviceName]
                    .filter(Boolean)
                    .join(' / '),
                  date: check.lastSyncAt,
                  url: `/devices/${check.deviceId}`,
                  mine: check.ownerId === userId,
                  check: {
                    kind: check.kind,
                    critical: check.critical,
                    ...(check.kind === 'userMismatch'
                      ? { userName: check.userName }
                      : {}),
                  },
                })),
          });
        }
      }
      return items;
    },
  };
}
