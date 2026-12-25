// @vitest-environment node
import {
  overlappingWrites,
  queuedWrites,
} from '../support/overlapping-writes.js';
import { databaseManagerToken } from '@nocobase/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { approvalRoutes } from '../../server/routes/itam/approvals.js';
import { deviceRoutes } from '../../server/routes/itam/devices.js';
import { auditRoutes } from '../../server/routes/itam/audits.js';
import { disposalRoutes } from '../../server/routes/itam/disposals.js';
import { workbenchRoutes } from '../../server/routes/itam/workbench.js';
import { masterDataRoutes } from '../../server/routes/itam/master-data.js';
import { purchaseOrderRoutes } from '../../server/routes/itam/purchase-orders.js';
import { repairRoutes } from '../../server/routes/itam/repairs.js';
import { entitlementRoutes } from '../../server/routes/itam/entitlements.js';
import { stockRoutes } from '../../server/routes/itam/stock.js';
import {
  readerFor,
  getRecord,
} from '../../server/providers/itam-agents/reads.js';
import { materialOf } from '../../server/providers/itam/approval-review.js';
import { unrestricted } from '../../server/providers/itam/authz-filter.js';
import { disposalServiceToken } from '../../server/providers/itam/disposals.js';
import { createTestApp, json, type TestApp } from '../support/test-app.js';

const manager = { user: 'mia', role: 'manager' as const };
const approver = { user: 'ann', role: 'manager' as const };
const employee = { user: 'li', role: 'employee' as const };
const stranger = { user: 'zhang', role: 'employee' as const };

interface Fixture {
  readonly vendorId: string;
  readonly locationId: string;
  readonly otherLocationId: string;
  readonly modelId: string;
  readonly personId: string;
  readonly otherPersonId: string;
  readonly licenseId: string;
  readonly componentId: string;
}

async function seedFixture(app: TestApp): Promise<Fixture> {
  const create = async (path: string, body: Record<string, unknown>) => {
    const response = await app.request(`/api/itam/${path}`, {
      ...json(body),
      ...manager,
    });
    if (response.status !== 201)
      throw new Error(`${path}: ${await response.text()}`);
    return ((await response.json()) as { data: { id: string } }).data.id;
  };
  const manufacturerId = await create('master/manufacturers', {
    name: 'Test Apple',
  });
  const laptop = await create('master/categories', {
    name: 'Laptop',
    appliesTo: 'device',
    requiresSerial: true,
  });
  const ram = await create('master/categories', {
    name: 'Memory',
    appliesTo: 'component',
  });
  const software = await create('master/categories', {
    name: 'Design',
    appliesTo: 'entitlement',
  });
  const departmentId = await create('master/departments', { name: 'R&D' });
  const locationId = await create('master/locations', {
    name: 'HQ',
    type: 'company',
  });
  const productId = await create('master/softwareProducts', {
    name: 'Test Figma',
    categoryId: software,
    deliveryMethod: 'onPremise',
  });
  return {
    vendorId: await create('master/vendors', {
      name: 'Repair shop',
      types: ['repairProvider'],
    }),
    locationId,
    otherLocationId: await create('master/locations', {
      name: 'Branch',
      type: 'building',
      parentId: locationId,
    }),
    modelId: await create('master/models', {
      name: 'MacBook Pro 14',
      categoryId: laptop,
      manufacturerId,
    }),
    personId: await create('master/people', {
      name: 'Li Na',
      departmentId,
      userId: employee.user,
    }),
    otherPersonId: await create('master/people', {
      name: 'Zhang Wei',
      departmentId,
      userId: stranger.user,
    }),
    licenseId: await create('entitlements', {
      kind: 'perpetual',
      name: 'Figma Pro',
      softwareProductId: productId,
      licensingModel: 'perDevice',
      seatCount: 5,
    }),
    componentId: await create('stock', {
      kind: 'component',
      name: '16 GB RAM',
      categoryId: ram,
      modelId: await create('master/models', {
        name: '16 GB DDR5',
        categoryId: ram,
        manufacturerId,
      }),
      locationId,
      totalQuantity: 10,
    }),
  };
}

describe('repairs, audits and disposals', () => {
  let app: TestApp;
  let fixture: Fixture;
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
  const createDevice = async (body: Record<string, unknown> = {}) => {
    const response = await post('devices', {
      modelId: fixture.modelId,
      locationId: fixture.locationId,
      serialNo: `SN-${Math.random().toString(36).slice(2, 8)}`,
      ...body,
    });
    expect(response.status).toBe(201);
    return data<{ id: string; deviceNo: string; status: string }>(response);
  };
  const assign = async (deviceId: string, personId: string) => {
    const response = await post(`devices/${deviceId}/assign`, {
      targetType: 'person',
      targetId: personId,
    });
    expect(response.status).toBe(200);
  };

  beforeEach(async () => {
    app = await createTestApp({ seeds: true });
    for (const routes of [
      masterDataRoutes,
      deviceRoutes,
      stockRoutes,
      entitlementRoutes,
      purchaseOrderRoutes,
      approvalRoutes,
      repairRoutes,
      auditRoutes,
      disposalRoutes,
      workbenchRoutes,
    ]) {
      await app.mount(routes);
    }
    fixture = await seedFixture(app);
  });

  afterEach(async () => {
    await app.destroy();
  });

  it('creates no disposal that says wiped without saying how', async () => {
    const device = await createDevice();
    const dispose = (wipeMethod?: string) =>
      post('disposals', {
        recipientName: 'Recycler',
        method: 'scrap',
        reason: 'damaged',
        description: 'Broken',
        deviceIds: [device.id],
        dataWipe: 'wiped',
        ...(wipeMethod ? { wipeMethod } : {}),
      });
    const refused = await dispose();
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ field: 'wipeMethod' });
    expect((await dispose('erase')).status).toBe(201);
  });

  it('clears the reservation and the department when a count corrects the status', async () => {
    const held = await createDevice();
    const kept = await createDevice();
    expect(
      (
        await post(`devices/${kept.id}/reserve`, {
          reservedForType: 'person',
          reservedForId: fixture.personId,
          reservedUntil: '2099-01-01',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await post(`devices/${held.id}/assign`, {
          targetType: 'person',
          targetId: fixture.personId,
        })
      ).status,
    ).toBe(200);
    const department = await data<{ id: string }>(
      await post('master/departments', { name: 'Field team' }),
    );
    await app.request(`/api/itam/devices/${held.id}`, {
      ...json({ departmentId: department.id }),
      method: 'PATCH',
      ...manager,
    });
    const task = await data<{ id: string }>(
      await post('audits', {
        name: 'Count',
        scope: { deviceIds: [held.id, kept.id] },
        plannedStart: '2026-09-01',
        plannedEnd: '2026-09-30',
        executorIds: ['ann'],
      }),
    );
    await post(`audits/${task.id}/start`);
    const items = await data<{ id: string; deviceId: string }[]>(
      await get(`audits/${task.id}/items`),
    );
    const item = (id: string) =>
      items.find((entry) => entry.deviceId === id)!.id;
    expect(
      (
        await post(`audits/${task.id}/count`, {
          items: [
            {
              itemId: item(held.id),
              result: 'mismatch',
              actualStatus: 'inStock',
            },
            {
              itemId: item(kept.id),
              result: 'mismatch',
              actualStatus: 'retired',
            },
          ],
        })
      ).status,
    ).toBe(200);
    expect((await post(`audits/${task.id}/finish`)).status).toBe(200);
    const reconciled = await post(`audits/${task.id}/resolve`, {
      items: [held, kept].map((device) => ({
        itemId: item(device.id),
        resolution: 'updateToActual',
      })),
    });
    expect(reconciled.status).toBe(200);
    expect(await data(await get(`devices/${held.id}`))).toMatchObject({
      status: 'inStock',
      assigneeId: null,
      departmentId: null,
    });
    expect(await data(await get(`devices/${kept.id}`))).toMatchObject({
      status: 'retired',
      reservedForId: null,
      reservedUntil: null,
    });
  });

  it('reports the submitted field for missing references, including concurrent deletion', async () => {
    const source = await createDevice();
    const task = await data<{ id: string }>(
      await post('audits', {
        name: 'Count',
        scope: { deviceIds: [source.id] },
        plannedStart: '2026-09-01',
        plannedEnd: '2026-09-30',
        executorIds: ['ann'],
      }),
    );
    expect((await post(`audits/${task.id}/start`)).status).toBe(200);
    const check = async (
      response: Response,
      field: string,
      message: string,
    ) => {
      expect(response.status).toBe(400);
      expect
        .soft(await response.json())
        .toMatchObject({ code: 'VALIDATION', field, message });
    };
    await check(
      await post('devices', {
        modelId: fixture.modelId,
        locationId: fixture.locationId,
        serialNo: 'SN-INVALID',
        assignTo: { targetType: 'person', targetId: 'missing' },
      }),
      'targetId',
      'person not found',
    );
    // Both inputs reference vendors. Only the lender is missing.
    await check(
      await post('devices', {
        modelId: fixture.modelId,
        locationId: fixture.locationId,
        serialNo: 'SN-LEASED',
        ownership: 'leased',
        returnDueDate: '2030-01-01',
        vendorId: fixture.vendorId,
        lenderVendorId: 'missing',
      }),
      'lenderVendorId',
      'Referenced record not found',
    );
    const cases: [string, string, (id: string) => Promise<Response>][] = [
      [
        'targetId',
        'device not found',
        (targetId) =>
          post(`devices/${source.id}/assign`, {
            targetType: 'device',
            targetId,
          }),
      ],
      [
        'deviceId',
        'Device not found',
        (deviceId) =>
          post('repairs', {
            deviceId,
            method: 'internal',
            expectedReturnAt: '2030-01-01',
            faultDescription: 'Broken',
            faultCategory: 'other',
          }),
      ],
      [
        'deviceIds',
        'Device not found',
        (id) =>
          post('disposals', {
            recipientName: 'Recycler',
            method: 'scrap',
            reason: 'damaged',
            description: 'Broken',
            deviceIds: [id],
            dataWipe: 'notRequired',
          }),
      ],
      [
        'holderId',
        'device not found',
        (holderId) =>
          post(`entitlements/${fixture.licenseId}/assign-seats`, {
            seats: [{ holderType: 'device', holderId }],
          }),
      ],
      [
        'holderId',
        'device not found',
        (holderId) =>
          post(`stock/${fixture.componentId}/issue`, {
            holderType: 'device',
            holderId,
            quantity: 1,
          }),
      ],
      [
        'deviceId',
        'Device not found',
        (deviceId) =>
          post(`audits/${task.id}/count`, {
            items: [{ deviceId, result: 'matched' }],
          }),
      ],
    ];
    for (const [field, message, write] of cases)
      await check(await write('missing'), field, message);
    if (app.db.database.connection().dialect === 'postgres') {
      const snapshot = await data<{ id: string }>(
        await post('audits', {
          name: 'Snapshot',
          scope: { locationIds: [fixture.locationId] },
          plannedStart: '2026-09-01',
          plannedEnd: '2026-09-30',
          executorIds: ['ann'],
        }),
      );
      cases.push([
        'scope',
        'Device not found',
        () => post(`audits/${snapshot.id}/start`),
      ]);
      for (const [field, message, write] of cases) {
        const { id } = await createDevice();
        const [removed, refused] = await queuedWrites(
          app.db.database,
          { table: 'devices', id },
          () =>
            app.request('/api/itam/devices/' + id, {
              method: 'DELETE',
              ...manager,
            }),
          () => write(id),
        );
        expect(removed!.status).toBe(200);
        await check(refused!, field, message);
      }
    }
  });

  it('projects old device changes and repair events for each viewer before paging', async () => {
    const device = await createDevice({ purchasePrice: 9876 });
    const url = '/api/itam/devices/' + device.id;
    expect(
      (
        await app.request(url, {
          ...manager,
          ...json({ purchasePrice: 8765 }),
          method: 'PATCH',
        })
      ).status,
    ).toBe(200);
    const repair = await data<{ id: string }>(
      await post('repairs', {
        deviceId: device.id,
        method: 'internal',
        expectedReturnAt: '2030-01-01',
        faultDescription: 'Private fault',
        faultCategory: 'other',
      }),
    );
    expect(
      (
        await post('repairs/' + repair.id + '/complete', {
          result: 'repaired',
          cost: 4567,
        })
      ).status,
    ).toBe(200);
    const reader = readerFor(app.container, manager.user);
    const limited = {
      ...reader,
      scope: {
        ...reader.scope,
        may: async (name: string) =>
          name === 'repairs'
            ? {
                ...unrestricted(name, 'read'),
                fieldAccess: {
                  input: '*' as const,
                  output: ['id', 'deviceId', 'result'],
                },
              }
            : unrestricted(name, 'read'),
      },
    };
    expect(
      JSON.stringify(await getRecord(limited, 'devices', device.id)),
    ).not.toMatch(/Private fault|4567/);
    const disposal = await data<{ id: string }>(
      await post('disposals', {
        recipientName: 'Recycler',
        method: 'scrap',
        reason: 'damaged',
        description: 'Broken',
        deviceIds: [device.id],
        dataWipe: 'notRequired',
      }),
    );
    const evidence = await materialOf(
      app.container,
      limited,
      'disposal',
      disposal.id,
      {},
    );
    expect(evidence.limitedAccess).toBe(true);
    expect(JSON.stringify(evidence)).not.toMatch(/Private fault|4567/);
    expect(
      JSON.stringify(
        await materialOf(app.container, reader, 'disposal', disposal.id, {}),
      ),
    ).toContain('Private fault');
    const history = url + '/history';
    expect((await app.request(history)).status).toBe(401);
    expect((await app.request(history, employee)).status).toBe(403);
    for (const role of [
      'noRelated',
      'outsideRelated',
      'limitedDetails',
      'noCost',
      'manager',
      'support',
    ] as const) {
      const response = await app.request(history, { user: 'ann', role });
      expect(response.status).toBe(200);
      const lines = await data<
        {
          event?: { type: string; summary: string; payload: unknown };
          changes: { field: string }[];
        }[]
      >(response);
      const created = lines.find(
        (line) => line.event?.type === 'repairCreated',
      )?.event;
      const completed = lines.find(
        (line) => line.event?.type === 'repairCompleted',
      )?.event;
      const denied = role === 'noRelated' || role === 'outsideRelated';
      expect(created?.summary.includes('Private fault')).toBe(
        !denied && role !== 'limitedDetails',
      );
      if (denied) {
        expect(created).toMatchObject({
          summary: '',
          payload: null,
          sourceId: null,
        });
        expect(completed).toMatchObject({
          summary: '',
          payload: null,
          sourceId: null,
        });
        expect(JSON.stringify(lines)).not.toContain(repair.id);
      } else if (role === 'noCost')
        expect(completed?.payload).not.toHaveProperty('cost');
      else expect(completed?.payload).toMatchObject({ cost: 4567 });
      const changes = lines.flatMap((line) => line.changes);
      expect(changes.some((change) => change.field === 'purchasePrice')).toBe(
        role !== 'noCost',
      );
      if (role === 'noCost')
        expect(JSON.stringify(lines)).not.toMatch(
          /:(?:")?(?:9876|8765|4567)\b/,
        );
    }
  });

  it('checks approval and disposal scopes independently on both histories and approval reads', async () => {
    const device = await createDevice();
    const disposal = await data<{ id: string; disposalNo: string }>(
      await post('disposals', {
        recipientName: 'Recycler',
        method: 'scrap',
        reason: 'damaged',
        description: 'Private disposal',
        deviceIds: [device.id],
        dataWipe: 'notRequired',
      }),
    );
    const path = 'disposals/' + disposal.id;
    expect((await post(path + '/submit', { approverId: 'ann' })).status).toBe(
      200,
    );
    for (const role of [
      'manager',
      'support',
      'noCost',
      'limitedDetails',
      'outsideParent',
      'outsideRelated',
      'noRelated',
    ] as const) {
      const read = (route: string) =>
        app.request('/api/itam/' + route, { user: 'ann', role });
      const full = role === 'manager' || role === 'support';
      for (const route of [
        'approvals',
        'approvals/pending',
        path + '/approvals',
      ]) {
        const response = await read(route);
        if (
          role === 'noRelated' ||
          role === 'outsideRelated' ||
          (role === 'outsideParent' && route.startsWith(path))
        ) {
          if (role === 'outsideRelated' && !route.startsWith(path))
            expect(await data(response)).toEqual([]);
          else expect(response.status).toBe(role === 'noRelated' ? 403 : 404);
          continue;
        }
        const rows = await data<Record<string, unknown>[]>(response);
        expect(rows).toHaveLength(1);
        expect('amount' in rows[0]).toBe(full);
        if (role === 'limitedDetails')
          expect(rows[0]).not.toHaveProperty('approverIds');
      }
      if (['manager', 'support', 'limitedDetails', 'noCost'].includes(role)) {
        const timeline = await (await read(path + '/history')).text();
        expect(timeline.includes('"amount"')).toBe(full);
      }
    }
    expect(
      (await post(path + '/decide', { decision: 'approved' }, approver)).status,
    ).toBe(200);
    expect(
      (
        await post(path + '/execute', {
          dataWipe: 'notRequired',
          proceeds: 3456,
        })
      ).status,
    ).toBe(200);
    for (const role of [
      'manager',
      'noCost',
      'noRelated',
      'outsideRelated',
      'limitedDetails',
    ] as const) {
      const read = async (route: string) =>
        (
          await app.request('/api/itam/' + route + '/history', {
            user: 'ann',
            role,
          })
        ).text();
      const deviceHistory = await read('devices/' + device.id);
      if (role === 'noRelated' || role === 'outsideRelated') {
        expect(deviceHistory).not.toContain(disposal.disposalNo);
        expect(deviceHistory).not.toContain(disposal.id);
      } else {
        expect(deviceHistory.includes('scrap')).toBe(role !== 'limitedDetails');
        expect((await read(path)).includes('"proceeds"')).toBe(
          role !== 'noCost',
        );
      }
    }
  });

  // An internal repair has no vendor (2026-10-23): made internal, the one
  // it had goes.
  it('drops the vendor of a repair made internal', async () => {
    const device = await createDevice();
    const repair = await data<{ id: string; vendorId: string | null }>(
      await post('repairs', {
        deviceId: device.id,
        method: 'sendOut',
        vendorId: fixture.vendorId,
        expectedReturnAt: '2030-01-01',
        faultDescription: 'Fan noise',
        faultCategory: 'other',
      }),
    );
    expect(repair.vendorId).toBe(fixture.vendorId);
    const changed = await app.request(`/api/itam/repairs/${repair.id}`, {
      ...json({ method: 'internal' }),
      method: 'PATCH',
      ...manager,
    });
    expect(changed.status).toBe(200);
    expect(
      await data<{ vendorId: string | null }>(
        await get(`repairs/${repair.id}`),
      ),
    ).toMatchObject({ method: 'internal', vendorId: null });
  });

  // 我的 on the repairs list (2026-10-23): the ones the reader is 负责人 of.
  it('lists the repairs a person is responsible for', async () => {
    const device = await createDevice();
    await post('repairs', {
      deviceId: device.id,
      method: 'internal',
      expectedReturnAt: '2030-01-01',
      faultDescription: 'Fan noise',
      faultCategory: 'other',
    });
    const mine = await data<{ ownerId: string }[]>(
      await get('repairs?filter[ownerId]=mia'),
    );
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((row) => row.ownerId === 'mia')).toBe(true);
    expect(
      await data<unknown[]>(await get('repairs?filter[ownerId]=nobody')),
    ).toEqual([]);
  });

  // A disposal is of devices (2026-10-23): none to start with, or to be
  // left with, is refused.
  it('keeps at least one device on a disposal', async () => {
    const device = await createDevice();
    const empty = await post('disposals', {
      recipientName: 'Recycler',
      method: 'scrap',
      reason: 'damaged',
      description: 'Broken',
      deviceIds: [],
      dataWipe: 'notRequired',
    });
    expect(empty.status).toBe(400);
    const disposal = await data<{ id: string }>(
      await post('disposals', {
        recipientName: 'Recycler',
        method: 'scrap',
        reason: 'damaged',
        description: 'Broken',
        deviceIds: [device.id],
        dataWipe: 'notRequired',
      }),
    );
    expect(
      (await post(`disposals/${disposal.id}/devices`, { deviceIds: [] }))
        .status,
    ).toBe(400);
  });

  it('deletes a repair created by mistake, restoring the device', async () => {
    const device = await createDevice();
    await assign(device.id, fixture.personId);
    const repair = await data(
      await post('repairs', {
        deviceId: device.id,
        method: 'internal',
        expectedReturnAt: '2030-01-01',
        faultDescription: 'Wrong device',
        faultCategory: 'other',
      }),
    );
    expect(await data(await get(`devices/${device.id}`))).toMatchObject({
      status: 'inRepair',
    });
    const removed = await app.request(
      `/api/itam/repairs/${String(repair.id)}`,
      {
        method: 'DELETE',
        ...manager,
      },
    );
    expect(removed.status).toBe(200);
    expect(await data(await get(`devices/${device.id}`))).toMatchObject({
      status: 'inUse',
      assigneeId: fixture.personId,
    });
  });

  it('puts an approved disposal on the to-do of the people it went through', async () => {
    const device = await createDevice();
    const disposal = await data<{ id: string; disposalNo: string }>(
      await post('disposals', {
        recipientName: 'Recycler',
        method: 'scrap',
        reason: 'damaged',
        description: 'No longer fit for use',
        deviceIds: [device.id],
        dataWipe: 'notRequired',
      }),
    );
    // 我负责的: the reader's part of the team's queue.
    const work = async (who: typeof manager, scope = 'mine') =>
      data<{ key: string; count: number; records: { title: string }[] }[]>(
        await app.request(`/api/itam/workbench/my-work?scope=${scope}`, who),
      );
    const pending = async (who: typeof manager) =>
      (await work(who)).find((item) => item.key === 'pendingDisposalExecution');
    // Only once it is approved: a draft is not waiting to be carried out.
    expect((await pending(manager))?.count).toBe(0);
    await post(`disposals/${disposal.id}/submit`, {
      approverId: approver.user,
    });
    await post(
      `disposals/${disposal.id}/decide`,
      { decision: 'approved' },
      approver,
    );
    // The requesting side's, and theirs alone. The approver may carry it
    // out too (`NOT_INVOLVED`), but that is a permission, not their work —
    // the card stays narrower than the rule, never wider.
    expect((await pending(manager))?.records.map((row) => row.title)).toEqual([
      disposal.disposalNo,
    ]);
    expect((await pending(approver))?.count).toBe(0);
    // The team's queue, everybody's default, lists it for the approver too.
    expect(
      (await work(approver, 'all')).find(
        (item) => item.key === 'pendingDisposalExecution',
      )?.count,
    ).toBe(1);
  });

  it('limits disposal evidence to visible devices and readable values', async () => {
    const device = await createDevice();
    const disposal = await data<{ id: string }>(
      await post('disposals', {
        recipientName: 'Recycler',
        method: 'scrap',
        reason: 'damaged',
        description: 'Broken',
        deviceIds: [device.id],
        dataWipe: 'notRequired',
      }),
    );
    const reader = readerFor(app.container, manager.user);
    const evidence = async (mode: 'all' | 'hidden' | 'outside' | 'denied') => {
      const scoped = {
        ...reader,
        scope: {
          ...reader.scope,
          may: async (name: string) => {
            const grant = unrestricted(name, 'read');
            if (name !== 'devices' || mode === 'all') return grant;
            if (mode === 'denied') return undefined;
            if (mode === 'hidden')
              return {
                ...grant,
                fieldAccess: {
                  input: '*' as const,
                  output: ['id', 'deviceNo'],
                },
              };
            return {
              ...grant,
              scope: {
                kind: 'filter',
                version: 1,
                collection: 'main.devices',
                root: {
                  kind: 'condition',
                  path: ['id'],
                  operator: '$eq',
                  value: 'other',
                },
              } as const,
            };
          },
        },
      };
      return (
        await materialOf(app.container, scoped, 'disposal', disposal.id, {})
      ).devices as Record<string, unknown>[];
    };
    expect((await evidence('all'))[0]).toHaveProperty('currentBookValue');
    expect(await evidence('denied')).toEqual([]);
    expect(await evidence('outside')).toEqual([]);
    expect((await evidence('hidden'))[0]).not.toHaveProperty(
      'currentBookValue',
    );
  });

  // Root deletes a disposal in any state (2026-10-30). One approved and
  // not carried out held its devices for it: they go back to stock, since
  // nothing else takes them out of 待处置.
  it('lets root delete an approved disposal, returning its devices to stock', async () => {
    const root = { user: 'rob', role: 'root' as const };
    const device = await createDevice();
    const disposal = await data<{ id: string }>(
      await post('disposals', {
        recipientName: 'Recycler',
        method: 'scrap',
        reason: 'damaged',
        description: 'No longer fit for use',
        deviceIds: [device.id],
        dataWipe: 'notRequired',
      }),
    );
    await post(`disposals/${disposal.id}/submit`, {
      approverId: approver.user,
    });
    await post(
      `disposals/${disposal.id}/decide`,
      { decision: 'approved' },
      approver,
    );
    expect(
      (await data<{ status: string }>(await get(`devices/${device.id}`)))
        .status,
    ).toBe('pendingDisposal');
    const remove = (who: typeof manager | typeof root) =>
      app.request(`/api/itam/disposals/${disposal.id}`, {
        method: 'DELETE',
        ...who,
      });
    const refused = await remove(manager);
    expect(refused.status).toBe(422);
    expect(await refused.json()).toMatchObject({
      code: 'BUSINESS_RULE',
      rule: 'INVALID_STATUS',
    });
    const impact = await data<{
      level: string;
      parts: { collection: string }[];
    }>(
      await app.request(
        `/api/itam/disposals/${disposal.id}/delete-impact`,
        root,
      ),
    );
    expect(impact.level).toBe('warn');
    expect(impact.parts.map((part) => part.collection)).toEqual([
      'disposalDevices',
      'approvals',
    ]);
    expect((await remove(root)).status).toBe(200);
    expect(
      (await data<{ status: string }>(await get(`devices/${device.id}`)))
        .status,
    ).toBe('inStock');
    expect((await get(`disposals/${disposal.id}`)).status).toBe(404);
  });

  /**
   * A disposal waiting for a decision is not editable at all, but it is
   * still somebody's to follow through — so its 负责人 may be handed over by
   * anybody who may update it, the same as an order's.
   */
  it('lets anybody hand over a disposal waiting for a decision', async () => {
    const device = await createDevice();
    const disposal = await data<{ id: string }>(
      await post('disposals', {
        recipientName: 'Recycler',
        method: 'scrap',
        reason: 'damaged',
        description: 'No longer fit for use',
        deviceIds: [device.id],
        dataWipe: 'notRequired',
      }),
    );
    await post(`disposals/${disposal.id}/submit`, {
      approverId: approver.user,
    });
    const patch = (body: Record<string, unknown>) =>
      app.request(`/api/itam/disposals/${disposal.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        ...approver,
      });
    const handed = await patch({ ownerId: approver.user });
    expect(handed.status).toBe(200);
    expect((await data<{ ownerId: string }>(handed)).ownerId).toBe(
      approver.user,
    );
    // Anything else is still an edit, which waiting for a decision refuses.
    expect((await patch({ description: 'rewritten' })).status).toBe(422);
  });

  /**
   * A repair is its 负责人's to finish, or a supervisor's: whoever may clear
   * a repair away — `delete`, the asset manager's and root's — may also close
   * one somebody else follows, so a repair whose 负责人 is away is not stuck.
   * IT support holds `complete` and not `delete`, so it finishes only its
   * own; deleting is the grant's alone.
   */
  it('lets its 负责人 finish a repair, and a supervisor any of them', async () => {
    const support = { user: 'sam', role: 'support' as const };
    const repairOf = async () =>
      data<{ id: string; ownerId: string }>(
        await post('repairs', {
          deviceId: (await createDevice()).id,
          method: 'internal',
          expectedReturnAt: '2030-01-01',
          faultDescription: 'Fan rattles',
          faultCategory: 'other',
        }),
      );
    const finish = (id: string, who: typeof manager | typeof support) =>
      post(`repairs/${id}/complete`, { result: 'repaired' }, who);
    const remove = (id: string, who: typeof manager | typeof support) =>
      app.request(`/api/itam/repairs/${id}`, { method: 'DELETE', ...who });

    const repair = await repairOf();
    // Nobody is asked on creation: it is whoever files it, until handed over.
    expect(repair.ownerId).toBe(manager.user);

    // IT support holds the grant to finish, but this one is not theirs …
    const byColleague = await finish(repair.id, support);
    expect(byColleague.status).toBe(422);
    expect(await byColleague.json()).toMatchObject({ rule: 'NOT_OWNER' });
    // … and deleting is not theirs at all.
    expect((await remove(repair.id, support)).status).toBe(403);

    // Handed over, it is: the right moves with the name.
    await app.request(`/api/itam/repairs/${repair.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ownerId: support.user }),
      ...manager,
    });
    expect((await finish(repair.id, support)).status).toBe(200);

    // A supervisor closes one somebody else follows, and clears one away.
    expect((await finish((await repairOf()).id, approver)).status).toBe(200);
    expect((await remove((await repairOf()).id, approver)).status).toBe(200);

    // Finished, it keeps the 负责人 who saw it through: that is history now,
    // as it is for a closed order or stocktake.
    const reassigned = await app.request(`/api/itam/repairs/${repair.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ownerId: manager.user }),
      ...manager,
    });
    expect(reassigned.status).toBe(422);
    // Its other corrections stay open.
    const corrected = await app.request(`/api/itam/repairs/${repair.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ notes: 'Fan replaced' }),
      ...manager,
    });
    expect(corrected.status).toBe(200);
  });

  it('refuses a disposal that does not say where the devices go, or why', async () => {
    const device = await createDevice();
    const refused = await post('disposals', {
      method: 'scrap',
      reason: 'damaged',
      description: 'No longer fit for use',
      deviceIds: [device.id],
    });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({
      code: 'VALIDATION',
      field: 'recipientVendorId',
    });
    // Nor one that does not say why, in words (2026-10-20).
    const unexplained = await post('disposals', {
      recipientName: 'Recycler',
      method: 'scrap',
      reason: 'damaged',
      description: '  ',
      deviceIds: [device.id],
    });
    expect(unexplained.status).toBe(400);
    // A lost device goes to nobody: written off, it names no recipient
    // (2026-10-20).
    const writtenOff = await post('disposals', {
      method: 'lossWriteOff',
      reason: 'lost',
      description: 'Lost on a business trip',
      deviceIds: [device.id],
    });
    expect(writtenOff.status).toBe(201);
  });

  // The wipe answer is a code from its list whoever writes it — the routes
  // and the services the demo and the agents call alike.
  it('stores only known wipe codes on a disposal, created or edited', async () => {
    const disposals = app.container.resolve(disposalServiceToken);
    const context = { actorId: 'mia' };
    const draft = (extra: Record<string, unknown>) =>
      disposals.create(
        {
          method: 'scrap',
          reason: 'damaged',
          description: 'Battery swollen',
          recipientName: 'Recycler',
          ...extra,
        } as never,
        context,
        unrestricted('disposals', 'create'),
      );
    await expect(
      draft({ deviceIds: [(await createDevice()).id], dataWipe: 'done' }),
    ).rejects.toMatchObject({ field: 'dataWipe' });
    await expect(
      draft({
        deviceIds: [(await createDevice()).id],
        dataWipe: 'wiped',
        wipeMethod: 'software',
      }),
    ).rejects.toMatchObject({ field: 'wipeMethod' });
    const created = await draft({
      deviceIds: [(await createDevice()).id],
      dataWipe: 'wiped',
      wipeMethod: 'erase',
    });
    expect(created).toMatchObject({ dataWipe: 'wiped', wipeMethod: 'erase' });

    const id = String(created.id);
    const edit = (input: Record<string, unknown>) =>
      disposals.update(id, input, context, unrestricted('disposals', 'update'));
    await expect(edit({ dataWipe: 'done' })).rejects.toMatchObject({
      field: 'dataWipe',
    });
    await expect(edit({ wipeMethod: 'software' })).rejects.toMatchObject({
      field: 'wipeMethod',
    });
    await edit({ dataWipe: 'wiped', wipeMethod: 'physicalDestruction' });
    expect(
      await disposals.get(id, unrestricted('disposals', 'view')),
    ).toMatchObject({ dataWipe: 'wiped', wipeMethod: 'physicalDestruction' });
    await edit({ dataWipe: 'notRequired', wipeMethod: null });
    expect(
      await disposals.get(id, unrestricted('disposals', 'view')),
    ).toMatchObject({ dataWipe: 'notRequired', wipeMethod: null });
  });

  it('lists the disposals a device is on, newest first, for its page', async () => {
    const device = await createDevice();
    const first = await data(
      await post('disposals', {
        recipientName: 'Recycler',
        method: 'scrap',
        reason: 'damaged',
        description: 'No longer fit for use',
        deviceIds: [device.id],
      }),
    );
    // Withdrawn / rejected drafts free the device for another disposal.
    await app.request(`/api/itam/disposals/${String(first.id)}`, {
      method: 'DELETE',
      ...manager,
    });
    const second = await data(
      await post('disposals', {
        recipientName: 'Recycler',
        method: 'sale',
        reason: 'endOfLife',
        description: 'No longer fit for use',
        deviceIds: [device.id],
      }),
    );
    const listed = await data(await get(`disposals/for-device/${device.id}`));
    expect(listed.map((row: Record<string, unknown>) => row.id)).toEqual([
      second.id,
    ]);
    // Like every disposal route, it needs a sign-in and the read grant.
    const path = `/api/itam/disposals/for-device/${device.id}`;
    const asEmployee = await app.request(path, {
      headers: { 'x-test-user': 'ann', 'x-test-role': 'employee' },
    });
    expect(asEmployee.status).toBe(403);
    expect(await asEmployee.json()).toMatchObject({ code: 'FORBIDDEN' });
    expect((await app.request(path)).status).toBe(401);
  });

  it('numbers repairs RP-000001 onwards and lists them by number', async () => {
    const device = await createDevice();
    // Every repair says what kind of fault it is (2026-10-20).
    const unsorted = await post('repairs', {
      deviceId: device.id,
      method: 'internal',
      expectedReturnAt: '2030-01-01',
      faultDescription: 'No kind given',
    });
    expect(unsorted.status).toBe(400);
    const created = await data(
      await post('repairs', {
        deviceId: device.id,
        method: 'internal',
        expectedReturnAt: '2030-01-01',
        faultDescription: 'Numbered',
        faultCategory: 'other',
      }),
    );
    expect(String(created.repairNo)).toMatch(/^RP-\d{6}$/);
    const listed = await data(
      await get(`repairs?q=${encodeURIComponent(String(created.repairNo))}`),
    );
    expect(listed.map((row: Record<string, unknown>) => row.id)).toEqual([
      created.id,
    ]);
    // The number is assigned, never edited.
    expect(
      (
        await app.request(`/api/itam/repairs/${String(created.id)}`, {
          ...json({ repairNo: 'RP-999999' }),
          method: 'PATCH',
          ...manager,
        })
      ).status,
    ).toBe(400);
  });

  it('deletes a finished repair without touching the device', async () => {
    const device = await createDevice();
    await assign(device.id, fixture.personId);
    const repair = await data(
      await post('repairs', {
        deviceId: device.id,
        method: 'internal',
        expectedReturnAt: '2030-01-01',
        faultDescription: 'Cracked screen',
        faultCategory: 'screen',
      }),
    );
    await post(`repairs/${String(repair.id)}/complete`, {
      result: 'unrepairable',
      disposition: 'dispose',
    });
    const query = app.db.database.query();
    const links = () =>
      query
        .selectFrom('attachmentLinks')
        .select('id')
        .where('ownerType', '=', 'repairs')
        .where('ownerId', '=', String(repair.id))
        .execute();
    await query
      .insertInto('attachmentLinks')
      .values({
        id: 'repair-quote',
        fileId: 'file-quote',
        ownerType: 'repairs',
        ownerId: String(repair.id),
        uploadedById: 'mia',
        createdAt: new Date(),
      })
      .execute();
    expect(await links()).toHaveLength(1);
    const removed = await app.request(
      `/api/itam/repairs/${String(repair.id)}`,
      { method: 'DELETE', ...manager },
    );
    expect(removed.status).toBe(200);
    expect((await get(`repairs/${String(repair.id)}`)).status).toBe(404);
    // Its attachments go with it.
    expect(await links()).toHaveLength(0);
    // The completion already moved the device; deleting the record does not
    // move it back.
    expect(await data(await get(`devices/${device.id}`))).toMatchObject({
      status: 'pendingDisposal',
    });
  });

  it('lets a finished repair correct its result, return date and notes, not one in progress', async () => {
    const device = await createDevice();
    await assign(device.id, fixture.personId);
    const repair = await data(
      await post('repairs', {
        deviceId: device.id,
        method: 'internal',
        expectedReturnAt: '2030-01-01',
        faultDescription: 'Loose hinge',
        faultCategory: 'physical',
      }),
    );
    const patch = (body: Record<string, unknown>) =>
      app.request(`/api/itam/repairs/${String(repair.id)}`, {
        ...json(body),
        method: 'PATCH',
        ...manager,
      });
    // Still in progress: the outcome only changes by completing.
    expect((await patch({ result: 'repaired' })).status).toBe(422);
    expect((await patch({ actualReturnAt: '2030-01-05' })).status).toBe(422);
    await post(`repairs/${String(repair.id)}/complete`, { result: 'repaired' });
    // The repair's own timeline tells the completion as one line, with the
    // fields it set folded under it.
    const timeline = await data<
      {
        event?: { type: string; payload: Record<string, unknown> };
        changes: { field?: string }[];
      }[]
    >(await get(`repairs/${String(repair.id)}/history`));
    const completed = timeline.find(
      (item) => item.event?.type === 'repairCompleted',
    );
    expect(completed?.event?.payload).toEqual({
      result: 'repaired',
      disposition: 'return',
    });
    expect(completed?.changes.map((change) => change.field)).toEqual(
      expect.arrayContaining(['result', 'actualReturnAt']),
    );
    // Finished: corrections are fine, but never back to in progress.
    const corrected = await patch({
      result: 'unrepairable',
      actualReturnAt: '2030-01-05',
      notes: 'Hinge replaced with a used part',
    });
    expect(corrected.status).toBe(200);
    expect(await data(corrected)).toMatchObject({
      result: 'unrepairable',
      actualReturnAt: '2030-01-05',
      notes: 'Hinge replaced with a used part',
    });
    expect((await patch({ result: 'inProgress' })).status).toBe(400);
    // Correcting the record does not move the device again.
    expect(await data(await get(`devices/${device.id}`))).toMatchObject({
      status: 'inUse',
    }); // Each move went through the repair's lifecycle (2026-10-19): filed,
    // completed, corrected, each at the next version.
    const log = await app.db.database
      .query()
      .selectFrom('lifecycleTransitions')
      .select(['transition', 'to'])
      .where('lifecycle', '=', 'repairs')
      .where('recordId', '=', String(repair.id))
      .orderBy('id', 'asc')
      .execute<{ transition: string; to: string }>();
    expect(log.map((entry) => [entry.transition, entry.to])).toEqual([
      ['$create', 'inProgress'],
      ['complete', 'repaired'],
      ['correct', 'unrepairable'],
    ]);
  });

  it('keeps an unrepairable device in use unless sent to disposal', async () => {
    const usable = await createDevice();
    await assign(usable.id, fixture.personId);
    const first = await data(
      await post('repairs', {
        deviceId: usable.id,
        method: 'internal',
        expectedReturnAt: '2030-01-01',
        faultDescription: 'Dead pixel',
        faultCategory: 'screen',
      }),
    );
    // Could not be fixed, but the device goes back to its holder by default.
    expect(
      (
        await post(`repairs/${String(first.id)}/complete`, {
          result: 'unrepairable',
        })
      ).status,
    ).toBe(200);
    expect(await data(await get(`devices/${usable.id}`))).toMatchObject({
      status: 'inUse',
      assigneeId: fixture.personId,
    });
    // The same result with an explicit disposition sends it to disposal.
    const second = await data(
      await post('repairs', {
        deviceId: usable.id,
        method: 'internal',
        expectedReturnAt: '2030-01-01',
        faultDescription: 'Board failure',
        faultCategory: 'power',
      }),
    );
    expect(
      (
        await post(`repairs/${String(second.id)}/complete`, {
          result: 'unrepairable',
          disposition: 'dispose',
        })
      ).status,
    ).toBe(200);
    expect(await data(await get(`devices/${usable.id}`))).toMatchObject({
      status: 'pendingDisposal',
      assigneeId: null,
    });
  });

  /**
   * A stocktake answers to its 负责人, which starts at whoever creates it and
   * moves when it is handed over — and 进行中的盘点 follows that, beside the
   * executors who count. It read the creator until 2026-10-05, which a
   * handed-over task left on the old organiser's list for ever.
   */
  it("gives a stocktake an owner, and puts it on that owner's to-do", async () => {
    await createDevice();
    const created = await post('audits', {
      name: 'Owned count',
      scope: { locationIds: [fixture.locationId] },
      plannedStart: '2026-09-01',
      plannedEnd: '2026-09-30',
      executorIds: ['sam'],
    });
    const task = await data<{ id: string; ownerId: string }>(created);
    // Not named, so whoever created it.
    expect(task.ownerId).toBe(manager.user);
    await post(`audits/${task.id}/start`);

    const active = async (who: typeof manager) =>
      (
        await data<{ key: string; records: { id: string }[] }[]>(
          await app.request('/api/itam/workbench/my-work?scope=mine', who),
        )
      ).find((item) => item.key === 'activeAudits')?.records ?? [];
    expect((await active(manager)).map((row) => row.id)).toEqual([task.id]);
    expect(await active(approver)).toEqual([]);
    // The sidebar's count: the same number, without the stocktake itself.
    const counted = (
      await data<{ key: string; count: number; records: unknown[] }[]>(
        await app.request(
          '/api/itam/workbench/my-work?scope=mine&countsOnly=true',
          manager,
        ),
      )
    ).find((item) => item.key === 'activeAudits');
    expect(counted).toMatchObject({ count: 1, records: [] });

    // Handed over: it leaves the creator's list and joins the new owner's.
    await app.request(`/api/itam/audits/${task.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ownerId: approver.user }),
      ...manager,
    });
    expect(await active(manager)).toEqual([]);
    expect((await active(approver)).map((row) => row.id)).toEqual([task.id]);
  });

  it('runs an audit: snapshot, count, differences, resolution, last-audited stamps', async () => {
    const a1 = await createDevice();
    const a2 = await createDevice();
    const a3 = await createDevice({ locationId: fixture.otherLocationId });
    await assign(a2.id, fixture.personId);

    const created = await post('audits', {
      name: 'Q3 count',
      scope: { locationIds: [fixture.locationId] },
      plannedStart: '2026-09-01',
      plannedEnd: '2026-09-30',
      executorIds: ['ann'],
    });
    expect(created.status).toBe(201);
    const task = await data<{ id: string; expectedCount: number }>(created);
    const restrictedItems = async () => {
      for (const role of ['parentsOnly', 'outsideAssets', 'scoped'] as const) {
        const response = await app.request(
          '/api/itam/audits/' + task.id + '/items',
          { role, user: task.id },
        );
        expect(response.status).toBe(200);
        expect(await data(response)).toEqual([]);
      }
    };
    await restrictedItems();
    // The scope includes the child location.
    expect(task.expectedCount).toBe(3);

    const started = await post(`audits/${task.id}/start`);
    expect(started.status).toBe(200);
    expect((await data(started)).status).toBe('inProgress');
    expect(app.notifications.at(-1)?.to.id).toBe('ann');
    const items = await data<
      { id: string; deviceId: string; result: string }[]
    >(await get(`audits/${task.id}/items`));
    await restrictedItems();
    expect(items).toHaveLength(3);
    const item = (deviceId: string) =>
      items.find((entry) => entry.deviceId === deviceId)?.id;

    const destination = {
      actualAssigneeId: fixture.otherLocationId,
      actualAssigneeType: 'location',
    };
    expect(
      (
        await post(`audits/${task.id}/count`, {
          items: [{ itemId: item(a2.id), result: 'mismatch', ...destination }],
        })
      ).status,
    ).toBe(200);
    const locationRow = { id: item(a2.id), ...destination };
    expect(await data(await get(`audits/${task.id}/items`))).toContainEqual(
      expect.objectContaining(locationRow),
    );
    const reader = readerFor(app.container, manager.user);
    expect(
      (await getRecord(reader, 'auditTasks', task.id)).related,
    ).toMatchObject({
      items: expect.arrayContaining([expect.objectContaining(locationRow)]),
    });
    const counted = await post(`audits/${task.id}/count`, {
      items: [
        { itemId: item(a1.id), result: 'matched' },
        {
          itemId: item(a2.id),
          result: 'mismatch',
          actualAssigneeId: fixture.otherPersonId,
          actualAssigneeType: 'person',
        },
      ],
    });
    expect(counted.status).toBe(200);
    expect((await data(counted)).countedCount).toBe(2);
    const unregistered = await post(`audits/${task.id}/add-unregistered`, {
      label: 'Unknown Dell',
    });
    expect(unregistered.status).toBe(200);

    // Finishing marks the uncounted device as not found.
    const finished = await post(`audits/${task.id}/finish`);
    expect(finished.status).toBe(200);
    const pending = await data(finished);
    expect(pending.status).toBe('pendingDifferences');
    expect(pending.differenceCount).toBe(3);

    const after = await data<
      { id: string; deviceId: string; result: string; label: string }[]
    >(await get(`audits/${task.id}/items?result=notFound`));
    expect(after.map((entry) => entry.deviceId)).toEqual([a3.id]);
    const unregisteredItem = (
      await data<{ id: string; result: string }[]>(
        await get(`audits/${task.id}/items?result=unregistered`),
      )
    )[0];

    const resolved = await post(`audits/${task.id}/resolve`, {
      items: [
        { itemId: item(a2.id), resolution: 'updateToActual' },
        { itemId: item(a3.id), resolution: 'markLost' },
        {
          itemId: unregisteredItem.id,
          resolution: 'register',
          modelId: fixture.modelId,
          locationId: fixture.locationId,
          serialNo: 'DELL-1',
        },
      ],
    });
    expect(resolved.status).toBe(200);
    const completed = await data(resolved);
    expect(completed.status).toBe('completed');
    expect(completed.differenceCount).toBe(0);

    expect(
      (await data<{ assigneeId: string }>(await get(`devices/${a2.id}`)))
        .assigneeId,
    ).toBe(fixture.otherPersonId);
    expect(
      (await data<{ status: string }>(await get(`devices/${a3.id}`))).status,
    ).toBe('lost');
    const stamped = await data<{ lastAuditedAt: string | null }>(
      await get(`devices/${a1.id}`),
    );
    expect(stamped.lastAuditedAt).not.toBeNull();
    const registered = (await (
      await get('devices?filter[status]=inStock')
    ).json()) as { data: { name: string }[] };
    expect(registered.data.some((row) => row.name === 'Unknown Dell')).toBe(
      true,
    );
    // Each move went through the task's lifecycle (2026-10-19): created,
    // started, counted with differences, settled.
    const log = await app.db.database
      .query()
      .selectFrom('lifecycleTransitions')
      .select(['transition', 'to'])
      .where('lifecycle', '=', 'auditTasks')
      .where('recordId', '=', task.id)
      .orderBy('id', 'asc')
      .execute<{ transition: string; to: string }>();
    expect(log.map((entry) => [entry.transition, entry.to])).toEqual([
      ['$create', 'notStarted'],
      ['start', 'inProgress'],
      ['finish', 'pendingDifferences'],
      ['settle', 'completed'],
    ]);
  });

  it('shows a task not started the devices its scope matches now, then snapshots them', async () => {
    const here = await createDevice();
    const there = await createDevice({ locationId: fixture.otherLocationId });
    const task = await data<{ id: string }>(
      await post('audits', {
        name: 'Live scope',
        scope: { deviceIds: [here.id] },
        plannedStart: '2026-10-01',
        plannedEnd: '2026-10-05',
        executorIds: ['ann'],
      }),
    );
    type Item = { id: string; deviceId: string; preview?: boolean };
    const items = async () =>
      data<Item[]>(await get(`audits/${task.id}/items`));
    expect((await items()).map((item) => item.deviceId)).toEqual([here.id]);
    expect((await items())[0]?.preview).toBe(true);

    // The scope is edited in place until the task starts.
    const patch = (body: Record<string, unknown>) =>
      app.request(`/api/itam/audits/${task.id}`, {
        ...json(body),
        method: 'PATCH',
        ...manager,
      });
    expect(
      (await patch({ scope: { deviceIds: [here.id, there.id] } })).status,
    ).toBe(200);
    expect((await items()).map((item) => item.deviceId).sort()).toEqual(
      [here.id, there.id].sort(),
    );
    expect((await patch({ executorIds: ['ann', 'mia'] })).status).toBe(200);

    await post(`audits/${task.id}/start`);
    const snapshot = await items();
    expect(snapshot).toHaveLength(2);
    expect(snapshot.every((item) => !item.preview)).toBe(true);
    // Started: the items are fixed, and so is the scope they came from.
    expect((await patch({ scope: { deviceIds: [here.id] } })).status).toBe(422);
  });

  it('refuses an edit that leaves the planned end before the start', async () => {
    const task = await data<{ id: string }>(
      await post('audits', {
        name: 'Planned range',
        scope: { deviceIds: [(await createDevice()).id] },
        plannedStart: '2026-12-20',
        plannedEnd: '2026-12-22',
        executorIds: ['ann'],
      }),
    );
    const patch = (body: Record<string, unknown>) =>
      app.request(`/api/itam/audits/${task.id}`, {
        ...json(body),
        method: 'PATCH',
        ...manager,
      });
    const stored = async () =>
      data<{ plannedStart: string; plannedEnd: string }>(
        await get(`audits/${task.id}`),
      );

    // Only the end changes: it is checked against the start already stored.
    const endOnly = await patch({ plannedEnd: '2026-12-10' });
    expect(endOnly.status).toBe(400);
    expect(await endOnly.json()).toMatchObject({
      code: 'VALIDATION',
      field: 'plannedEnd',
    });
    // Only the start changes, past the stored end.
    expect((await patch({ plannedStart: '2026-12-23' })).status).toBe(400);
    expect(
      (await patch({ plannedStart: '2026-12-12', plannedEnd: '2026-12-11' }))
        .status,
    ).toBe(400);
    expect(await stored()).toMatchObject({
      plannedStart: '2026-12-20',
      plannedEnd: '2026-12-22',
    });

    // A valid revision, including a single-day range, is kept.
    expect((await patch({ plannedEnd: '2026-12-20' })).status).toBe(200);
    expect(
      (await patch({ plannedStart: '2026-12-13', plannedEnd: '2026-12-15' }))
        .status,
    ).toBe(200);
    expect(await stored()).toMatchObject({
      plannedStart: '2026-12-13',
      plannedEnd: '2026-12-15',
    });
  });

  const remove = (path: string) =>
    app.request('/api/itam/' + path, { method: 'DELETE', ...manager });
  const draftDisposal = async (deviceId: string) =>
    data<{ id: string }>(
      await post('disposals', {
        method: 'scrap',
        reason: 'endOfLife',
        description: 'Retired',
        deviceIds: [deviceId],
        recipientName: 'GreenLoop',
        dataWipe: 'wiped',
        wipeMethod: 'erase',
      }),
    );

  it('keeps a submitted disposal and its approval together during concurrent deletion', async () => {
    const { id } = await draftDisposal((await createDevice()).id);
    const path = 'disposals/' + id;
    const responses = await overlappingWrites(
      app,
      'approvals',
      () => post(path + '/submit', { approverId: 'ann' }),
      () => remove(path),
    );
    // SQLite may let deletion acquire its single connection first.
    if (responses[1]!.ok) {
      expect(responses.map((r) => r.status)).toEqual([404, 200]);
      expect((await get(path)).status).toBe(404);
      expect(
        await app.db.database
          .query()
          .selectFrom('approvals')
          .select('id')
          .where('subjectId', '=', id)
          .execute(),
      ).toEqual([]);
      return;
    }
    expect(responses.map((r) => r.status)).toEqual([200, 422]);
    expect(await data(await get(path))).toMatchObject({
      status: 'pendingApproval',
    });
    expect(
      await app.db.database
        .query()
        .selectFrom('approvals')
        .select('status')
        .where('subjectId', '=', id)
        .execute(),
    ).toEqual([{ status: 'pending' }]);
  });

  it('keeps the audit and its snapshot together during concurrent start and deletion', async () => {
    const device = await createDevice();
    const { id } = await data<{ id: string }>(
      await post('audits', {
        name: 'Count',
        scope: { locationIds: [fixture.locationId] },
        plannedStart: '2026-10-01',
        plannedEnd: '2026-10-05',
        executorIds: ['ann'],
      }),
    );
    const path = 'audits/' + id;
    const responses = await overlappingWrites(
      app,
      'audit_items',
      () => post(path + '/start'),
      () => remove(path),
    );
    // SQLite may let deletion acquire its single connection first.
    if (responses[1]!.ok) {
      expect(responses.map((r) => r.status)).toEqual([404, 200]);
      expect((await get(path)).status).toBe(404);
      expect(
        await app.db.database
          .query()
          .selectFrom('auditItems')
          .select('id')
          .where('auditTaskId', '=', id)
          .execute(),
      ).toEqual([]);
      return;
    }
    expect(responses.map((r) => r.status)).toEqual([200, 422]);
    expect(await data(await get(path))).toMatchObject({ status: 'inProgress' });
    expect(
      await app.db.database
        .query()
        .selectFrom('auditItems')
        .select('deviceId')
        .where('auditTaskId', '=', id)
        .execute(),
    ).toEqual([{ deviceId: device.id }]);
  });

  it('skips a seat released by a concurrent reclaim during disposal approval', async () => {
    const device = await createDevice();
    const license = 'entitlements/' + fixture.licenseId;
    expect(
      (
        await post(license + '/assign-seats', {
          seats: [{ holderType: 'device', holderId: device.id }],
        })
      ).status,
    ).toBe(200);
    const { seats } = await data<{ seats: { id: string }[] }>(
      await get(license + '/seats'),
    );
    const { id } = await draftDisposal(device.id);
    const path = 'disposals/' + id;
    expect((await post(path + '/submit', { approverId: 'ann' })).status).toBe(
      200,
    );
    const responses = await overlappingWrites(
      app,
      'entitlement_seats',
      () => post(license + '/reclaim-seats', { seatIds: [seats[0]!.id] }),
      () => post(path + '/decide', { decision: 'approved' }, approver),
    );
    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    expect(await data(await get(license + '/seats'))).toMatchObject({
      seats: [],
    });
  });

  it('reclaims only the remaining components after a concurrent return', async () => {
    const device = await createDevice();
    const stock = 'stock/' + fixture.componentId;
    const holder = { holderType: 'device', holderId: device.id };
    expect(
      (await post(stock + '/issue', { ...holder, quantity: 2 })).status,
    ).toBe(200);
    const { id } = await draftDisposal(device.id);
    const path = 'disposals/' + id;
    expect((await post(path + '/submit', { approverId: 'ann' })).status).toBe(
      200,
    );
    const responses = await overlappingWrites(
      app,
      'stock_movements',
      () => post(stock + '/take-back', { ...holder, quantity: 1 }),
      () => post(path + '/decide', { decision: 'approved' }, approver),
    );
    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    expect(await data(await get(stock))).toMatchObject({ usedQuantity: 0 });
  });

  it('deletes an audit not started yet rather than cancelling it', async () => {
    await createDevice();
    const created = await post('audits', {
      name: 'Planned count',
      scope: { locationIds: [fixture.locationId] },
      plannedStart: '2026-10-01',
      plannedEnd: '2026-10-05',
      executorIds: ['ann'],
    });
    const task = await data<{ id: string }>(created);
    // Nothing has happened to call off: a task not started is deleted.
    expect(
      (await post(`audits/${task.id}/cancel`, { reason: 'Not needed' })).status,
    ).toBe(422);
    const removed = await app.request(`/api/itam/audits/${task.id}`, {
      method: 'DELETE',
      ...manager,
    });
    expect(removed.status).toBe(200);

    const again = await data<{ id: string }>(
      await post('audits', {
        name: 'Started count',
        scope: { locationIds: [fixture.locationId] },
        plannedStart: '2026-10-01',
        plannedEnd: '2026-10-05',
        executorIds: ['ann'],
      }),
    );
    await post(`audits/${again.id}/start`);
    const cancelled = await post(`audits/${again.id}/cancel`, {
      reason: 'Moved to next quarter',
    });
    expect(cancelled.status).toBe(200);
    expect((await data(cancelled)).status).toBe('cancelled');
  });

  it('shows the disposal approver range to readers and lets only the settings change it', async () => {
    const view = await data<{ anyone: boolean; revision: number }>(
      await get('disposals/lifecycle/approvers'),
    );
    expect(view).toMatchObject({ anyone: true, revision: 0 });
    const put = (
      body: Record<string, unknown>,
      who: { user: string; role: 'employee' | 'support' | 'manager' },
    ) =>
      app.request('/api/itam/disposals/lifecycle/approvers', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        ...who,
      });
    const range = {
      anyone: true,
      roles: [],
      users: [],
      revision: 0,
      requestId: 'r1',
    };
    expect(
      (
        await app.request('/api/itam/disposals/lifecycle/approvers', {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(range),
        })
      ).status,
    ).toBe(401);
    expect((await put(range, { user: 'eve', role: 'employee' })).status).toBe(
      403,
    );
    // Fields the range does not have are refused, not ignored.
    expect((await put({ ...range, revision: -1 }, manager)).status).toBe(400);
    const saved = await put(range, manager);
    expect(saved.status).toBe(200);
    expect((await data<{ revision: number }>(saved)).revision).toBe(1);
  });

  it.each(['rejected', 'approved', 'shared'] as const)(
    'releases only devices held exclusively by the deleted disposal (%s)',
    async (scenario) => {
      const device = await createDevice();
      const decide = async (decision: 'rejected' | 'approved') => {
        const { id } = await data<{ id: string }>(
          await post('disposals', {
            recipientName: 'Recycler',
            method: 'scrap',
            reason: 'damaged',
            description: 'No longer fit for use',
            deviceIds: [device.id],
            dataWipe: 'wiped',
            wipeMethod: 'erase',
          }),
        );
        expect(
          (await post(`disposals/${id}/submit`, { approverId: 'ann' })).status,
        ).toBe(200);
        expect(
          (
            await post(
              `disposals/${id}/decide`,
              { decision, comment: 'Reviewed' },
              approver,
            )
          ).status,
        ).toBe(200);
        return id;
      };
      const first = await decide(
        scenario === 'approved' ? 'approved' : 'rejected',
      );
      const second =
        scenario === 'approved' ? undefined : await decide('approved');
      // Simulate historical data with two approved requests for one device.
      if (scenario === 'shared')
        await app.container
          .resolve(databaseManagerToken)
          .query()
          .updateTable('disposals')
          .set({ status: 'approved' })
          .where('id', '=', first)
          .execute();
      await app.container
        .resolve(disposalServiceToken)
        .delete(
          first,
          { actorId: manager.user },
          unrestricted('disposals', 'delete'),
          { unrestricted: true },
        );
      expect((await data(await get(`devices/${device.id}`))).status).toBe(
        second ? 'pendingDisposal' : 'inStock',
      );
      if (second)
        expect(
          (
            await post(`disposals/${second}/execute`, {
              dataWipe: 'wiped',
              wipeMethod: 'erase',
              proceeds: 0,
            })
          ).status,
        ).toBe(200);
    },
  );

  it('runs a disposal: approval reclaims seats and components, execution disposes', async () => {
    const device = await createDevice();
    await assign(device.id, fixture.personId);
    // A seat and a component sit on the device.
    expect(
      (
        await post(`entitlements/${fixture.licenseId}/assign-seats`, {
          seats: [{ holderType: 'device', holderId: device.id }],
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await post(`stock/${fixture.componentId}/issue`, {
          holderType: 'device',
          holderId: device.id,
          quantity: 2,
        })
      ).status,
    ).toBe(200);

    // The request states how it will be carried out: where the devices go
    // and what happens to the data on them.
    const created = await post('disposals', {
      method: 'scrap',
      reason: 'endOfLife',
      description: 'No longer fit for use',
      deviceIds: [device.id],
      recipientName: 'GreenLoop',
      dataWipe: 'wiped',
      wipeMethod: 'erase',
    });
    expect(created.status).toBe(201);
    const disposal = await data<{
      id: string;
      disposalNo: string;
      deviceCount: number;
    }>(created);
    expect(disposal.disposalNo).toBe('DP-000001');
    expect(disposal.deviceCount).toBe(1);

    // The same device cannot be listed twice across open disposals.
    expect(
      (
        await post('disposals', {
          recipientName: 'Recycler',
          method: 'sale',
          reason: 'other',
          description: 'No longer fit for use',
          deviceIds: [device.id],
        })
      ).status,
    ).toBe(422);

    const submitted = await post(`disposals/${disposal.id}/submit`, {
      approverId: 'ann',
    });
    expect(submitted.status).toBe(200);
    expect((await data(submitted)).status).toBe('pendingApproval');
    // Only the person it was addressed to decides it.
    expect(
      (
        await post(`disposals/${disposal.id}/decide`, {
          decision: 'approved',
        })
      ).status,
    ).toBe(422);
    const approved = await post(
      `disposals/${disposal.id}/decide`,
      { decision: 'approved' },
      approver,
    );
    expect(approved.status).toBe(200);
    expect((await data(approved)).status).toBe('approved');
    expect(app.notifications.at(-1)?.to.id).toBe(manager.user);

    const pending = await data<{ status: string; assigneeId: string | null }>(
      await get(`devices/${device.id}`),
    );
    expect(pending.status).toBe('pendingDisposal');
    expect(pending.assigneeId).toBeNull();
    const seats = await data<{ seats: unknown[] }>(
      await get(`entitlements/${fixture.licenseId}/seats`),
    );
    expect(seats.seats).toHaveLength(0);
    const component = await data<{ usedQuantity: number }>(
      await get(`stock/${fixture.componentId}`),
    );
    expect(component.usedQuantity).toBe(0);

    expect(
      (
        await post(`disposals/${disposal.id}/execute`, {
          dataWipe: 'wiped',
        })
      ).status,
    ).toBe(400);
    const executed = await post(`disposals/${disposal.id}/execute`, {
      dataWipe: 'wiped',
      wipeMethod: 'erase',
      proceeds: 0,
    });
    expect(executed.status).toBe(200);
    const result = await data<{
      status: string;
      recipientName: string | null;
      executedById: string | null;
    }>(executed);
    expect(result.status).toBe('executed');
    // What the execution did not mention stands, and who carried it out is
    // whoever executed it.
    expect(result.recipientName).toBe('GreenLoop');
    expect(result.executedById).toBe(manager.user);
    expect(
      (await data<{ status: string }>(await get(`devices/${device.id}`)))
        .status,
    ).toBe('disposed');
    // Disposed devices are read-only.
    expect(
      (
        await app.request(`/api/itam/devices/${device.id}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: 'x' }),
          ...manager,
        })
      ).status,
    ).toBe(422);
    const approvals = await data<{ status: string }[]>(
      await get(`disposals/${disposal.id}/approvals`),
    );
    expect(approvals[0]?.status).toBe('approved');

    // Its lifecycle, as the flowchart reads it: every move it made, by whom,
    // with nothing left to do from a final state, and the notifications the
    // moves owed, sent.
    const lifecycle = await data<{
      state: string;
      version: number;
      available: unknown[];
      history: { transition: string; from: string | null; actorId: string }[];
      effects: { effect: string; status: string }[];
    }>(await get(`disposals/${disposal.id}/lifecycle`));
    expect(lifecycle.state).toBe('executed');
    expect(
      lifecycle.history.map((entry) => [entry.transition, entry.actorId]),
    ).toEqual([
      ['$create', manager.user],
      ['submit', manager.user],
      ['approve', approver.user],
      ['execute', manager.user],
    ]);
    // Creation is a version of its own.
    expect(lifecycle.version).toBe(4);
    expect(lifecycle.available).toEqual([]);
    expect(lifecycle.effects.map((run) => [run.effect, run.status])).toEqual([
      ['disposals.notifyApprover', 'succeeded'],
      ['disposals.notifyDecision', 'succeeded'],
    ]);
    expect(
      (await app.request(`/api/itam/disposals/${disposal.id}/lifecycle`))
        .status,
    ).toBe(401);
    expect((await get('disposals/missing/lifecycle')).status).toBe(404);
  });
});
