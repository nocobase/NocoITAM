// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { databaseManagerToken } from '@nocobase/db';

import {
  maintenanceServiceToken,
  masterDataServiceToken,
} from '../../server/providers/index.js';
import { addDays, today } from '../../server/providers/itam/dates.js';
import { REPORT_NAMES } from '../../server/providers/itam/reports.js';
import { agentCommandRoutes } from '../../server/routes/itam/agent-commands.js';
import { disposalRoutes } from '../../server/routes/itam/disposals.js';
import { deviceRoutes } from '../../server/routes/itam/devices.js';
import { entitlementRoutes } from '../../server/routes/itam/entitlements.js';
import { masterDataRoutes } from '../../server/routes/itam/master-data.js';
import { purchaseOrderRoutes } from '../../server/routes/itam/purchase-orders.js';
import { repairRoutes } from '../../server/routes/itam/repairs.js';
import { reportRoutes } from '../../server/routes/itam/reports.js';
import { stockRoutes } from '../../server/routes/itam/stock.js';
import { workbenchRoutes } from '../../server/routes/itam/workbench.js';
import { createTestApp, json, type TestApp } from '../support/test-app.js';

const manager = { user: 'mia', role: 'manager' as const };
const employee = { user: 'li', role: 'employee' as const };

describe('maintenance, reminders, workbench and reports', () => {
  let app: TestApp;
  let modelId = '';
  let categoryId = '';
  let locationId = '';
  let personId = '';
  let stockId = '';
  const post = (
    path: string,
    body: Record<string, unknown> = {},
    who: { user: string; role: 'employee' | 'support' | 'manager' } = manager,
  ) => app.request(`/api/itam/${path}`, { ...json(body), ...who });
  const get = (
    path: string,
    who: { user: string; role: 'employee' | 'support' | 'manager' } = manager,
  ) => app.request(`/api/itam/${path}`, who);
  const data = async <T = Record<string, unknown>>(
    response: Response,
  ): Promise<T> => ((await response.json()) as { data: T }).data;
  /** They leave: the date is the only input, and the status follows it. */
  const leave = async (id: string, date = '2020-01-31') => {
    const response = await app.request(`/api/itam/master/people/${id}`, {
      ...json({ leaveDate: date }),
      method: 'PATCH',
      ...manager,
    });
    if (response.status !== 200)
      throw new Error(`leave ${id}: ${await response.text()}`);
  };
  const create = async (path: string, body: Record<string, unknown>) => {
    const response = await post(path, body);
    if (response.status !== 201)
      throw new Error(`${path}: ${await response.text()}`);
    return data<{ id: string }>(response);
  };

  beforeEach(async () => {
    app = await createTestApp({ seeds: true });
    for (const routes of [
      agentCommandRoutes,
      masterDataRoutes,
      deviceRoutes,
      disposalRoutes,
      stockRoutes,
      workbenchRoutes,
      reportRoutes,
      purchaseOrderRoutes,
      repairRoutes,
      entitlementRoutes,
    ]) {
      await app.mount(routes);
    }
    const manufacturer = await create('master/manufacturers', {
      name: 'Test Apple',
    });
    const category = await create('master/categories', {
      name: 'Laptop',
      appliesTo: 'device',
      requiresSerial: true,
      depreciationMethod: 'straightLine',
      usefulLifeMonths: 36,
      residualRate: 0.1,
    });
    categoryId = category.id;
    const accessory = await create('master/categories', {
      name: 'Test Mouse',
      appliesTo: 'accessory',
    });
    modelId = (
      await create('master/models', {
        name: 'MacBook Pro 14',
        categoryId: category.id,
        manufacturerId: manufacturer.id,
      })
    ).id;
    locationId = (
      await create('master/locations', { name: 'HQ', type: 'company' })
    ).id;
    const department = await create('master/departments', { name: 'R&D' });
    personId = (
      await create('master/people', {
        name: 'Li Na',
        departmentId: department.id,
        userId: employee.user,
      })
    ).id;
    const accessoryModel = await create('master/models', {
      name: 'MX Keys',
      categoryId: accessory.id,
      manufacturerId: manufacturer.id,
    });
    stockId = (
      await create('stock', {
        kind: 'accessory',
        name: 'MX Keys',
        categoryId: accessory.id,
        modelId: accessoryModel.id,
        locationId,
        totalQuantity: 1,
        minimumQuantity: 3,
      })
    ).id;
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await app.destroy();
  });

  it('filters cost rows and CSV by both organizational subtrees', async () => {
    const parent = await create('master/departments', { name: 'Operations' });
    const team = await create('master/departments', {
      name: 'Team',
      parentId: parent.id,
    });
    const floor = await create('master/locations', {
      name: 'Floor',
      type: 'floor',
      parentId: locationId,
    });
    await create('master/people', {
      name: 'Inside',
      departmentId: team.id,
      locationId: floor.id,
    });
    await create('master/people', {
      name: 'Other site',
      departmentId: team.id,
    });
    await create('master/people', {
      name: 'Other team',
      departmentId: 'dept-product',
      locationId: floor.id,
    });
    const path = `reports/perPersonCost?departmentId=${parent.id}&locationId=${locationId}`;
    const report = await data<{
      totals: { headcount: number };
      sections: { key: string; rows: { name: string }[] }[];
    }>(await get(path));
    expect(report.totals.headcount).toBe(1);
    expect(
      report.sections
        .find((s) => s.key === 'byPerson')
        ?.rows.map((row) => row.name),
    ).toEqual(['Inside']);
    const csv = await (await get(path + '&format=csv')).text();
    expect(csv).toContain('Inside');
    expect(csv).not.toMatch(/Other site|Other team|Li Na/);
  });

  it('limits device views and changes to local dates and flags only overdue audits', async () => {
    vi.stubEnv('TZ', 'Asia/Shanghai');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 2, 31) });
    const recent = await create('devices', {
      modelId,
      locationId,
      serialNo: 'NEW',
    });
    const old = await create('devices', {
      modelId,
      locationId,
      serialNo: 'OLD',
    });
    const query = app.db.database.query();
    const midnight = new Date(2027, 3, 1);
    const now = new Date('2027-04-01T00:30:00+08:00');
    const before = new Date(midnight.getTime() - 1);
    await query
      .updateTable('devices')
      .set({
        createdAt: midnight,
        updatedAt: midnight,
        lastAuditedAt: midnight,
      })
      .where('id', '=', recent.id)
      .execute();
    await query
      .updateTable('devices')
      .set({
        createdAt: new Date(2025, 0, 1),
        updatedAt: new Date(2026, 0, 1),
        lastAuditedAt: new Date(2026, 0, 1),
      })
      .where('id', '=', old.id)
      .execute();
    const maintenance = app.container.resolve(maintenanceServiceToken);
    expect(
      (await maintenance.reminders('auditOverdue', now)).map(
        (row) => row.subjectId,
      ),
    ).toEqual([old.id]);

    const tomorrow = new Date(2027, 3, 2);
    const times = [
      before,
      midnight,
      new Date(tomorrow.getTime() - 1),
      tomorrow,
    ];
    await query
      .insertInto('historyEvents')
      .values(
        times.map((createdAt, index) => ({
          id: 'event-' + index,
          subjectType: 'devices',
          subjectId: recent.id,
          type: 'audit',
          summary: 'Counted',
          createdAt,
        })),
      )
      .execute();

    vi.setSystemTime(now);
    const stats = await data(await get('devices/stats'));
    expect(stats).toMatchObject({
      availableIdle: 1,
      auditOverdue: 1,
      createdThisMonth: 1,
    });
    for (const [view, id] of [
      ['idle', old.id],
      ['auditOverdue', old.id],
      ['createdThisMonth', recent.id],
    ]) {
      const rows = await data<{ id: string }[]>(
        await get('devices?filter[view]=' + view),
      );
      expect(rows.map((row) => row.id)).toEqual([id]);
    }
    await query
      .updateTable('devices')
      .set({ status: 'disposed', updatedAt: midnight })
      .where('id', '=', old.id)
      .execute();
    expect(await data(await get('devices/stats'))).toMatchObject({
      disposedThisMonth: 1,
      auditOverdue: 0,
    });
    expect(await maintenance.reminders('auditOverdue', now)).toEqual([]);
    const overview = await data<{
      totals: { devices: number; createdInPeriod: number };
      sections: { key: string; rows: Record<string, unknown>[] }[];
    }>(await get('reports/overview?from=2027-04-01&to=2027-04-01'));
    expect(overview.totals).toMatchObject({ devices: 1, createdInPeriod: 1 });
    expect(
      overview.sections.find((s) => s.key === 'byStatus')?.rows,
    ).toContainEqual({ status: 'disposed', count: 1 });
    expect(
      overview.sections.find((s) => s.key === 'byLocation')?.rows,
    ).toMatchObject([{ id: locationId, count: 1 }]);
    const report = await data<{
      sections: { key: string; rows: { id: string }[] }[];
    }>(await get('reports/changes?from=2027-04-01&to=2027-04-01'));
    expect(
      report.sections
        .find((section) => section.key === 'events')
        ?.rows.map((row) => row.id),
    ).toEqual(['event-2', 'event-1']);
  });

  it('counts issues, approved orders and entitlement receipts from local New Year midnight', async () => {
    vi.stubEnv('TZ', 'Asia/Shanghai');
    const query = app.db.database.query();
    const item = await query
      .selectFrom('stockItems')
      .select('id')
      .executeTakeFirstOrThrow<{ id: string }>();
    const midnight = new Date(2027, 0, 1);
    for (const [id, createdAt, quantity] of [
      ['previous', new Date(midnight.getTime() - 1), 3],
      ['current', midnight, 2],
    ] as const) {
      await query
        .insertInto('stockMovements')
        .values({
          id,
          stockItemId: item.id,
          type: 'issue',
          quantity,
          createdAt,
        })
        .execute();
      await query
        .insertInto('purchaseOrders')
        .values({
          id,
          orderNo: id,
          reason: 'newHire',
          ownerId: manager.user,
          status: 'approved',
          createdAt,
          updatedAt: createdAt,
        })
        .execute();
      await query
        .insertInto('purchaseOrderLines')
        .values({
          id,
          purchaseOrderId: id,
          itemType: 'perpetual',
          quantity,
          unitPrice: 15,
          createdAt,
          updatedAt: createdAt,
        })
        .execute();
      await query
        .insertInto('purchaseReceipts')
        .values({
          id,
          purchaseOrderId: id,
          lineId: id,
          generatedType: 'entitlement',
          quantity,
          createdAt,
        })
        .execute();
    }

    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2027-01-01T00:30:00+08:00'),
    });
    expect(await data(await get('stock/stats?kind=accessory'))).toMatchObject({
      issuedThisMonth: 2,
    });
    expect(await data(await get('entitlements/stats'))).toMatchObject({
      spendThisYear: 30,
    });
    for (const role of ['outsideAssets', 'masked', 'devicesOnly'] as const) {
      const who = { role, user: 'viewer' };
      const issued = await app.request(
        '/api/itam/stock/stats?kind=accessory',
        who,
      );
      const spend = await app.request('/api/itam/entitlements/stats', who);
      if (role === 'devicesOnly') {
        expect(issued.status).toBe(403);
        expect(spend.status).toBe(403);
        continue;
      }
      expect(await data(issued)).toMatchObject({ issuedThisMonth: 0 });
      expect(await data(spend)).toMatchObject({
        spendThisYear: role === 'masked' ? null : 0,
      });
    }
    const orders = await data<{ id: string }[]>(
      await get('purchase-orders?filter[view]=approvedThisMonth'),
    );
    expect(orders.map((order) => order.id)).toEqual(['current']);
  });

  it('computes reminders, marks due leavers and recomputes depreciation', async () => {
    const warranty = await create('devices', {
      modelId,
      locationId,
      serialNo: 'SN-1',
      warrantyEndDate: new Date(Date.now() + 5 * 86_400_000)
        .toISOString()
        .slice(0, 10),
      purchaseDate: '2024-01-01',
      purchasePrice: 3600,
    });
    // A past return date is refused; the loan is backdated afterwards.
    const pastLoan = await post(`devices/${warranty.id}/loan`, {
      targetType: 'person',
      targetId: personId,
      expectedReturnDate: '2020-01-01',
    });
    expect(pastLoan.status).toBe(400);
    await post(`devices/${warranty.id}/loan`, {
      targetType: 'person',
      targetId: personId,
      expectedReturnDate: '2999-01-01',
    });
    await app.container
      .resolve(databaseManagerToken)
      .query()
      .updateTable('devices')
      .set({ expectedReturnDate: '2020-01-01' })
      .where('id', '=', warranty.id)
      .execute();
    // A leave date that has come marks the person as left; one still ahead
    // leaves them active.
    const hr = await create('master/departments', { name: 'HR' });
    const leaving = await create('master/people', {
      name: 'Zhou Yi',
      departmentId: hr.id,
      leaveDate: '2020-01-31',
    });
    const staying = await create('master/people', {
      name: 'Wu Qing',
      departmentId: hr.id,
      leaveDate: '2999-01-31',
    });
    const maintenance = app.container.resolve(maintenanceServiceToken);
    // Both were settled when they were written — a date already passed makes
    // somebody left on the spot — so the job has nobody to mark tonight. What
    // it is for is a stored date that merely comes round, which is the
    // `markDueLeavers` call below.
    expect((await maintenance.runJob('leavers')).leavers).toBe(0);
    const run = await maintenance.runJob('daily');
    const statusOf = async (id: string) =>
      (
        await data<{ employmentStatus: string; leaveDate: string }>(
          await get(`master/people/${id}`),
        )
      ).employmentStatus;
    expect(await statusOf(leaving.id)).toBe('left');
    expect(await statusOf(staying.id)).toBe('active');
    // Someone already marked is not marked again; the date still ahead is
    // acted on once it comes — one person, not two.
    expect(
      (
        await app.container
          .resolve(masterDataServiceToken)
          .markDueLeavers('2999-12-31')
      ).left,
    ).toBe(1);
    // The job reports what it did; 需要关注 is read live.
    expect(run.reminders).toBeUndefined();
    const reminders = await app.container
      .resolve(maintenanceServiceToken)
      .reminderCounts();
    const count = (kind: string) =>
      reminders.find((entry) => entry.kind === kind)?.count;
    expect(count('warrantyExpiring')).toBe(1);
    expect(count('lowAccessories')).toBe(1);
    expect(count('auditOverdue')).toBe(1);
    // An overdue loan is no longer a reminder — the workbench's
    // 借出逾期 card answers it live, from the same query — but the
    // daily job still tells the device's 负责人, straight from that query
    // and writing no row (2026-09-28) — and only them since 2026-10-05: the
    // borrower is a person in the register, not somebody who signs in.
    expect(count('loanOverdue')).toBeUndefined();
    expect(run.loansOverdue).toBe(1);
    expect(app.notifications.map((n) => n.to.id)).toEqual([manager.user]);
    // An audit 100 days ago satisfies the global 365-day threshold, but not
    // a category whose own cycle is 90 days.
    await app.container
      .resolve(databaseManagerToken)
      .query()
      .updateTable('devices')
      .set({ lastAuditedAt: new Date(Date.now() - 100 * 86_400_000) })
      .where('id', '=', warranty.id)
      .execute();
    const freshlyAudited = await maintenance.reminderCounts();
    expect(
      freshlyAudited.find((entry) => entry.kind === 'auditOverdue')?.count ?? 0,
    ).toBe(0);
    await app.request(`/api/itam/master/categories/${categoryId}`, {
      ...json({ auditCycleDays: 90 }),
      method: 'PATCH',
      ...manager,
    });
    const shortCycle = await maintenance.reminderCounts();
    expect(
      shortCycle.find((entry) => entry.kind === 'auditOverdue')?.count,
    ).toBe(1);

    const counts = await data<{ kind: string; count: number }[]>(
      await get('workbench/reminders'),
    );
    expect(
      counts.find((entry) => entry.kind === 'warrantyExpiring')?.count,
    ).toBe(1);
    const list = await data<{ id: string; data: { deviceNo: string } }[]>(
      await get('workbench/reminders/warrantyExpiring'),
    );
    expect(list[0]?.data.deviceNo).toBe('DE-000001');
    expect((await get('workbench/reminders', employee)).status).toBe(403);

    // Monthly depreciation says how many devices it recomputed; the
    // scheduler plugin keeps the history, so there is no run list here.
    const monthly = await maintenance.runJob('monthly');
    expect(typeof monthly.depreciated).toBe('number');
    expect((await get('workbench/jobs')).status).toBe(404);
  });

  it('counts a component below its water level, and lists it', async () => {
    // A component is kept as a quantity like an accessory, and its page has
    // always offered a water level; the check used to skip its kind, so the
    // value could be set and never heard about (fixed 2026-09-28).
    const componentCategory = await create('master/categories', {
      name: 'SSD',
      appliesTo: 'component',
    });
    const maker = await create('master/manufacturers', {
      name: 'Test Samsung',
    });
    const componentModel = await create('master/models', {
      name: '1TB NVMe',
      categoryId: componentCategory.id,
      manufacturerId: maker.id,
    });
    const spare = await create('stock', {
      kind: 'component',
      name: '1TB NVMe',
      categoryId: componentCategory.id,
      modelId: componentModel.id,
      locationId,
      totalQuantity: 1,
      minimumQuantity: 4,
    });
    const reminders = await app.container
      .resolve(maintenanceServiceToken)
      .reminderCounts();
    // A rule of its own (2026-10-05): the fixture's accessory, below its
    // level too, counts under 低于水位的配件 instead.
    expect(
      reminders.find((entry) => entry.kind === 'lowComponents')?.count,
    ).toBe(1);
    expect(
      reminders.find((entry) => entry.kind === 'lowAccessories')?.count,
    ).toBe(1);

    // And the named view lists it: 低于水位 compares columns, so it cannot
    // be a filter parameter.
    const listed = await data<{ id: string }[]>(
      await get('stock?filter[kind]=component&filter[view]=lowStock'),
    );
    expect(listed.map((row) => row.id)).toEqual([spare.id]);
  });

  it('judges low stock by the free quantity on the card, the list and the reminder alike', async () => {
    // The card used to compare the total with the water level, so ten in
    // stock with eight out read as fine while the view and the reminder
    // called it low (fixed 2026-12-17).
    const componentCategory = await create('master/categories', {
      name: 'RAM',
      appliesTo: 'component',
    });
    const maker = await create('master/manufacturers', {
      name: 'Test Kingston',
    });
    const componentModel = await create('master/models', {
      name: '16GB DDR5',
      categoryId: componentCategory.id,
      manufacturerId: maker.id,
    });
    const item = (name: string) =>
      create('stock', {
        kind: 'component',
        name,
        categoryId: componentCategory.id,
        modelId: componentModel.id,
        locationId,
        totalQuantity: 10,
        minimumQuantity: 5,
      });
    const low = await item('16GB DDR5 A');
    const atLevel = await item('16GB DDR5 B');
    const database = app.container.resolve(databaseManagerToken);
    for (const [id, used] of [
      [low.id, 8],
      [atLevel.id, 5],
    ] as const)
      await database
        .query()
        .updateTable('stockItems')
        .set({ usedQuantity: used })
        .where('id', '=', id)
        .execute();

    // Two free against five is low; five free against five is not.
    const stats = await data<{ total: number; belowMinimum: number }>(
      await get('stock/stats?kind=component'),
    );
    expect(stats).toMatchObject({ total: 2, belowMinimum: 1 });
    const listed = await data<{ id: string }[]>(
      await get('stock?filter[kind]=component&filter[view]=lowStock'),
    );
    expect(listed.map((row) => row.id)).toEqual([low.id]);
    const reminders = await app.container
      .resolve(maintenanceServiceToken)
      .reminderCounts();
    expect(
      reminders.find((entry) => entry.kind === 'lowComponents')?.count,
    ).toBe(1);
  });

  it('counts subscriptions paying for idle seats, not perpetual licences', async () => {
    // Both have every seat free, past the idle ratio (2026-10-28).
    const subscription = await create('entitlements', {
      kind: 'subscription',
      softwareProductId: 'sp-microsoft-365',
      name: 'Idle subscription',
      licensingModel: 'perUser',
      billingModel: 'perSeat',
      seatCount: 10,
      billingCycle: 'month',
      unitPrice: 10,
      expiryDate: '2999-01-01',
    });
    await create('entitlements', {
      kind: 'perpetual',
      softwareProductId: 'sp-microsoft-365',
      name: 'Idle licence',
      licensingModel: 'perUser',
      seatCount: 10,
    });
    const reminders = await app.container
      .resolve(maintenanceServiceToken)
      .reminderCounts();
    expect(
      reminders.find((entry) => entry.kind === 'entitlementIdle')?.count,
    ).toBe(1);
    // The rule opens the subscriptions alone.
    const listed = await data<{ id: string }[]>(
      await get('entitlements?filter[view]=idleSubscriptions'),
    );
    expect(listed.map((row) => row.id)).toEqual([subscription.id]);
  });

  it('escapes formula-like ledger cells while keeping the UTF-8 BOM and ordinary text', async () => {
    const device = await create('devices', {
      modelId,
      locationId,
      serialNo: 'CSV',
    });
    const names = [
      '=1+1',
      '+2',
      '-3',
      '@name',
      '\ttext',
      '\rtext',
      '\ntext',
      'Office-1',
    ];
    for (const name of names) {
      // Existing and imported records can contain leading whitespace the form trims.
      await app.db.database
        .query()
        .updateTable('devices')
        .set({ name })
        .where('id', '=', device.id)
        .execute();
      const response = await get('reports/ledger?format=csv');
      expect(response.status).toBe(200);
      const csv = Buffer.from(await response.arrayBuffer()).toString('utf8');
      expect(csv.startsWith('\uFEFF# devices\n')).toBe(true);
      const expected = name === 'Office-1' ? name : `'${name}`;
      expect(csv).toContain(
        `,${/[\r\n]/.test(name) ? `"${expected}"` : expected},MacBook Pro 14,`,
      );
    }
  });

  it('reports unlimited-seat licences as neither over-allocated nor idle', async () => {
    const licence = (name: string, body: Record<string, unknown>) =>
      create('entitlements', {
        kind: 'perpetual',
        softwareProductId: 'sp-microsoft-365',
        name,
        ...body,
      });
    const site = await licence('A site licence', { licensingModel: 'site' });
    const free = await licence('B free licence', { licensingModel: 'free' });
    const over = await licence('C over licence', {
      licensingModel: 'perUser',
      seatCount: 2,
    });
    const zero = await licence('D zero licence', {
      licensingModel: 'perUser',
      seatCount: 0,
    });
    const idle = await licence('E idle licence', {
      licensingModel: 'perUser',
      seatCount: 10,
    });
    const database = app.container.resolve(databaseManagerToken);
    for (const [id, assignedCount] of [
      [site.id, 40],
      [free.id, 3],
      [over.id, 5],
      [zero.id, 1],
      [idle.id, 4],
    ] as const) {
      await database
        .query()
        .updateTable('entitlements')
        .set({ assignedCount })
        .where('id', '=', id)
        .execute();
    }

    const report = await data<{
      totals: Record<string, number>;
      sections: { key: string; rows: Record<string, unknown>[] }[];
    }>(await get('reports/softwareCompliance'));
    const section = (key: string) =>
      report.sections.find((entry) => entry.key === key)?.rows ?? [];
    const byName = Object.fromEntries(
      section('entitlements').map((row) => [row.name, row]),
    );
    for (const name of ['A site licence', 'B free licence']) {
      expect(byName[name]).toMatchObject({
        seatCount: null,
        overBy: 0,
        idle: 0,
      });
    }
    expect(byName['A site licence']?.assignedCount).toBe(40);
    expect(byName['D zero licence']).toMatchObject({ seatCount: 0, overBy: 1 });
    expect(
      section('overAllocated').map((row) => [row.name, row.overBy]),
    ).toEqual([
      ['C over licence', 3],
      ['D zero licence', 1],
    ]);
    expect(section('idle').map((row) => [row.name, row.idle])).toEqual([
      ['E idle licence', 6],
    ]);
    expect(report.totals).toMatchObject({
      entitlements: 5,
      seats: 12,
      assigned: 53,
      overAllocated: 2,
    });
  });

  it('answers 需要关注 live, without waiting for the daily job', async () => {
    const lowStock = async () =>
      (
        await data<{ kind: string; count: number }[]>(
          await get('workbench/reminders'),
        )
      ).find((entry) => entry.kind === 'lowAccessories')?.count;
    // The fixture's accessory is already below its level.
    expect(await lowStock()).toBe(1);
    const category = await create('master/categories', {
      name: 'Cables',
      appliesTo: 'accessory',
    });
    const maker = await create('master/manufacturers', { name: 'Test Anker' });
    const model = await create('master/models', {
      name: 'USB-C cable',
      categoryId: category.id,
      manufacturerId: maker.id,
    });
    await create('stock', {
      kind: 'accessory',
      name: 'USB-C cable',
      categoryId: category.id,
      modelId: model.id,
      locationId,
      totalQuantity: 1,
      minimumQuantity: 5,
    });
    // Read again at once: nothing recomputed in between, and it counts.
    expect(await lowStock()).toBe(2);
    // And the card can name what it found, with available against minimum.
    const accessories = (
      await data<
        {
          kind: string;
          preview: { label: string; figures?: [number, number] }[];
        }[]
      >(await get('workbench/reminders'))
    ).find((entry) => entry.kind === 'lowAccessories');
    expect(accessories?.preview).toContainEqual(
      expect.objectContaining({ label: 'USB-C cable', figures: [1, 5] }),
    );
  });

  it("lists every overdue loan, saying which are the reader's own", async () => {
    // Taking a device back is granted by permission rather than by owning
    // the record, so scoping the card to 负责人 was a convention — and its
    // cost was that a device lent by somebody on holiday went overdue in
    // one inbox nobody was reading. The 负责人 is still who to ask; the row
    // says so instead of the query.
    const loan = async (ownerId: string, serialNo: string) => {
      const lent = await create('devices', {
        modelId,
        locationId,
        serialNo,
        ownerId,
      });
      await post(`devices/${lent.id}/loan`, {
        targetType: 'person',
        targetId: personId,
        expectedReturnDate: '2999-01-01',
      });
      await app.container
        .resolve(databaseManagerToken)
        .query()
        .updateTable('devices')
        .set({ expectedReturnDate: '2020-01-01' })
        .where('id', '=', lent.id)
        .execute();
      return lent;
    };
    const mine = await loan(manager.user, 'SN-MINE');
    const theirs = await loan('someone-else', 'SN-THEIRS');
    const work = await data<
      {
        key: string;
        count: number;
        records: { id: string; mine?: boolean }[];
      }[]
    >(await get('workbench/my-work'));
    const loans = work.find((item) => item.key === 'loansDueToday');
    expect(loans?.count).toBe(2);
    // The reader's own first, then the longest overdue.
    expect(loans?.records.map((row) => row.id)).toEqual([mine.id, theirs.id]);
    expect(loans?.records.map((row) => row.mine ?? false)).toEqual([
      true,
      false,
    ]);
  });

  it("makes a leaver everybody's to-do, counting the reader's share", async () => {
    // Another IT person: somebody who may carry the recovery out and
    // answers for none of it. Not the double's `support` role, which grants
    // only `read` — and a card whose buttons would all refuse is not a
    // to-do, so each half now asks for its own act.
    const colleague = { user: 'sam', role: 'manager' as const };
    const hr = await create('master/departments', { name: 'HR' });
    // Issued to them while they still worked here: an assignment refuses
    // somebody who has already left, which is the order this happens in.
    const leaver = await create('master/people', {
      name: 'Zhou Yi',
      departmentId: hr.id,
    });
    const device = await create('devices', {
      modelId,
      locationId,
      serialNo: 'SN-LEFT',
      // Mia answers for it and Sam does not — which decides what each row
      // *says*, not who sees it.
      ownerId: manager.user,
    });
    await post(`devices/${device.id}/assign`, {
      targetType: 'person',
      targetId: leaver.id,
    });
    await leave(leaver.id);
    await app.container.resolve(maintenanceServiceToken).runJob('leavers');

    const workOf = async (who: { user: string; role: 'support' | 'manager' }) =>
      data<
        {
          key: string;
          count: number;
          records: { id: string; count?: number }[];
        }[]
      >(await get('workbench/my-work', who));
    const mine = (await workOf(manager)).find(
      (item) => item.key === 'leaverRecovery',
    );
    expect(mine?.count).toBe(1);
    expect(mine?.records.map((row) => row.id)).toEqual([leaver.id]);
    // The row says how many of this leaver's holdings are the reader's, so it
    // is read without being opened — one device here, not the whole of what
    // they hold.
    expect(mine?.records[0]?.count).toBe(1);
    // Somebody who answers for none of it still sees the person — work must
    // not hide in one reader's inbox — and their row says nothing about a
    // share, rather than 0 项.
    const theirs = (await workOf(colleague)).find(
      (item) => item.key === 'leaverRecovery',
    );
    expect(theirs?.records.map((row) => row.id)).toEqual([leaver.id]);
    expect(theirs?.records[0]?.count).toBeUndefined();

    for (const who of [manager, colleague]) {
      const read = async (suffix: string) =>
        data<{ key: string; count: number; records: unknown[] }[]>(
          await get('workbench/my-work?scope=mine' + suffix, who),
        );
      const board = await read('');
      const badge = await read('&countsOnly=true');
      expect(badge).toEqual(board.map((item) => ({ ...item, records: [] })));
      expect(badge.find((item) => item.key === 'leaverRecovery')?.count).toBe(
        who === manager ? 1 : 0,
      );
    }

    // And it is a to-do rather than a reminder: the same people must not be
    // on one screen as both work and risk.
    const reminders = (await app.container
      .resolve(maintenanceServiceToken)
      .reminderCounts()) as { kind: string }[];
    expect(reminders.map((row) => row.kind)).not.toContain(
      'leftPersonHoldings',
    );
  });

  /**
   * Offboarding's other half. A leaver's own records answer for nothing a
   * holder can hand back, so while the card was scoped to "things whose
   * 负责人 is me" a person who held nothing and owned four records was in
   * nobody's queue at all — and changing the name on a purchase order is
   * its creator's to do, which holding a device never made anybody.
   */
  it('counts a leaver who holds nothing but still has records in their name', async () => {
    const hr = await create('master/departments', { name: 'HR' });
    const owner = await create('master/people', {
      name: 'Zhou Yi',
      departmentId: hr.id,
      // Records are keyed by sign-in, which the person record bridges to.
      userId: 'zhou',
    });
    const quiet = await create('master/people', {
      name: 'Qian Qian',
      departmentId: hr.id,
      userId: 'qian',
    });
    // A joiner they were getting equipped: theirs to hand over.
    await create('master/people', {
      name: 'New Joiner',
      departmentId: hr.id,
      hireDate: addDays(today(), 5),
      onboardingOwnerId: 'zhou',
    });
    await leave(owner.id);
    await leave(quiet.id);

    const work = await data<
      { key: string; records: { id: string; count?: number }[] }[]
    >(await get('workbench/my-work'));
    const leavers = work.find((item) => item.key === 'leaverRecovery');
    // The one with a record to hand over is waiting; the one who left
    // clean is not, so the card does not collect every past leaver.
    expect(leavers?.records.map((row) => row.id)).toEqual([owner.id]);
    // It counts towards the person being unsettled without counting
    // towards anybody's share: handing a record over is a decision, not a
    // thing in somebody's name.
    expect(leavers?.records[0]?.count).toBeUndefined();
  });

  it('derives 在职状态 from the leave date and refuses it as an input', async () => {
    const hr = await create('master/departments', { name: 'HR' });
    const person = await create('master/people', {
      name: 'Zhou Yi',
      departmentId: hr.id,
    });
    const statusOf = async () =>
      (
        await data<{ employmentStatus: string }>(
          await get(`master/people/${person.id}`),
        )
      ).employmentStatus;
    expect(await statusOf()).toBe('active');

    // A date that has come settles it on the spot, not at the next run.
    await app.request(`/api/itam/master/people/${person.id}`, {
      ...json({ leaveDate: '2020-01-31' }),
      method: 'PATCH',
      ...manager,
    });
    expect(await statusOf()).toBe('left');

    // Extending the notice period puts them back, without anything else to undo.
    await app.request(`/api/itam/master/people/${person.id}`, {
      ...json({ leaveDate: '2099-01-31' }),
      method: 'PATCH',
      ...manager,
    });
    expect(await statusOf()).toBe('active');

    // Setting it directly is refused rather than ignored, so a caller is told
    // the field is not theirs instead of watching the value not stick.
    const direct = await app.request(`/api/itam/master/people/${person.id}`, {
      ...json({ employmentStatus: 'left' }),
      method: 'PATCH',
      ...manager,
    });
    expect(direct.status).toBe(400);
    expect(await statusOf()).toBe('active');
  });

  /**
   * The live list cannot say how much of a recovery is done, because what is
   * settled has left it. The snapshot taken as somebody is marked left is
   * the denominator, and what it holds that nobody holds now is the part
   * that is finished — listed, not merely counted, so the reader sees which.
   */
  it('counts only visible holdings and responsibilities before and after handover', async () => {
    const device = await create('devices', {
      modelId,
      locationId,
      serialNo: 'TRANSFER',
      name: 'Private laptop',
      ownerId: employee.user,
    });
    await post(`devices/${device.id}/assign`, {
      targetType: 'person',
      targetId: personId,
    });
    await post(`stock/${stockId}/issue`, {
      holderType: 'person',
      holderId: personId,
      quantity: 1,
    });
    const license = await create('entitlements', {
      kind: 'perpetual',
      softwareProductId: 'sp-microsoft-365',
      name: 'Private license',
      licensingModel: 'perUser',
      seatCount: 1,
    });
    await post(`entitlements/${license.id}/assign-seats`, {
      seats: [{ holderId: personId }],
    });
    await app.db.database
      .query()
      .updateTable('entitlementSeats')
      .set({ account: 'private@example.test' })
      .where('entitlementId', '=', license.id)
      .execute();
    await leave(personId);
    const recovery = async (
      role:
        | 'root'
        | 'manager'
        | 'support'
        | 'limitedDetails'
        | 'peopleAndReminders'
        | 'outsideAssets'
        | 'masked'
        | 'devicesOnly',
    ) =>
      data(
        await app.request(`/api/itam/master/people/${personId}/recovery`, {
          user: 'viewer',
          role,
        }),
      );
    const initial = await recovery('root');
    expect(initial).toMatchObject({
      progress: { done: 0, total: 4 },
      owned: [{ id: device.id }],
    });
    expect(JSON.stringify(initial)).toContain('private@example.test');
    expect(await recovery('support')).toEqual(initial);
    expect(await recovery('manager')).toEqual(initial);
    const history = async (role: Parameters<typeof recovery>[0]) => {
      const response = await app.request(
        `/api/itam/master/people/${personId}/history`,
        { user: 'viewer', role },
      );
      expect(response.status).toBe(200);
      return JSON.stringify(await response.json());
    };
    const full = await history('root');
    expect(full).toContain('Private laptop');
    expect(full).toContain('private@example.test');
    expect(full).toContain('In their name when they left: 4');
    for (const role of ['support', 'manager'] as const) {
      expect(await history(role)).toEqual(full);
    }
    for (const role of [
      'peopleAndReminders',
      'outsideAssets',
      'limitedDetails',
      'devicesOnly',
    ] as const) {
      const restricted = await history(role);
      expect(restricted).not.toContain('belongingsSnapshot');
      expect(restricted).not.toContain('In their name when they left');
      expect(restricted).not.toContain('Private laptop');
      expect(restricted).not.toContain('private@example.test');
    }
    const checkHidden = async () => {
      for (const role of [
        'peopleAndReminders',
        'outsideAssets',
        'masked',
      ] as const) {
        expect(await recovery(role)).toMatchObject({
          items: [],
          settled: [],
          owned: [],
          settledOwned: [],
          progress: { done: 0, total: 0 },
        });
      }
    };
    await checkHidden();
    await post(`devices/${device.id}/return`, { nextStatus: 'inStock' });
    await app.db.database
      .query()
      .updateTable('devices')
      .set({ ownerId: manager.user })
      .where('id', '=', device.id)
      .execute();
    const after = await recovery('root');
    expect(after).toMatchObject({
      progress: { done: 2, total: 4 },
      settled: [{ id: device.id }],
      settledOwned: [{ id: device.id }],
    });
    expect(await recovery('manager')).toEqual(after);
    expect(await recovery('support')).toEqual(after);
    expect(await recovery('devicesOnly')).toMatchObject({
      progress: { done: 2, total: 2 },
    });
    await checkHidden();
    const seat = await app.db.database
      .query()
      .selectFrom('entitlementSeats')
      .select('id')
      .where('entitlementId', '=', license.id)
      .executeTakeFirstOrThrow<{ id: string }>();
    await post(`entitlements/${license.id}/reclaim-seats`, {
      seatIds: [seat.id],
    });
    const complete = await recovery('manager');
    expect(JSON.stringify(complete)).toContain('private@example.test');
    const partial = await recovery('limitedDetails');
    expect(partial).toMatchObject({ progress: { done: 3, total: 4 } });
    expect(JSON.stringify(partial)).not.toContain('private@example.test');
    await checkHidden();
  });

  it('projects repair details and stored history on Asset Steward device reads', async () => {
    const device = await create('devices', {
      modelId,
      locationId,
      serialNo: 'REPAIR',
    });
    const repair = await create('repairs', {
      deviceId: device.id,
      method: 'internal',
      faultDescription: 'Private keyboard failure',
      faultCategory: 'keyboard',
      expectedReturnAt: '2030-01-01',
    });
    const read = async (
      role:
        | 'manager'
        | 'support'
        | 'root'
        | 'noRelated'
        | 'outsideRelated'
        | 'limitedDetails',
    ) => {
      const response = await app.request(
        '/api/assistant/records/devices/' + device.id,
        { user: 'viewer', role },
      );
      expect(response.status).toBe(200);
      return data<{
        related: { repairs?: unknown[] };
        history: { summary: string }[];
      }>(response);
    };
    const full = await read('root');
    expect(full.related.repairs).toMatchObject([
      { id: repair.id, faultDescription: 'Private keyboard failure' },
    ]);
    expect(JSON.stringify(full.history)).toContain('Private keyboard failure');
    expect(await read('manager')).toEqual(full);
    expect(await read('support')).toEqual(full);
    for (const role of [
      'noRelated',
      'outsideRelated',
      'limitedDetails',
    ] as const) {
      const result = await read(role);
      expect(JSON.stringify(result)).not.toContain('Private keyboard failure');
      if (role === 'limitedDetails')
        expect(result.related.repairs).toMatchObject([{ id: repair.id }]);
      else expect(result.related.repairs ?? []).toEqual([]);
    }
  });

  it('protects device names in both reminder previews and details', async () => {
    const device = await create('devices', {
      modelId,
      locationId,
      serialNo: 'WARRANTY',
      name: 'Private warranty device',
      warrantyEndDate: addDays(today(), 5),
    });
    await post(`devices/${device.id}/assign`, {
      targetType: 'person',
      targetId: personId,
    });
    for (const role of [
      'manager',
      'support',
      'peopleAndReminders',
      'outsideAssets',
      'masked',
    ] as const) {
      const path = '/api/itam/workbench/reminders';
      const who = { role, user: 'viewer' };
      const counts = await data<
        { kind: string; count: number; preview: unknown[] }[]
      >(await app.request(path, who));
      const entry = counts.find((row) => row.kind === 'warrantyExpiring');
      const details = await data<unknown[]>(
        await app.request(path + '/warrantyExpiring', who),
      );
      if (role === 'manager' || role === 'support') {
        expect(entry).toMatchObject({
          count: 1,
          preview: [{ label: 'Private warranty device' }],
        });
        expect(details).toMatchObject([
          { data: { name: 'Private warranty device' } },
        ]);
      } else {
        expect(entry?.count ?? 0).toBe(0);
        expect(JSON.stringify(counts)).not.toContain('Private warranty device');
        expect(details).toEqual([]);
      }
    }
  });

  it('keeps what a leaver had, so a settled item still reads', async () => {
    const hr = await create('master/departments', { name: 'HR' });
    const leaver = await create('master/people', {
      name: 'Zhou Yi',
      departmentId: hr.id,
    });
    const device = await create('devices', {
      modelId,
      locationId,
      serialNo: 'SN-SNAP',
      ownerId: manager.user,
    });
    await post(`devices/${device.id}/assign`, {
      targetType: 'person',
      targetId: leaver.id,
    });
    await leave(leaver.id);

    const recovery = async () =>
      data<{
        items: { id: string }[];
        settled: { id: string; label: string }[];
      }>(await get(`master/people/${leaver.id}/recovery`));
    const before = await recovery();
    expect(before.items.map((item) => item.id)).toEqual([device.id]);
    expect(before.settled).toEqual([]);

    await post(`devices/${device.id}/return`, { nextStatus: 'inStock' });
    const after = await recovery();
    // Gone from what is left, still in what the recovery was.
    expect(after.items).toEqual([]);
    expect(after.settled.map((item) => item.id)).toEqual([device.id]);
  });

  it('prepares a leaver recovery once and hands it to the owner', async () => {
    const hr = await create('master/departments', { name: 'HR' });
    // Issued to them while they still worked here: an assignment refuses
    // somebody who has already left, which is the order this happens in.
    const leaver = await create('master/people', {
      name: 'Zhou Yi',
      departmentId: hr.id,
    });
    const device = await create('devices', {
      modelId,
      locationId,
      serialNo: 'SN-PREP',
      ownerId: manager.user,
    });
    await post(`devices/${device.id}/assign`, {
      targetType: 'person',
      targetId: leaver.id,
    });
    await leave(leaver.id);
    const maintenance = app.container.resolve(maintenanceServiceToken);
    const first = await maintenance.runJob('leavers');
    expect(first.recoveriesPrepared).toBe(1);

    const events = await app.container
      .resolve(databaseManagerToken)
      .query()
      .selectFrom('historyEvents')
      .select(['type', 'payload', 'origin'])
      .where('subjectType', '=', 'people')
      .where('subjectId', '=', leaver.id)
      .where('type', '=', 'recoveryPrepared')
      .execute<{ type: string; payload: unknown; origin: string | null }>();
    expect(events).toHaveLength(1);
    expect(events[0]?.origin).toBe('schedule');

    // The owner is told their own part, and only theirs.
    expect(app.notifications.some((n) => n.to.id === manager.user)).toBe(true);

    // A second night does not prepare it again, because the event is both the
    // preparation and the record that it was made.
    expect((await maintenance.runJob('leavers')).recoveriesPrepared).toBe(0);
  });

  it('keeps the same readable report sections in JSON and CSV, including scoped repairs and masked costs', async () => {
    const device = await create('devices', {
      modelId,
      locationId,
      serialNo: 'SCOPE',
      name: 'Restricted laptop',
      purchasePrice: 2400,
    });
    const repair = await create('repairs', {
      deviceId: device.id,
      method: 'internal',
      faultDescription: 'Keyboard',
      faultCategory: 'keyboard',
      expectedReturnAt: '2030-01-01',
    });
    await app.db.database
      .query()
      .updateTable('repairs')
      .set({ cost: 731, actualReturnAt: today() })
      .where('id', '=', repair.id)
      .execute();
    const report = async (
      name: string,
      role:
        | 'manager'
        | 'support'
        | 'devicesOnly'
        | 'outsideAssets'
        | 'masked'
        | 'noCost'
        | 'hiddenRepairCost'
        | 'outsideRelated'
        | 'scoped',
    ) => {
      const response = await app.request('/api/itam/reports/' + name, {
        user: 'tester',
        role,
      });
      expect(response.status).toBe(200);
      return data<{
        sections: {
          key: string;
          rows: Record<string, unknown>[];
          columns: string[];
        }[];
        totals: Record<string, unknown>;
      }>(response);
    };
    for (const name of REPORT_NAMES) {
      const full = await report(name, 'manager');
      const support = await report(name, 'support');
      expect(support.sections).toEqual(full.sections);
      expect(support.totals).toEqual(full.totals);
      const limited = await report(name, 'devicesOnly');
      expect(JSON.stringify(limited)).not.toContain('MX Keys');
      expect(JSON.stringify(await report(name, 'outsideAssets'))).not.toContain(
        'Restricted laptop',
      );
      expect(JSON.stringify(await report(name, 'masked'))).not.toContain(
        'Restricted laptop',
      );
    }
    expect((await report('overview', 'manager')).totals.repairSpend).toBe(731);
    for (const role of ['outsideAssets', 'outsideRelated'] as const) {
      expect((await report('overview', role)).totals.repairSpend).toBe(0);
    }
    for (const role of ['devicesOnly', 'hiddenRepairCost'] as const) {
      expect((await report('overview', role)).totals).not.toHaveProperty(
        'repairSpend',
      );
    }
    expect((await report('repairs', 'hiddenRepairCost')).totals).toEqual({
      repairs: 1,
      currency: expect.any(String),
    });
    expect((await report('repairs', 'outsideRelated')).totals.repairs).toBe(0);
    expect(
      Number(
        (await report('ledger', 'hiddenRepairCost')).sections[0]?.rows[0]
          ?.purchasePrice,
      ),
    ).toBe(2400);
    expect((await report('repairs', 'manager')).totals.repairCost).toBe(731);
    expect((await report('repairs', 'devicesOnly')).totals).not.toHaveProperty(
      'repairs',
    );
    expect((await report('repairs', 'outsideAssets')).totals.repairs).toBe(0);
    expect((await report('repairs', 'noCost')).totals).not.toHaveProperty(
      'repairCost',
    );
    expect(
      (await report('ledger', 'masked')).sections[0]?.columns,
    ).not.toContain('name');
    expect((await report('ledger', 'scoped')).totals.stock).toBe(0);
    const csv = await app.request('/api/itam/reports/ledger?format=csv', {
      role: 'devicesOnly',
      user: 'viewer',
    });
    expect(await csv.text()).not.toContain('# stock');
    for (const role of ['devicesOnly', 'outsideAssets', 'masked'] as const) {
      const details = await app.request(
        '/api/itam/workbench/reminders/lowAccessories',
        { role, user: 'tester' },
      );
      expect(await data(details)).toEqual([]);
      const reminders = await app.request('/api/itam/workbench/reminders', {
        role,
        user: 'tester',
      });
      expect(reminders.status).toBe(200);
      expect(await reminders.text()).not.toContain('MX Keys');
    }
  });
  it('keeps hidden references blocking deletion and checks the target on each preview route', async () => {
    const device = await create('devices', {
      modelId,
      locationId,
      serialNo: 'BLOCKER',
    });
    const target = 'master/categories/' + categoryId;
    for (const path of [target, 'devices/' + device.id, 'stock/' + stockId]) {
      const preview = '/api/itam/' + path + '/delete-impact';
      expect((await app.request(preview, manager)).status).toBe(200);
      expect((await app.request(preview, employee)).status).toBe(403);
      expect(
        (await app.request(preview, { role: 'scoped', user: 'other' })).status,
      ).toBe(404);
    }
    const path = '/api/itam/' + target;
    expect(
      (
        await data<{ references: unknown[] }>(
          await app.request(path + '/delete-impact', manager),
        )
      ).references.length,
    ).toBeGreaterThan(0);
    for (const role of ['outsideAssets', 'masked'] as const) {
      const who = { role, user: 'tester' };
      expect(
        await data(await app.request(path + '/delete-impact', who)),
      ).toMatchObject({ level: 'blocked', references: [] });
      const deleted = await app.request(path, { ...who, method: 'DELETE' });
      expect(deleted.status).toBe(409);
      expect(await deleted.json()).toMatchObject({
        impact: { level: 'blocked', references: [] },
      });
      const counts = await data(
        await app.request('/api/itam/master/categories/counts', who),
      );
      expect(counts.models).toEqual({});
    }
  });
  it('counts what a disposed device cost in both reports, and nothing else of it', async () => {
    for (const [serialNo, purchasePrice, purchaseDate] of [
      ['PAID-1', 1000, '2025-02-01'],
      ['PAID-2', 500, '2025-12-31'],
      ['PAID-3', 70, '2026-01-01'],
    ] as const)
      await create('devices', {
        modelId,
        locationId,
        serialNo,
        purchaseDate,
        purchasePrice,
      });
    await app.db.database
      .query()
      .updateTable('devices')
      .set({ status: 'disposed' })
      .where('serialNo', '=', 'PAID-2')
      .execute();
    interface Report {
      readonly totals: Record<string, number | null>;
      readonly sections: {
        readonly key: string;
        readonly rows: Record<string, unknown>[];
      }[];
    }
    const report = (name: string, as = manager) =>
      get(`reports/${name}?from=2025-01-01&to=2025-12-31`, as).then((answer) =>
        data<Report>(answer),
      );
    const overview = await report('overview');
    const costs = await report('costs');
    const spent = costs.sections
      .find((section) => section.key === 'spendByMonth')
      ?.rows.reduce((sum, row) => sum + Number(row.amount), 0);
    expect(spent).toBe(1500);
    expect(overview.totals.purchaseSpend).toBe(1500);
    expect(overview.totals.devices).toBe(2);
    expect(
      overview.sections
        .find((section) => section.key === 'byAge')
        ?.rows.reduce((sum, row) => sum + Number(row.count), 0),
    ).toBe(2);
  });

  it('narrows the overview’s repairs and disposals to its filters', async () => {
    const other = await create('master/locations', {
      name: 'Branch',
      type: 'other',
    });
    const made: Record<string, string> = {};
    for (const [serialNo, at] of [
      ['HERE-1', locationId],
      ['HERE-2', locationId],
      ['AWAY-1', String(other.id)],
    ] as const)
      made[serialNo] = String(
        (await create('devices', { modelId, locationId: at, serialNo })).id,
      );
    const query = () => app.db.database.query();
    for (const [serialNo, cost] of [
      ['HERE-1', 100],
      ['AWAY-1', 40],
    ] as const) {
      const repair = await create('repairs', {
        deviceId: made[serialNo],
        method: 'internal',
        faultDescription: 'Broken',
        faultCategory: 'keyboard',
        expectedReturnAt: '2030-01-01',
      });
      await query()
        .updateTable('repairs')
        .set({ cost, actualReturnAt: '2025-06-01' })
        .where('id', '=', String(repair.id))
        .execute();
    }
    const disposal = await create('disposals', {
      description: 'Worn out',
      recipientName: 'A buyer',
      method: 'sale',
      reason: 'endOfLife',
      dataWipe: 'notRequired',
      deviceIds: Object.values(made),
    });
    await query()
      .updateTable('disposals')
      .set({ status: 'executed', disposedAt: '2025-06-01', proceeds: 300 })
      .where('id', '=', String(disposal.id))
      .execute();
    const totals = async (filter = '') =>
      (
        await data<{ totals: Record<string, number> }>(
          await get(
            `reports/overview?from=2025-01-01&to=2025-12-31${filter}`,
            manager,
          ),
        )
      ).totals;
    expect(await totals()).toMatchObject({
      repairSpend: 140,
      disposedInPeriod: 3,
      disposalProceeds: 300,
    });
    // A category counts what the ones under it hold.
    const parent = await create('master/categories', {
      name: 'Endpoints',
      appliesTo: 'device',
    });
    await query()
      .updateTable('categories')
      .set({ parentId: String(parent.id) })
      .where('id', '=', categoryId)
      .execute();
    for (const id of [categoryId, String(parent.id)])
      expect(await totals(`&categoryId=${id}`)).toMatchObject({
        devices: 3,
        repairSpend: 140,
        disposedInPeriod: 3,
        disposalProceeds: 300,
      });
    // The lot's proceeds split by device, so the two add up to the whole.
    expect(await totals(`&locationId=${locationId}`)).toMatchObject({
      repairSpend: 100,
      disposedInPeriod: 2,
      disposalProceeds: 200,
    });
    expect(await totals(`&locationId=${String(other.id)}`)).toMatchObject({
      repairSpend: 40,
      disposedInPeriod: 1,
      disposalProceeds: 100,
    });
  });

  it('counts on a record’s page only what the reader may see', async () => {
    await create('devices', { modelId, locationId, serialNo: 'COUNTED' });
    const stats = async (path: string, who: typeof manager | object) => {
      const response = await app.request(
        `/api/itam/master/${path}/stats`,
        who as typeof manager,
      );
      expect(response.status).toBe(200);
      return data<{
        counts: Record<string, number>;
        devicesByStatus: Record<string, number>;
      }>(response);
    };
    const paths = [
      `categories/${categoryId}`,
      `models/${modelId}`,
      `locations/${locationId}`,
    ];
    for (const path of paths)
      expect((await stats(path, manager)).devicesByStatus).toMatchObject({
        inStock: 1,
      });
    const restricted = { user: 'tester', role: 'outsideAssets' as const };
    for (const path of [paths[0], paths[2]]) {
      const seen = await stats(path, restricted);
      expect(seen.devicesByStatus).toEqual({});
      expect(seen.counts.models ?? 0).toBe(0);
      expect(seen.counts.stockItems).toBe(0);
      expect(seen.counts.stockQuantity ?? 0).toBe(0);
    }
  });

  it('answers "my work" by role and builds the reports', async () => {
    const device = await create('devices', {
      modelId,
      locationId,
      serialNo: 'SN-2',
      purchaseDate: '2025-01-15',
      purchasePrice: 2400,
    });
    await post(`devices/${device.id}/assign`, {
      targetType: 'person',
      targetId: personId,
    });
    await create('repairs', {
      deviceId: device.id,
      method: 'internal',
      faultDescription: 'The E key sticks',
      faultCategory: 'keyboard',
      expectedReturnAt: '2030-01-01',
    });
    const itWork = await data<{ key: string; count: number }[]>(
      await get('workbench/my-work'),
    );
    expect(itWork.map((item) => item.key)).toContain('loansDueToday');
    const employeeWork = await data<{ key: string; count: number }[]>(
      await get('workbench/my-work', employee),
    );
    expect(employeeWork).toEqual([]);

    const overview = await data<{
      totals: Record<string, number | null>;
      sections: { key: string; rows: Record<string, unknown>[] }[];
    }>(await get('reports/overview?from=2025-01-01&to=2025-12-31'));
    expect(overview.totals.devices).toBe(1);
    // The repair took the only device out of use.
    expect(overview.totals.utilization).toBe(0);
    expect(overview.totals.purchaseSpend).toBe(2400);
    expect(
      overview.sections
        .find((section) => section.key === 'byStatus')
        ?.rows.find((row) => row.status === 'inRepair')?.count,
    ).toBe(1);

    const repairReport = await data<{ totals: Record<string, number> }>(
      await get('reports/repairs'),
    );
    expect(repairReport.totals.repairs).toBe(1);
    const perPerson = await data<{
      sections: { key: string; rows: Record<string, unknown>[] }[];
    }>(await get('reports/perPersonCost'));
    const li = perPerson.sections
      .find((section) => section.key === 'byPerson')
      ?.rows.find((row) => row.name === 'Li Na');
    expect(li?.devices).toBe(1);
    expect(li?.annualDepreciation).toBe(720);

    expect((await get('reports/unknown')).status).toBe(400);
    expect((await get('reports/ledger', employee)).status).toBe(403);
    const csv = await get('reports/ledger?format=csv');
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toContain('text/csv');
    expect(await csv.text()).toContain('DE-000001');
  });
});
