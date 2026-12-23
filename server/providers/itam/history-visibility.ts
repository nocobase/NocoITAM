import type { DatabaseManager } from '@nocobase/db';

import { findItamCollection } from './collections.js';
import type { HistoryEventRecord, ChangeLogRecord } from './history.js';
import {
  readSet,
  relatedFields,
  totalField,
  type ReadDecision,
} from './read-visibility.js';
import { OWNED_BY_USER } from './recovery.js';

export interface HistoryAccess {
  fields: ReadonlySet<string>;
  allFields?: boolean;
  read: ReadDecision;
}

// Fields copied under different names by the event writers. A summary may
// predate its structured payload, so check the field even if its key is gone.
type Aliases = Record<string, readonly string[]>;
const assignment = {
  assigneeId: [
    'targetId',
    'targetLabel',
    'previousTargetId',
    'previousTargetLabel',
  ],
  assigneeType: ['targetType', 'previousTargetType'],
};
const reservation = {
  reservedForId: ['targetLabel'],
  reservedUntil: ['expired'],
};
const totals = {
  expectedCount: ['expected'],
  countedCount: ['counted'],
  differenceCount: ['differences'],
};
const seats = { seatCount: ['quantity'] };
const incoming = { totalQuantity: ['quantity'] };
const outgoing = { usedQuantity: ['quantity'] };
const aliases: Record<string, Record<string, Aliases>> = {
  devices: {
    assign: assignment,
    transfer: assignment,
    loan: { ...assignment, expectedReturnDate: ['expectedReturnDate'] },
    return: { ...assignment, status: ['nextStatus', 'condition'] },
    reserve: reservation,
    unreserve: reservation,
  },
  entitlements: {
    created: seats,
    seatsAdded: seats,
    seatsRemoved: seats,
    renewalAdvanced: { expiryDate: ['from', 'to'] },
  },
  purchaseOrders: { statusChange: { cancelReason: ['reason'] } },
  disposals: {
    devicesChanged: { deviceCount: ['deviceIds', 'count'] },
    disposalExecuted: { deviceCount: ['count'] },
  },
  auditTasks: {
    statusChange: { ...totals, cancelReason: ['reason'] },
    counted: { ...totals, countedCount: ['counted', 'count'] },
    resolved: { ...totals, differenceCount: ['differences', 'count'] },
  },
  stockItems: {
    created: incoming,
    stockIn: incoming,
    stockedIn: incoming,
    adjust: incoming,
    issue: outgoing,
    consume: outgoing,
    install: outgoing,
    uninstall: outgoing,
    return: outgoing,
  },
  people: {
    accountDisabledOnLeaving: { userId: ['targetLabel'] },
    accountRestoredOnReturning: { userId: ['targetLabel'] },
    left: { leaveDate: ['automatic'] },
  },
  departments: { onboardingKitChanged: { positions: ['position'] } },
};

function reference(row: HistoryEventRecord | ChangeLogRecord) {
  if ('payload' in row) {
    const { payload, type } = row;
    if (payload?.approvalId || type.startsWith('approval'))
      return {
        collection: 'approvals',
        id:
          typeof payload?.approvalId === 'string'
            ? payload.approvalId
            : (row.sourceId ?? ''),
      };
    if (
      payload?.repairId ||
      (type.startsWith('repair') && row.subjectType !== 'repairs')
    )
      return {
        collection: 'repairs',
        id:
          typeof payload?.repairId === 'string'
            ? payload.repairId
            : (row.sourceId ?? ''),
      };
    if (payload?.disposalId)
      return {
        collection: 'disposals',
        id: typeof payload.disposalId === 'string' ? payload.disposalId : '',
      };
  }
  if (
    row.sourceType === 'repair' ||
    row.sourceType === 'disposal' ||
    row.sourceType === 'approval'
  )
    return { collection: row.sourceType + 's', id: row.sourceId ?? '' };
  return undefined;
}

// A departure snapshot stores unrestricted labels, accounts and a combined
// count. Only the handover view can reconstruct a partial list safely.
async function canReadSnapshots(read: ReadDecision) {
  const sources = [
    ...OWNED_BY_USER.map(({ collection }) => collection),
    'stockHoldings',
    'entitlementSeats',
  ];
  const access = await readSet(read, sources);
  return sources.every((name) => {
    const fields = findItamCollection(name)?.fields;
    return (
      fields && access.get(name)?.scope === true && access.can(name, ...fields)
    );
  });
}

/** Project stored and derived events before grouping or counting timeline lines. */
export async function projectHistory(
  database: DatabaseManager,
  collection: string,
  access: HistoryAccess,
  events: readonly HistoryEventRecord[],
  changes: readonly ChangeLogRecord[],
) {
  const { fields, read } = access;
  const hideSnapshots =
    collection === 'people' &&
    events.some((event) => event.type === 'belongingsSnapshot') &&
    !(await canReadSnapshots(read));
  const ids = new Map<string, string[]>();
  for (const row of [...events, ...changes]) {
    const ref = reference(row);
    if (!ref?.id) continue;
    if (!ids.has(ref.collection)) ids.set(ref.collection, []);
    ids.get(ref.collection)!.push(ref.id);
  }
  const sources = new Map(
    await Promise.all(
      [...ids].map(
        async ([name, keys]) =>
          [name, await relatedFields(database, read, name, keys)] as const,
      ),
    ),
  );
  const own = findItamCollection(collection)?.fields ?? [];
  const hiddenSource = { sourceId: null, sourceType: null };
  const visibleChanges = changes
    .filter((row) => access.allFields || !row.field || fields.has(row.field))
    .map((row) => {
      const ref = reference(row);
      return ref && !sources.get(ref.collection)?.get(ref.id)?.has('id')
        ? { ...row, ...hiddenSource }
        : row;
    });
  const visibleEvents = events
    .filter((event) => !hideSnapshots || event.type !== 'belongingsSnapshot')
    .filter(
      (event) =>
        !['productKey', 'seatKey'].includes(event.type) ||
        fields.has('productKey'),
    )
    .map((event) => {
      const ref = reference(event);
      const related = ref && sources.get(ref.collection)?.get(ref.id);
      if (ref && !related)
        return { ...event, ...hiddenSource, summary: '', payload: null };
      const sourceFields = related ?? fields;
      const source = ref?.collection ?? collection;
      const sourceKeys = related
        ? findItamCollection(source)?.fields
        : undefined;
      const payload = { ...event.payload };
      let summary = event.summary;
      // Free text in legacy summaries cannot be safely split into individual fields.
      const omit = (key: string) => {
        if (key in payload) {
          delete payload[key];
          summary = '';
        }
      };
      for (const key of Object.keys(payload)) {
        if (
          (own.includes(key) && !fields.has(key)) ||
          (sourceKeys?.includes(key) && !sourceFields.has(key))
        )
          omit(key);
      }
      const rules = aliases[collection]?.[event.type];
      for (const [field, keys] of Object.entries(rules ?? {})) {
        if (fields.has(field)) continue;
        summary = '';
        for (const key of keys) omit(key);
      }
      if (collection === 'stockItems' && !fields.has('kind')) omit('stockKind');
      if (
        own.includes('status') &&
        !fields.has('status') &&
        (event.type === 'statusChange' || event.type === 'created')
      ) {
        summary = '';
        omit('from');
        omit('to');
      }
      if (related && !related.has('id')) {
        omit('repairId');
        omit('approvalId');
        omit('disposalId');
      }
      if (source === 'repairs') {
        if (!sourceFields.has('result')) {
          omit('disposition');
          if (event.type === 'repairCompleted' || related) summary = '';
        }
        if (
          event.type === 'repairCreated' &&
          (!sourceFields.has('faultDescription') || !sourceFields.has('method'))
        )
          summary = '';
      }
      if (source === 'disposals') {
        if (!sourceFields.has('disposalNo')) omit('targetLabel');
        if (
          related &&
          (!sourceFields.has('disposalNo') || !sourceFields.has('method'))
        )
          summary = '';
      }
      if (source === 'approvals') {
        const total = totalField(collection);
        if (!sourceFields.has('amount') || !total || !fields.has(total))
          omit('amount');

        if (!sourceFields.has('approverIds')) omit('approverId');
        if (
          !sourceFields.has('title') ||
          !fields.has('description') ||
          !fields.has(collection === 'disposals' ? 'disposalNo' : 'orderNo')
        )
          summary = '';
      }
      return {
        ...event,
        ...(related && !related.has('id') ? hiddenSource : {}),
        summary,
        payload: event.payload ? payload : null,
      };
    });
  return { events: visibleEvents, changes: visibleChanges };
}
