import type { DatabaseManager } from '@nocobase/db';

import { findItamCollection } from './collections.js';
import type { HistoryEventRecord, ChangeLogRecord } from './history.js';
import {
  relatedFields,
  totalField,
  type ReadDecision,
} from './read-visibility.js';

export interface HistoryAccess {
  fields: ReadonlySet<string>;
  read: ReadDecision;
}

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

/** Project stored and derived events before grouping or counting timeline lines. */
export async function projectHistory(
  database: DatabaseManager,
  collection: string,
  access: HistoryAccess,
  events: readonly HistoryEventRecord[],
  changes: readonly ChangeLogRecord[],
) {
  const { fields, read } = access;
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
    .filter((row) => !row.field || fields.has(row.field))
    .map((row) => {
      const ref = reference(row);
      return ref && !sources.get(ref.collection)?.get(ref.id)?.has('id')
        ? { ...row, ...hiddenSource }
        : row;
    });
  const visibleEvents = events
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
        if (own.includes(key) && !fields.has(key)) omit(key);
      }
      if (own.includes('status') && !fields.has('status')) {
        omit('from');
        omit('to');
      }
      const sourceFields = related ?? fields;
      const source = ref?.collection ?? collection;
      if (related && !related.has('id')) {
        omit('repairId');
        omit('approvalId');
        omit('disposalId');
      }
      if (source === 'repairs') {
        for (const key of [
          'method',
          'cost',
          'result',
          'faultDescription',
          'currency',
        ])
          if (!sourceFields.has(key)) omit(key);
        if (!sourceFields.has('result')) omit('disposition');
        if (
          event.type === 'repairCreated' &&
          (!sourceFields.has('faultDescription') || !sourceFields.has('method'))
        )
          summary = '';
      }
      if (source === 'disposals') {
        if (!sourceFields.has('disposalNo')) omit('targetLabel');
        for (const key of ['method', 'proceeds', 'currency'])
          if (!sourceFields.has(key)) omit(key);
      }
      if (source === 'approvals') {
        const total = totalField(collection);
        if (!sourceFields.has('amount') || !total || !fields.has(total))
          omit('amount');
        if (!sourceFields.has('comment')) omit('comment');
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
