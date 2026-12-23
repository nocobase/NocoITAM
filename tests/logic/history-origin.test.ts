// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { findItamCollection } from '../../server/providers/itam/collections.js';
import { createHistoryService } from '../../server/providers/itam/history.js';
import {
  createTestDatabase,
  type TestDatabase,
} from '../support/test-database.js';

/**
 * `actorId` says whose decision a line was; `origin` says how it reached the
 * record. The pair is the point: a write the assistant proposed carries
 * `agent` *and* the user who confirmed its card, because the plugin holds the
 * call until somebody does.
 */
describe('what put a line on the timeline', () => {
  let db: TestDatabase;
  beforeEach(async () => {
    db = await createTestDatabase();
  });
  afterEach(async () => {
    await db.destroy();
  });

  const subject = { subjectType: 'devices', subjectId: 'device-1' };
  const access = {
    fields: new Set(['ownerId', 'status', 'expiryDate']),
    read: async () => undefined,
  };
  const history = () => createHistoryService(db.database);

  it('removes aliases and their summaries without dropping other readable details', async () => {
    const cases: [string, string, string, string[]][] = [
      [
        'devices',
        'transfer',
        'assigneeId',
        ['targetId', 'targetLabel', 'previousTargetId', 'previousTargetLabel'],
      ],
      [
        'devices',
        'return',
        'assigneeId',
        ['previousTargetId', 'previousTargetLabel'],
      ],
      ['devices', 'return', 'status', ['nextStatus', 'condition']],
      ['devices', 'loan', 'assigneeType', ['targetType', 'previousTargetType']],
      ['devices', 'loan', 'expectedReturnDate', ['expectedReturnDate']],
      [
        'devices',
        'unreserve',
        'reservedForId',
        ['reservedForId', 'targetLabel'],
      ],
      ['entitlements', 'seatsAdded', 'seatCount', ['quantity', 'seatCount']],
      ['entitlements', 'seatsRemoved', 'seatCount', ['quantity', 'seatCount']],
      ['stockItems', 'issue', 'usedQuantity', ['quantity']],
      ['stockItems', 'stockIn', 'totalQuantity', ['quantity']],
      ['auditTasks', 'counted', 'countedCount', ['count', 'counted']],
      ['auditTasks', 'resolved', 'differenceCount', ['count', 'differences']],
      ['auditTasks', 'statusChange', 'expectedCount', ['expected']],
      ['auditTasks', 'statusChange', 'cancelReason', ['reason']],
      ['disposals', 'disposalExecuted', 'deviceCount', ['count']],
      ['disposals', 'devicesChanged', 'deviceCount', ['deviceIds']],
      [
        'people',
        'accountDisabledOnLeaving',
        'userId',
        ['userId', 'targetLabel'],
      ],
      ['departments', 'onboardingKitChanged', 'positions', ['position']],
    ];
    const service = history();
    for (const [subjectType, type, field, keys] of cases) {
      const record = { subjectType, subjectId: type + '-' + field };
      const payload = Object.fromEntries(keys.map((key) => [key, 'hidden']));
      await service.record({
        ...record,
        type,
        summary: 'hidden',
        payload: { ...payload, notes: 'visible' },
      });
      const fields = findItamCollection(subjectType)!.fields;
      expect(fields).toContain(field);
      const view = async (visible: string[]) =>
        (
          await service.timeline(record, {
            fields: new Set(visible),
            read: async () => undefined,
          })
        ).data[0].event;
      const restricted = await view(fields.filter((name) => name !== field));
      expect(restricted?.summary).toBe('');
      expect(restricted?.payload).toEqual({ notes: 'visible' });
      expect(await view([...fields])).toMatchObject({
        summary: 'hidden',
        payload,
      });
    }
  });

  it('omits hidden legacy rows and operations before counting and paging', async () => {
    const service = history();
    for (const operationId of [undefined, 'private', 'mixed']) {
      await service.log({
        ...subject,
        operationId,
        action: 'update',
        field: 'purchasePrice',
        oldValue: 123,
        newValue: 456,
      });
    }
    await service.log({
      ...subject,
      operationId: 'mixed',
      action: 'update',
      field: 'status',
      oldValue: 'inStock',
      newValue: 'inUse',
    });
    const page = await service.timeline(subject, {
      ...access,
      kind: 'changes',
      limit: 1,
    });
    expect(page.total).toBe(1);
    expect(page.data[0].changes.map((row) => row.field)).toEqual(['status']);
    expect(
      (await service.timeline(subject, { ...access, offset: 1 })).data,
    ).toEqual([]);
    expect((await service.changes(subject)).total).toBe(4);
  });

  it('is human unless the writer says otherwise', async () => {
    await history().record({
      ...subject,
      type: 'assign',
      summary: 'Assigned',
      actorId: 'user-1',
    });
    const [item] = (await history().timeline(subject, access)).data;
    expect(item?.origin).toBe('human');
  });

  it('keeps the confirming person while naming the assistant', async () => {
    await history().record({
      ...subject,
      type: 'assign',
      summary: 'Assigned',
      actorId: 'user-1',
      origin: 'agent',
      sourceType: 'aiAction',
    });
    const [item] = (await history().timeline(subject, access)).data;
    expect(item?.origin).toBe('agent');
    expect(item?.actorId).toBe('user-1');
  });

  it('reads a value back as the text it was, digits included', async () => {
    // A user id the users plugin issues is all digits; parsed as JSON it
    // came back a number, and the timeline showed the id instead of a name.
    await history().log({
      ...subject,
      action: 'update',
      field: 'ownerId',
      oldValue: 'e000c207-1a27-459c-9b84-c15a8e1b23bc',
      newValue: '390266703839233',
      actorId: 'user-1',
    });
    const [item] = (await history().timeline(subject, access)).data;
    expect(item?.changes[0]?.oldValue).toBe(
      'e000c207-1a27-459c-9b84-c15a8e1b23bc',
    );
    expect(item?.changes[0]?.newValue).toBe('390266703839233');
  });

  it('records it on a field change too', async () => {
    await history().log({
      ...subject,
      action: 'update',
      field: 'status',
      oldValue: 'inStock',
      newValue: 'inUse',
      actorId: 'user-1',
      origin: 'import',
    });
    const [item] = (await history().timeline(subject, access)).data;
    expect(item?.changes[0]?.origin).toBe('import');
  });

  it('tells a scheduled write from a person editing the same field', async () => {
    await history().log({
      ...subject,
      action: 'update',
      field: 'expiryDate',
      oldValue: '2026-01-01',
      newValue: '2027-01-01',
      actorId: 'user-1',
      origin: 'schedule',
    });
    await history().log({
      ...subject,
      action: 'update',
      field: 'expiryDate',
      oldValue: '2027-01-01',
      newValue: '2028-01-01',
      actorId: 'user-1',
    });
    const origins = (await history().timeline(subject, access)).data.map(
      (item) => item.changes[0]?.origin,
    );
    expect(origins).toContain('schedule');
    expect(origins).toContain('human');
  });

  it('logs no change for a decimal read back as text, but does for two texts', async () => {
    const changed = await history().logChanges(
      subject,
      { residualRate: '0.05', code: '0012' },
      { residualRate: 0.05, code: '12' },
    );
    expect(changed).toEqual(['code']);
  });
});
