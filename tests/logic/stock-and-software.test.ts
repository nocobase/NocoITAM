// @vitest-environment node
import { randomBytes } from 'node:crypto';
import {
  createSecretsService,
  secretsServiceToken,
} from '@nocobase/app-server/secrets';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  annualCost,
  entitlementServiceToken,
  nextRenewalDate,
} from '../../server/providers/itam/entitlements.js';
import { workbenchServiceToken } from '../../server/providers/itam/workbench.js';
import {
  readerFor,
  getRecord,
  withNames,
} from '../../server/providers/itam-agents/reads.js';
import { unrestricted } from '../../server/providers/itam/authz-filter.js';
import { deviceRoutes } from '../../server/routes/itam/devices.js';
import { entitlementRoutes } from '../../server/routes/itam/entitlements.js';
import { masterDataRoutes } from '../../server/routes/itam/master-data.js';
import { stockRoutes } from '../../server/routes/itam/stock.js';
import { queuedWrites } from '../support/overlapping-writes.js';
import { createTestApp, json, type TestApp } from '../support/test-app.js';

const manager = { user: 'mia', role: 'manager' as const };

interface Fixture {
  readonly locationId: string;
  readonly personId: string;
  readonly deviceId: string;
  readonly productId: string;
  readonly accessoryCategoryId: string;
  readonly componentCategoryId: string;
  readonly consumableCategoryId: string;
  readonly accessoryModelId: string;
  readonly componentModelId: string;
  readonly consumableModelId: string;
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
  const deviceCategoryId = await create('master/categories', {
    name: 'Laptop',
    appliesTo: 'device',
  });
  const modelId = await create('master/models', {
    name: 'MBP',
    categoryId: deviceCategoryId,
    manufacturerId,
  });
  const locationId = await create('master/locations', {
    name: 'HQ',
    type: 'company',
  });
  const departmentId = await create('master/departments', { name: 'R&D' });
  const personId = await create('master/people', {
    name: 'Li Na',
    departmentId,
    email: 'lina@example.com',
  });
  const deviceId = await create('devices', { modelId, locationId });
  const softwareCategoryId = await create('master/categories', {
    name: 'Design',
    appliesTo: 'entitlement',
  });
  const productId = await create('master/software-products', {
    name: 'Test Figma',
    categoryId: softwareCategoryId,
    deliveryMethod: 'saas',
  }).catch(async () =>
    create('master/softwareProducts', {
      name: 'Test Figma',
      categoryId: softwareCategoryId,
      deliveryMethod: 'saas',
    }),
  );
  // Stock is always of a model; the model carries its category and maker.
  const accessoryCategoryId = await create('master/categories', {
    name: 'Test Mouse',
    appliesTo: 'accessory',
  });
  const componentCategoryId = await create('master/categories', {
    name: 'Test Memory',
    appliesTo: 'component',
  });
  const consumableCategoryId = await create('master/categories', {
    name: 'Test Toner',
    appliesTo: 'consumable',
  });
  return {
    locationId,
    personId,
    deviceId,
    productId,
    accessoryCategoryId,
    componentCategoryId,
    consumableCategoryId,
    accessoryModelId: await create('master/models', {
      name: 'MX Keys',
      categoryId: accessoryCategoryId,
      manufacturerId,
    }),
    componentModelId: await create('master/models', {
      name: '980 PRO 1 TB',
      categoryId: componentCategoryId,
      manufacturerId,
    }),
    consumableModelId: await create('master/models', {
      name: 'HP 58A',
      categoryId: consumableCategoryId,
      manufacturerId,
    }),
  };
}

describe('stock and software entitlements', () => {
  let app: TestApp;
  let fixture: Fixture;
  const post = (path: string, body: Record<string, unknown> = {}) =>
    app.request(`/api/itam/${path}`, { ...json(body), ...manager });
  const data = async <T = Record<string, unknown>>(
    response: Response,
  ): Promise<T> => ((await response.json()) as { data: T }).data;

  beforeEach(async () => {
    app = await createTestApp({ seeds: true });
    app.container.instance(
      secretsServiceToken,
      createSecretsService({
        keys: [{ version: 1, key: randomBytes(32).toString('hex') }],
      }),
    );
    for (const routes of [
      masterDataRoutes,
      deviceRoutes,
      stockRoutes,
      entitlementRoutes,
    ]) {
      await app.mount(routes);
    }
    fixture = await seedFixture(app);
  });

  afterEach(async () => {
    await app.destroy();
  });

  const singleItem = async () =>
    (
      await data<{ id: string }>(
        await post('stock', {
          kind: 'accessory',
          name: 'Mouse',
          modelId: fixture.accessoryModelId,
          locationId: fixture.locationId,
          totalQuantity: 1,
        }),
      )
    ).id;
  const issueOne = (id: string) =>
    post(`stock/${id}/issue`, {
      holderType: 'person',
      holderId: fixture.personId,
      quantity: 1,
    });

  it('identifies the missing subscription person', async () => {
    const { id } = await data<{ id: string }>(
      await post('entitlements', {
        kind: 'subscription',
        name: 'Design tools',
        softwareProductId: fixture.productId,
        licensingModel: 'perUser',
        billingModel: 'flat',
        billingCycle: 'year',
        unitPrice: 1200,
        expiryDate: '2027-03-01',
        seatCount: 2,
      }),
    );
    const seat = await post(`entitlements/${id}/assign-seats`, {
      seats: [{ holderId: 'missing', account: 'missing@example.com' }],
    });
    expect(await seat.json()).toMatchObject({
      code: 'VALIDATION',
      field: 'personId',
      message: 'person not found',
    });
  });

  it('reports the manufacturer field after concurrent deletion or a missing input reference', async () => {
    const createModel = (manufacturerId: string) =>
      post('master/models', {
        name: 'Mouse',
        categoryId: fixture.accessoryCategoryId,
        manufacturerId,
      });
    let model: Response;
    if (app.db.database.connection().dialect === 'postgres') {
      const { id } = await data<{ id: string }>(
        await post('master/manufacturers', { name: 'Temporary manufacturer' }),
      );
      const [deleted, refused] = await queuedWrites(
        app.db.database,
        { table: 'manufacturers', id },
        () =>
          app.request('/api/itam/master/manufacturers/' + id, {
            method: 'DELETE',
            ...manager,
          }),
        () => createModel(id),
      );
      expect(deleted!.status).toBe(200);
      model = refused!;
    } else model = await createModel('missing');
    expect(model.status).toBe(400);
    expect(await model.json()).toMatchObject({
      code: 'VALIDATION',
      field: 'manufacturerId',
      message: 'Referenced record not found',
    });
  });

  it('allows only one concurrent issue of the last unit', async () => {
    const id = await singleItem();
    const responses = await Promise.all([issueOne(id), issueOne(id)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 422]);
    expect(
      await app.db.database
        .query()
        .selectFrom('stockHoldings')
        .select('quantity')
        .where('stockItemId', '=', id)
        .execute(),
    ).toEqual([{ quantity: 1 }]);
  });

  it('preserves concurrent stock corrections, receipts and returns for one holder', async () => {
    const id = await singleItem();
    const path = 'stock/' + id;
    const changes = await Promise.all([
      post(path + '/stock-in', { quantity: 4 }),
      post(path + '/adjust', { quantity: -1, reason: 'lost' }),
    ]);
    expect(changes.map((r) => r.status)).toEqual([200, 200]);
    const issues = await Promise.all([
      issueOne(id),
      issueOne(id),
      issueOne(id),
    ]);
    expect(issues.map((r) => r.status)).toEqual([200, 200, 200]);
    const takeBack = () =>
      post(path + '/take-back', {
        holderType: 'person',
        holderId: fixture.personId,
        quantity: 1,
      });
    const returns = await Promise.all([takeBack(), takeBack()]);
    expect(returns.map((r) => r.status)).toEqual([200, 200]);
    const query = app.db.database.query();
    expect(
      await query
        .selectFrom('stockItems')
        .select(['totalQuantity', 'usedQuantity'])
        .where('id', '=', id)
        .executeTakeFirst(),
    ).toEqual({ totalQuantity: 4, usedQuantity: 1 });
    expect(
      await query
        .selectFrom('stockHoldings')
        .select('quantity')
        .where('stockItemId', '=', id)
        .execute(),
    ).toEqual([{ quantity: 1 }]);
  });

  it('keeps a master record and its concurrent new reference consistent', async () => {
    const { id } = await data<{ id: string }>(
      await post('master/locations', { name: 'Temporary', type: 'company' }),
    );
    const [item, deletion] = await Promise.all([
      post('stock', {
        kind: 'accessory',
        name: 'Mouse',
        modelId: fixture.accessoryModelId,
        locationId: id,
      }),
      app.request('/api/itam/master/locations/' + id, {
        method: 'DELETE',
        ...manager,
      }),
    ]);
    expect([item.status, deletion.status].every((status) => status < 500)).toBe(
      true,
    );
    expect(item.ok).toBe(!deletion.ok);
    const query = app.db.database.query();
    expect(
      await query
        .selectFrom('stockItems')
        .select('id')
        .where('locationId', '=', id)
        .execute(),
    ).toHaveLength(item.ok ? 1 : 0);
    expect(
      await query
        .selectFrom('locations')
        .select('id')
        .where('id', '=', id)
        .execute(),
    ).toHaveLength(item.ok ? 1 : 0);
  });

  it('keeps an issued item when deletion is concurrent', async () => {
    const id = await singleItem();
    const results = await Promise.all([
      issueOne(id),
      app.request(`/api/itam/stock/${id}`, { method: 'DELETE', ...manager }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.every((r) => r.status < 500)).toBe(true);
    const found = await app.db.database
      .query()
      .selectFrom('stockItems')
      .select('id')
      .where('id', '=', id)
      .executeTakeFirst();
    expect(Boolean(found)).toBe(results[0].ok);
  });

  it('assigns the last seat only once under concurrent requests', async () => {
    const { id } = await data<{ id: string }>(
      await post('entitlements', {
        kind: 'perpetual',
        softwareProductId: fixture.productId,
        name: 'Figma',
        licensingModel: 'perUser',
        seatCount: 1,
      }),
    );
    const assign = () =>
      post(`entitlements/${id}/assign-seats`, {
        seats: [{ holderId: fixture.personId }],
      });
    const results = await Promise.all([assign(), assign()]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.every((r) => r.status < 500)).toBe(true);
    const seats = await app.db.database
      .query()
      .selectFrom('entitlementSeats')
      .select('id')
      .where('entitlementId', '=', id)
      .execute<{ id: string }>();
    expect(seats).toHaveLength(1);
    const adjust = () =>
      post(`entitlements/${id}/adjust-seats`, { quantity: 1 });
    const reclaim = post(`entitlements/${id}/reclaim-seats`, {
      seatIds: [seats[0]!.id],
    });
    const changes = await Promise.all([adjust(), adjust(), reclaim]);
    expect(changes.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(
      await app.db.database
        .query()
        .selectFrom('entitlements')
        .select(['seatCount', 'assignedCount'])
        .where('id', '=', id)
        .executeTakeFirst(),
    ).toEqual({ seatCount: 3, assignedCount: 0 });
    const duplicates = await Promise.all([assign(), assign()]);
    expect(duplicates.map((r) => r.status).sort()).toEqual([200, 422]);
    expect(await duplicates.find((r) => !r.ok)!.json()).toMatchObject({
      rule: 'DUPLICATE_SEAT',
    });
  });

  it('rejects concurrent subscription seats for one person with different accounts', async () => {
    const { id } = await data<{ id: string }>(
      await post('entitlements', {
        kind: 'subscription',
        name: 'Design tools',
        softwareProductId: fixture.productId,
        licensingModel: 'perUser',
        billingModel: 'flat',
        billingCycle: 'year',
        unitPrice: 1200,
        expiryDate: '2027-03-01',
        seatCount: 2,
      }),
    );
    const seat = (account: string) =>
      post(`entitlements/${id}/assign-seats`, {
        seats: [{ holderId: fixture.personId, account }],
      });
    const results = await Promise.all([
      seat('a@example.com'),
      seat('b@example.com'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 422]);
    expect(await results.find((r) => !r.ok)!.json()).toMatchObject({
      rule: 'DUPLICATE_SEAT',
    });
  });

  it('bounds movement and history pages and offsets the next page by the capped size', async () => {
    const item = await data<{ id: string }>(
      await post('stock', {
        kind: 'accessory',
        name: 'MX Keys',
        modelId: fixture.accessoryModelId,
        locationId: fixture.locationId,
      }),
    );
    const query = app.db.database.query();
    // Stock history is derived from its movements. Devices and master data use stored events.
    const entries = Array.from({ length: 201 }, (_, i) => ({
      id: String(i),
      createdAt: new Date(2026, 0, 1, 0, i),
    }));
    await query
      .insertInto('stockMovements')
      .values(
        entries.map((entry) => ({
          ...entry,
          stockItemId: item.id,
          type: 'in',
          quantity: 1,
        })),
      )
      .execute();
    for (const [subjectType, subjectId] of [
      ['devices', fixture.deviceId],
      ['locations', fixture.locationId],
    ]) {
      await query
        .insertInto('historyEvents')
        .values(
          entries.map((entry) => ({
            ...entry,
            id: subjectType + entry.id,
            subjectType,
            subjectId,
            type: 'comment',
            summary: 'Note',
          })),
        )
        .execute();
    }

    for (const path of [
      `/api/itam/stock/${item.id}/movements`,
      `/api/itam/stock/${item.id}/history`,
      `/api/itam/devices/${fixture.deviceId}/history`,
      `/api/itam/master/locations/${fixture.locationId}/history`,
    ]) {
      const read = async (params = '') => {
        const response = await app.request(path + params, manager);
        expect(response.status).toBe(200);
        return (await response.json()) as { data: unknown[]; total: number };
      };
      expect((await app.request(path)).status).toBe(401);
      expect(
        (await app.request(path, { user: 'li', role: 'employee' })).status,
      ).toBe(403);
      const first = await read('?page=1&pageSize=200');
      expect(first.data).toHaveLength(200);
      expect((await read()).data).toEqual(first.data.slice(0, 30));
      expect((await read('?page=-1&pageSize=0')).data).toEqual(
        first.data.slice(0, 1),
      );
      expect((await read('?page=2&pageSize=-5')).data).toEqual(
        first.data.slice(1, 2),
      );
      expect((await read('?page=0&pageSize=999999')).data).toEqual(first.data);
      expect((await read('?page=2&pageSize=201')).data).toHaveLength(
        first.total - 200,
      );
      expect((await read('?page=invalid&pageSize=Infinity')).data).toEqual(
        first.data.slice(0, 30),
      );
    }
  });

  it('creates each kind from its model and location alone, as the create dialog sends it', async () => {
    const kinds = [
      ['accessory', fixture.accessoryModelId, fixture.accessoryCategoryId],
      ['consumable', fixture.consumableModelId, fixture.consumableCategoryId],
      ['component', fixture.componentModelId, fixture.componentCategoryId],
    ] as const;
    for (const [kind, modelId, categoryId] of kinds) {
      // No category: the dialog no longer shows it, it follows the model.
      const created = await post('stock', {
        kind,
        name: `New ${kind}`,
        modelId,
        locationId: fixture.locationId,
      });
      expect(created.status).toBe(201);
      expect(await data(created)).toMatchObject({ kind, modelId, categoryId });
    }
    // A value the schema refuses names its field.
    const refused = await post('stock', {
      kind: 'consumable',
      name: 'x'.repeat(256),
      modelId: fixture.consumableModelId,
      locationId: fixture.locationId,
    });
    expect(refused.status).toBe(400);
    expect(
      ((await refused.json()) as { issues: { path: string }[] }).issues,
    ).toEqual([expect.objectContaining({ path: 'name' })]);
  });

  it('issues and returns accessories, tracking holdings and availability', async () => {
    const created = await post('stock', {
      kind: 'accessory',
      name: 'MX Keys',
      categoryId: fixture.accessoryCategoryId,
      modelId: fixture.accessoryModelId,
      locationId: fixture.locationId,
      totalQuantity: 5,
      minimumQuantity: 2,
    });
    expect(created.status).toBe(201);
    const item = await data<{
      id: string;
      totalQuantity: number;
      usedQuantity: number;
    }>(created);
    expect(item.totalQuantity).toBe(5);
    // Created with opening stock: one creation line that says so, not a
    // bare "create" beside a separate stock-in.
    const opening = await data<
      {
        event?: { type: string; payload: Record<string, unknown> };
        changes: unknown[];
      }[]
    >(await app.request(`/api/itam/stock/${item.id}/history`, manager));
    expect(opening).toHaveLength(1);
    expect(opening[0]?.event?.type).toBe('created');
    expect(opening[0]?.event?.payload.quantity).toBe(5);
    expect(opening[0]?.changes).toEqual([]);

    const issued = await post(`stock/${item.id}/issue`, {
      holderType: 'person',
      holderId: fixture.personId,
      quantity: 2,
    });
    expect(issued.status).toBe(200);
    expect((await data<{ usedQuantity: number }>(issued)).usedQuantity).toBe(2);

    const tooMany = await post(`stock/${item.id}/issue`, {
      holderType: 'person',
      holderId: fixture.personId,
      quantity: 4,
    });
    expect(tooMany.status).toBe(422);

    const toDevice = await post(`stock/${item.id}/issue`, {
      holderType: 'device',
      holderId: fixture.deviceId,
      quantity: 1,
    });
    expect(toDevice.status).toBe(400);

    const holdings = await data<{ holderId: string; quantity: number }[]>(
      await app.request(`/api/itam/stock/${item.id}/holdings`, manager),
    );
    expect(holdings).toEqual([
      expect.objectContaining({ holderId: fixture.personId, quantity: 2 }),
    ]);

    const returned = await post(`stock/${item.id}/take-back`, {
      holderType: 'person',
      holderId: fixture.personId,
      quantity: 1,
    });
    expect((await data<{ usedQuantity: number }>(returned)).usedQuantity).toBe(
      1,
    );
    // The log nets returns against the oldest issue of that holder, so the
    // current holders are just the issues with something remaining.
    const log = await data<{ type: string; remaining?: number }[]>(
      await app.request(`/api/itam/stock/${item.id}/movements`, manager),
    );
    expect(log.map((row) => [row.type, row.remaining ?? null])).toEqual([
      ['return', null],
      ['issue', 1],
      ['in', null],
    ]);
    const outstanding = await data<{ holderId: string; remaining: number }[]>(
      await app.request(
        `/api/itam/stock/${item.id}/movements?outstanding=1&holderType=person`,
        manager,
      ),
    );
    expect(outstanding).toEqual([
      expect.objectContaining({ holderId: fixture.personId, remaining: 1 }),
    ]);
    expect(
      await data<unknown[]>(
        await app.request(
          `/api/itam/stock/${item.id}/movements?outstanding=1&holderType=location`,
          manager,
        ),
      ),
    ).toEqual([]);
    const stockIn = await post(`stock/${item.id}/stock-in`, { quantity: 3 });
    expect((await data<{ totalQuantity: number }>(stockIn)).totalQuantity).toBe(
      8,
    );

    // A quantity is corrected with a reason: lost or written off down to
    // what is in stock, found on a count up; the timeline says which and why.
    const lost = await post(`stock/${item.id}/adjust`, {
      quantity: -2,
      reason: 'damaged',
      notes: 'Broken in transit',
    });
    expect((await data<{ totalQuantity: number }>(lost)).totalQuantity).toBe(6);
    expect(
      (
        await post(`stock/${item.id}/adjust`, {
          quantity: -100,
          reason: 'lost',
        })
      ).status,
    ).toBe(422);
    // A reason belongs to its direction, and 其他 needs a note.
    expect(
      (await post(`stock/${item.id}/adjust`, { quantity: 1, reason: 'lost' }))
        .status,
    ).toBe(400);
    expect(
      (await post(`stock/${item.id}/adjust`, { quantity: 1, reason: 'other' }))
        .status,
    ).toBe(400);
    expect(
      (
        await post(`stock/${item.id}/adjust`, {
          quantity: 1,
          reason: 'countSurplus',
        })
      ).status,
    ).toBe(200);
    const timeline = await data<
      {
        event: {
          type: string;
          payload: { notes?: string; reason?: string; quantity?: number };
        } | null;
      }[]
    >(await app.request(`/api/itam/stock/${item.id}/history`, manager));
    expect(
      timeline.find(
        (line) =>
          line.event?.type === 'adjust' && line.event.payload.quantity === -2,
      )?.event?.payload,
    ).toMatchObject({ reason: 'damaged', notes: 'Broken in transit' });

    const stats = await data<{
      total: number;
      belowMinimum: number;
      issuedThisMonth: number;
    }>(await app.request('/api/itam/stock/stats?kind=accessory', manager));
    expect(stats.total).toBe(1);
    expect(stats.belowMinimum).toBe(0);
    expect(stats.issuedThisMonth).toBe(2);

    const blocked = await app.request(`/api/itam/stock/${item.id}`, {
      method: 'DELETE',
      ...manager,
    });
    expect(blocked.status).toBe(409);
  });

  it('installs components on devices and consumes consumables', async () => {
    const memory = await data<{ id: string }>(
      await post('stock', {
        kind: 'component',
        name: '16GB DDR5',
        categoryId: fixture.componentCategoryId,
        modelId: fixture.componentModelId,
        locationId: fixture.locationId,
        totalQuantity: 4,
      }),
    );
    const wrongHolder = await post(`stock/${memory.id}/issue`, {
      holderType: 'person',
      holderId: fixture.personId,
      quantity: 1,
    });
    expect(wrongHolder.status).toBe(400);
    const installed = await post(`stock/${memory.id}/issue`, {
      holderType: 'device',
      holderId: fixture.deviceId,
      quantity: 2,
    });
    expect(installed.status).toBe(200);
    const deviceComponents = await data<{ name: string; quantity: number }[]>(
      await app.request(
        `/api/itam/stock/holdings-of/device/${fixture.deviceId}?kind=component`,
        manager,
      ),
    );
    expect(deviceComponents).toEqual([
      expect.objectContaining({ name: '16GB DDR5', quantity: 2 }),
    ]);

    const toner = await data<{ id: string }>(
      await post('stock', {
        kind: 'consumable',
        name: 'Toner 85A',
        categoryId: fixture.consumableCategoryId,
        modelId: fixture.consumableModelId,
        locationId: fixture.locationId,
        totalQuantity: 3,
      }),
    );
    const consumed = await post(`stock/${toner.id}/issue`, {
      holderType: 'person',
      holderId: fixture.personId,
      quantity: 1,
    });
    expect((await data<{ usedQuantity: number }>(consumed)).usedQuantity).toBe(
      1,
    );
    const noReturn = await post(`stock/${toner.id}/take-back`, {
      holderType: 'person',
      holderId: fixture.personId,
      quantity: 1,
    });
    expect(noReturn.status).toBe(422);
    const holdings = await data<unknown[]>(
      await app.request(`/api/itam/stock/${toner.id}/holdings`, manager),
    );
    expect(holdings).toEqual([]);
  });

  it('applies asset and child grants to holder lists and person holdings', async () => {
    const item = await data<{ id: string }>(
      await post('stock', {
        kind: 'accessory',
        ownerId: manager.user,
        name: 'MX Keys',
        categoryId: fixture.accessoryCategoryId,
        modelId: fixture.accessoryModelId,
        locationId: fixture.locationId,
        totalQuantity: 5,
      }),
    );
    const license = await data<{ id: string }>(
      await post('entitlements', {
        kind: 'perpetual',
        softwareProductId: fixture.productId,
        ownerId: manager.user,
        name: 'Figma Pro',
        licensingModel: 'perUser',
        seatCount: 2,
      }),
    );
    // Issued and seated while they still worked here.
    expect(
      (
        await post(`stock/${item.id}/issue`, {
          holderType: 'person',
          holderId: fixture.personId,
          quantity: 2,
        })
      ).status,
    ).toBe(200);
    await post(`entitlements/${license.id}/assign-seats`, {
      seats: [{ holderId: fixture.personId }],
    });

    const reader = readerFor(app.container, manager.user);
    const limited = {
      ...reader,
      scope: {
        ...reader.scope,
        may: async (name: string) =>
          ['stockHoldings', 'entitlementSeats'].includes(name)
            ? undefined
            : {
                ...unrestricted(name, 'read'),
                fieldAccess: { input: '*' as const, output: ['id'] },
              },
      },
    };
    expect(
      (await getRecord(limited, 'stockItems', item.id)).related,
    ).toMatchObject({ holdings: [] });
    expect(
      (await getRecord(limited, 'entitlements', license.id)).related,
    ).toMatchObject({ seats: [] });
    const refs = [{ modelId: fixture.accessoryModelId }];
    expect((await withNames(reader, refs))[0]).toHaveProperty('modelName');
    expect(await withNames(limited, refs)).toEqual(refs);
    const partial = {
      ...reader,
      scope: {
        ...reader.scope,
        may: async (name: string) => ({
          ...unrestricted(name, 'read'),
          fieldAccess: {
            input: '*' as const,
            output: [
              'id',
              'stockItemId',
              'entitlementId',
              'holderId',
              'holderType',
              'releasedAt',
            ],
          },
        }),
      },
    };
    expect((await getRecord(partial, 'stockItems', item.id)).related).toEqual({
      holdings: [
        {
          id: expect.any(String),
          stockItemId: item.id,
          holderType: 'person',
          holderId: fixture.personId,
        },
      ],
    });
    expect(
      (await getRecord(partial, 'entitlements', license.id)).related,
    ).toEqual({
      seats: [
        {
          id: expect.any(String),
          entitlementId: license.id,
          holderType: 'person',
          holderId: fixture.personId,
        },
      ],
    });

    for (const role of ['parentsOnly', 'masked', 'scoped'] as const) {
      const holdings = await app.request(
        '/api/itam/stock/' + item.id + '/holdings',
        { user: item.id, role },
      );
      const seats = await app.request(
        '/api/itam/entitlements/' + license.id + '/seats',
        { user: license.id, role },
      );
      expect(holdings.status).toBe(200);
      expect(seats.status).toBe(200);
      expect(await data(holdings)).toEqual([]);
      expect(await data(seats)).toEqual({ seats: [] });
    }
    for (const role of [
      'manager',
      'devicesOnly',
      'masked',
      'outsideAssets',
      'scoped',
    ] as const) {
      const who = {
        role,
        user: role === 'scoped' ? fixture.personId : 'viewer',
      };
      const read = async (path: string) =>
        app.request('/api/itam/' + path, who);
      const person = await read(
        'master/people/' + fixture.personId + '/holdings',
      );
      expect(person.status).toBe(200);
      const rows = await data<{
        stock: unknown[];
        entitlementSeats: unknown[];
      }>(person);
      expect(rows.stock).toHaveLength(role === 'manager' ? 1 : 0);
      expect(rows.entitlementSeats).toHaveLength(role === 'manager' ? 1 : 0);
      for (const path of [
        'stock/holdings-of/person/',
        'entitlements/seats-of/person/',
      ]) {
        const response = await read(path + fixture.personId);
        if (role === 'devicesOnly') {
          expect(response.status).toBe(403);
          continue;
        }
        expect(await data(response)).toHaveLength(role === 'manager' ? 1 : 0);
      }
    }
  });
  /**
   * Offboarding runs every one of these against somebody who has left, so a
   * rule about handing things *out* must not sit in the lookup that the
   * taking-back path shares. It did: 归还 on a leaver's accessories was
   * refused with "cannot issue to a person who has left", reclaiming their
   * seat logged a bare id, and changing that seat's key failed outright.
   */
  it('takes back from a leaver while refusing to issue to one', async () => {
    const item = await data<{ id: string }>(
      await post('stock', {
        kind: 'accessory',
        ownerId: manager.user,
        name: 'MX Keys',
        categoryId: fixture.accessoryCategoryId,
        modelId: fixture.accessoryModelId,
        locationId: fixture.locationId,
        totalQuantity: 5,
      }),
    );
    const license = await data<{ id: string }>(
      await post('entitlements', {
        kind: 'perpetual',
        softwareProductId: fixture.productId,
        ownerId: manager.user,
        name: 'Figma Pro',
        licensingModel: 'perUser',
        seatCount: 2,
      }),
    );
    // Issued and seated while they still worked here.
    expect(
      (
        await post(`stock/${item.id}/issue`, {
          holderType: 'person',
          holderId: fixture.personId,
          quantity: 2,
        })
      ).status,
    ).toBe(200);
    await post(`entitlements/${license.id}/assign-seats`, {
      seats: [{ holderId: fixture.personId }],
    });
    const seats = await data<{ seats: { id: string }[] }>(
      await app.request(`/api/itam/entitlements/${license.id}/seats`, manager),
    );
    const seatId = seats.seats[0]!.id;

    await app.request(`/api/itam/master/people/${fixture.personId}`, {
      ...json({ leaveDate: '2020-01-01' }),
      method: 'PATCH',
      ...manager,
    });

    // Two holdings, one person. A scoped parent grant must still apply
    // when the workbench joins the holdings and their owners.
    const recovery = async (stockId: string, countsOnly = false) =>
      (
        await app.container.resolve(workbenchServiceToken).myWork(
          manager.user,
          async (collection, action) => {
            const grant = unrestricted(collection, action);
            if (collection !== 'stockItems') return grant;
            return {
              ...grant,
              scope: {
                kind: 'filter',
                version: 1,
                collection: grant.collection,
                root: {
                  kind: 'group',
                  logic: 'and',
                  items: [
                    {
                      kind: 'condition',
                      path: ['id'],
                      operator: '$eq',
                      value: stockId,
                    },
                  ],
                },
              },
            };
          },
          { scope: 'mine', countsOnly },
        )
      ).find((item) => item.key === 'leaverRecovery');
    expect(await recovery(item.id)).toMatchObject({
      count: 1,
      records: [{ id: fixture.personId, count: 2 }],
    });
    expect(await recovery('hidden')).toMatchObject({
      count: 1,
      records: [{ id: fixture.personId, count: 1 }],
    });
    expect(await recovery(item.id, true)).toMatchObject({
      count: 1,
      records: [],
    });

    // Nothing new goes to them.
    expect(
      (
        await post(`stock/${item.id}/issue`, {
          holderType: 'person',
          holderId: fixture.personId,
          quantity: 1,
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await post(`entitlements/${license.id}/assign-seats`, {
          seats: [{ holderId: fixture.personId }],
        })
      ).status,
    ).toBe(422);

    // What they already hold comes back, which is the point of the whole
    // exercise.
    const returned = await post(`stock/${item.id}/take-back`, {
      holderType: 'person',
      holderId: fixture.personId,
      quantity: 2,
    });
    expect(returned.status).toBe(200);
    expect((await data<{ usedQuantity: number }>(returned)).usedQuantity).toBe(
      0,
    );
    // The seat's key still changes, and the log names the holder rather
    // than falling back to their id.
    expect(
      (
        await post(`entitlements/${license.id}/seat-key`, {
          seatId,
          productKey: 'NEW-KEY',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await post(`entitlements/${license.id}/reclaim-seats`, {
          seatIds: [seatId],
        })
      ).status,
    ).toBe(200);
    const log = await data<{ event?: { summary?: string } }[]>(
      await app.request(
        `/api/itam/entitlements/${license.id}/history`,
        manager,
      ),
    );
    expect(log.some((row) => row.event?.summary?.includes('Li Na'))).toBe(true);
  });

  it('compares key edits privately and keeps other edits available without the original master key', async () => {
    const { id } = await data<{ id: string }>(
      await post('entitlements', {
        kind: 'perpetual',
        softwareProductId: fixture.productId,
        name: 'Key test',
        licensingModel: 'perUser',
        seatCount: 1,
      }),
    );
    const path = 'entitlements/' + id;
    const edit = (body: Record<string, unknown>) =>
      app.request('/api/itam/' + path, {
        ...json(body),
        method: 'PATCH',
        ...manager,
      });
    const query = app.db.database.query();
    for (const productKey of [
      'first-private',
      'first-private',
      'second-private',
      null,
    ]) {
      const response = await edit({ productKey });
      expect(response.status).toBe(200);
      expect(await response.text()).not.toContain('-private');
    }
    const events = await query
      .selectFrom('historyEvents')
      .selectAll()
      .where('subjectId', '=', id)
      .where('type', '=', 'productKey')
      .execute<{ summary: string }>();
    expect(events.map((event) => event.summary).sort()).toEqual([
      'Shared key cleared',
      'Shared key replaced',
      'Shared key set',
    ]);
    expect(JSON.stringify(events)).not.toContain('-private');
    await edit({ productKey: 'shared-private' });
    expect(
      (
        await post(path + '/assign-seats', {
          seats: [{ holderId: fixture.personId, productKey: 'seat-private' }],
        })
      ).ok,
    ).toBe(true);
    const seat = await query
      .selectFrom('entitlementSeats')
      .select(['id', 'productKey'])
      .where('entitlementId', '=', id)
      .executeTakeFirstOrThrow<{ id: string; productKey: string }>();
    expect(seat.productKey).not.toContain('seat-private');
    const seatId = seat.id;
    for (const productKey of ['seat-private', 'new-private']) {
      expect((await post(path + '/seat-key', { seatId, productKey })).ok).toBe(
        true,
      );
    }
    const seatEvents = await query
      .selectFrom('historyEvents')
      .selectAll()
      .where('subjectId', '=', id)
      .where('type', '=', 'seatKey')
      .execute<{ summary: string }>();
    expect(seatEvents).toHaveLength(1);
    expect(seatEvents[0]?.summary).toContain('replaced');
    expect(JSON.stringify(seatEvents)).not.toContain('-private');
    expect(await data(await post(path + '/reveal-key', { seatId }))).toEqual({
      productKey: 'new-private',
    });
    const service = app.container.resolve(secretsServiceToken);
    const missing = createSecretsService({});
    const fresh = createSecretsService({
      keys: [{ version: 1, key: randomBytes(32).toString('hex') }],
    });
    const useKeys = (replacement: typeof service) => {
      vi.spyOn(service, 'open').mockImplementation(replacement.open);
      vi.spyOn(service, 'seal').mockImplementation(replacement.seal);
    };
    for (const replacement of [missing, fresh]) {
      useKeys(replacement);
      for (const body of [{}, { seatId }]) {
        const result = await post(path + '/reveal-key', body);
        expect(result.status).toBe(422);
        expect(await result.json()).toMatchObject({
          rule: 'entitlements.productKeyUnavailable',
        });
      }
      expect((await edit({ notes: 'still editable' })).ok).toBe(true);
      for (const url of [path, 'entitlements', path + '/seats']) {
        const result = await app.request('/api/itam/' + url, manager);
        expect(result.ok).toBe(true);
        expect(await result.text()).not.toContain('-private');
      }
    }
    for (const target of [{}, { seatId }]) {
      const write = (productKey: string | null) =>
        'seatId' in target
          ? post(path + '/seat-key', { ...target, productKey })
          : edit({ productKey });
      const read = async () => data(await post(path + '/reveal-key', target));
      useKeys(missing);
      expect((await write('replacement-private')).status).toBe(422);
      useKeys(fresh);
      expect((await post(path + '/reveal-key', target)).status).toBe(422);
      expect((await write('replacement-private')).ok).toBe(true);
      expect(await read()).toEqual({ productKey: 'replacement-private' });
      useKeys(missing);
      expect((await write(null)).ok).toBe(true);
      expect(await read()).toEqual({ productKey: null });
    }
  });

  it('manages perpetual seats and compliance', async () => {
    const created = await post('entitlements', {
      kind: 'perpetual',
      softwareProductId: fixture.productId,
      name: 'Figma Pro',
      licensingModel: 'perUser',
      seatCount: 1,
      expiryDate: '2027-01-01',
      maintenanceExpiryDate: '2027-01-01',
      productKey: 'SECRET-KEY',
    });
    expect(created.status).toBe(201);
    const license = await data<{
      id: string;
      kind: string;
      expiryDate: unknown;
      maintenanceExpiryDate: unknown;
      productKey: unknown;
      hasProductKey: boolean;
      complianceStatus: string;
    }>(created);
    expect(license.kind).toBe('perpetual');
    // Perpetual entitlements never expire; only their maintenance does.
    expect(license.expiryDate).toBeNull();
    expect(license.maintenanceExpiryDate).toBe('2027-01-01');
    expect(license.productKey).toBe('••••••••');
    expect(license.hasProductKey).toBe(true);
    expect(license.complianceStatus).toBe('idle');

    const wrongHolder = await post(`entitlements/${license.id}/assign-seats`, {
      seats: [{ holderType: 'device', holderId: fixture.deviceId }],
    });
    expect(wrongHolder.status).toBe(400);
    // The holder type defaults from the licensing model.
    const assigned = await post(`entitlements/${license.id}/assign-seats`, {
      seats: [{ holderId: fixture.personId }],
    });
    expect(assigned.status).toBe(200);
    expect(
      await data<{ assignedCount: number; complianceStatus: string }>(assigned),
    ).toMatchObject({ assignedCount: 1, complianceStatus: 'compliant' });
    const duplicate = await post(`entitlements/${license.id}/assign-seats`, {
      seats: [{ holderType: 'person', holderId: fixture.personId }],
    });
    expect(duplicate.status).toBe(422);

    const seats = await data<{ seats: { id: string; holderId: string }[] }>(
      await app.request(`/api/itam/entitlements/${license.id}/seats`, manager),
    );
    expect(seats.seats).toHaveLength(1);
    const held = await data<{ entitlementId: string; kind: string }[]>(
      await app.request(
        `/api/itam/entitlements/seats-of/person/${fixture.personId}`,
        manager,
      ),
    );
    expect(held).toMatchObject([
      { entitlementId: license.id, kind: 'perpetual' },
    ]);
    const reclaimed = await post(`entitlements/${license.id}/reclaim-seats`, {
      seatIds: [seats.seats[0]!.id],
    });
    expect(
      (await data<{ assignedCount: number }>(reclaimed)).assignedCount,
    ).toBe(0);

    const revealed = await post(`entitlements/${license.id}/reveal-key`);
    expect((await data<{ productKey: string }>(revealed)).productKey).toBe(
      'SECRET-KEY',
    );
    // Reading a key changes nothing, so it leaves the change log alone; the
    // read is audited in the application log instead.
    const changes = await app.request(
      `/api/itam/entitlements/${license.id}/history?kind=changes`,
      manager,
    );
    expect(
      ((await changes.json()) as { data: { action: string }[] }).data.map(
        (entry) => entry.action,
      ),
    ).not.toContain('view');
    // The kind never changes after creation.
    const rekind = await app.request(`/api/itam/entitlements/${license.id}`, {
      ...json({ kind: 'subscription' }),
      method: 'PATCH',
      ...manager,
    });
    expect(rekind.status).toBe(400);

    // With the seat reclaimed every seat is free again, so the entitlement is idle.
    const stats = await data<{
      total: number;
      perpetual: number;
      idle: number;
      spendThisYear: number | null;
    }>(await app.request('/api/itam/entitlements/stats', manager));
    expect(stats.total).toBe(1);
    expect(stats.perpetual).toBe(1);
    expect(stats.idle).toBe(1);
  });

  it('adjusts the seat count outside a purchase and records why', async () => {
    const license = await data<{ id: string }>(
      await post('entitlements', {
        kind: 'perpetual',
        softwareProductId: fixture.productId,
        name: 'Sketch',
        licensingModel: 'perUser',
        seatCount: 2,
      }),
    );
    // Seats bought without an order are added the way manual stock-in adds
    // quantity: a number and a reason, not an edit of the field.
    const added = await post(`entitlements/${license.id}/adjust-seats`, {
      quantity: 3,
      notes: 'Bought two more from the reseller',
    });
    expect(added.status).toBe(200);
    expect((await data<{ seatCount: number }>(added)).seatCount).toBe(5);

    await post(`entitlements/${license.id}/assign-seats`, {
      seats: [{ holderId: fixture.personId }],
    });
    // Seats in use are the floor; reclaim them first.
    const tooFar = await post(`entitlements/${license.id}/adjust-seats`, {
      quantity: -5,
    });
    expect(tooFar.status).toBe(422);
    const removed = await post(`entitlements/${license.id}/adjust-seats`, {
      quantity: -2,
    });
    expect((await data<{ seatCount: number }>(removed)).seatCount).toBe(3);
    // A change of nothing is not a change.
    expect(
      (await post(`entitlements/${license.id}/adjust-seats`, { quantity: 0 }))
        .status,
    ).toBe(400);

    const events = await data<
      { event?: { type: string; payload: Record<string, unknown> } }[]
    >(
      await app.request(
        `/api/itam/entitlements/${license.id}/history?kind=events`,
        manager,
      ),
    );
    expect(
      events
        .map((entry) => entry.event)
        .filter((event) => event?.type.startsWith('seats'))
        .map((event) => [event?.type, event?.payload.quantity]),
    ).toEqual([
      ['seatsRemoved', 2],
      ['seatsAdded', 3],
    ]);
    expect(
      events.find((entry) => entry.event?.type === 'seatsAdded')?.event?.payload
        .notes,
    ).toBe('Bought two more from the reseller');

    // An entitlement that counts no seats has nothing to adjust.
    const site = await data<{ id: string }>(
      await post('entitlements', {
        kind: 'perpetual',
        softwareProductId: fixture.productId,
        name: 'Sketch site',
        licensingModel: 'site',
      }),
    );
    expect(
      (await post(`entitlements/${site.id}/adjust-seats`, { quantity: 1 }))
        .status,
    ).toBe(422);
  });

  it('lists both kinds together and filters by kind', async () => {
    // Seats are required unless the entitlement is unlimited by nature.
    const noSeats = await post('entitlements', {
      kind: 'perpetual',
      softwareProductId: fixture.productId,
      name: 'Figma Perpetual',
      licensingModel: 'perUser',
    });
    expect(noSeats.status).toBe(400);
    const site = await data<{ id: string; seatCount: unknown }>(
      await post('entitlements', {
        kind: 'perpetual',
        softwareProductId: fixture.productId,
        name: 'Site wide',
        licensingModel: 'site',
        seatCount: 10,
      }),
    );
    expect(site.seatCount).toBeNull();
    await app.request(`/api/itam/entitlements/${site.id}`, {
      method: 'DELETE',
      ...manager,
    });
    await post('entitlements', {
      kind: 'perpetual',
      softwareProductId: fixture.productId,
      name: 'Figma Perpetual',
      licensingModel: 'perUser',
      seatCount: 5,
    });
    const missingBilling = await post('entitlements', {
      kind: 'subscription',
      softwareProductId: fixture.productId,
      name: 'Figma Org',
      expiryDate: '2027-03-01',
    });
    expect(missingBilling.status).toBe(400);
    await post('entitlements', {
      kind: 'subscription',
      softwareProductId: fixture.productId,
      name: 'Figma Org',
      licensingModel: 'perUser',
      billingModel: 'perSeat',
      seatCount: 3,
      billingCycle: 'month',
      unitPrice: 45,
      expiryDate: '2027-03-01',
    });
    const all = await data<
      { kind: string; name: string; complianceStatus: string }[]
    >(await app.request('/api/itam/entitlements?sort=name', manager));
    expect(all.map((row) => [row.kind, row.name])).toEqual([
      ['subscription', 'Figma Org'],
      ['perpetual', 'Figma Perpetual'],
    ]);
    // Nothing assigned yet, so both read as idle.
    expect(all.map((row) => row.complianceStatus)).toEqual(['idle', 'idle']);
    const onlySubscriptions = await data<{ kind: string }[]>(
      await app.request(
        '/api/itam/entitlements?filter[kind]=subscription',
        manager,
      ),
    );
    expect(onlySubscriptions.map((row) => row.kind)).toEqual(['subscription']);
    const searched = await data<{ name: string }[]>(
      await app.request('/api/itam/entitlements?q=Perpetual', manager),
    );
    expect(searched.map((row) => row.name)).toEqual(['Figma Perpetual']);
    expect((await app.request('/api/itam/entitlements')).status).toBe(401);
  });

  it('manages subscription seats', async () => {
    const created = await post('entitlements', {
      kind: 'subscription',
      softwareProductId: fixture.productId,
      name: 'Figma Org',
      licensingModel: 'perUser',
      billingModel: 'perSeat',
      seatCount: 3,
      billingCycle: 'month',
      unitPrice: 45,
      expiryDate: '2027-03-01',
    });
    expect(created.status).toBe(201);
    const subscription = await data<{
      id: string;
      annualCost: number;
      autoRenew: boolean;
    }>(created);
    expect(Number(subscription.annualCost)).toBe(1620);
    // A subscription renews unless told otherwise.
    expect(subscription.autoRenew).toBe(true);

    // A seat names a person, an account or both, never neither.
    const nobody = await post(`entitlements/${subscription.id}/assign-seats`, {
      seats: [{ productKey: 'SUB-KEY' }],
    });
    expect(nobody.status).toBe(400);
    const assigned = await post(
      `entitlements/${subscription.id}/assign-seats`,
      {
        seats: [
          { holderId: fixture.personId, account: 'LiNa@Example.com' },
          // A subscription that activates by key keeps the seat's own key.
          { account: 'guest@example.com', productKey: 'SUB-KEY' },
        ],
      },
    );
    expect(assigned.status).toBe(200);
    expect(
      (await data<{ assignedCount: number }>(assigned)).assignedCount,
    ).toBe(2);
    const seats = await data<{
      seats: { id: string; account: string; holderId: string | null }[];
    }>(
      await app.request(
        `/api/itam/entitlements/${subscription.id}/seats`,
        manager,
      ),
    );
    expect(seats.seats.map((seat) => seat.account).sort()).toEqual([
      'guest@example.com',
      'lina@example.com',
    ]);
    const guest = seats.seats.find(
      (seat) => seat.account === 'guest@example.com',
    )!;
    const seatKey = await post(`entitlements/${subscription.id}/reveal-key`, {
      seatId: guest.id,
    });
    expect((await data<{ productKey: string }>(seatKey)).productKey).toBe(
      'SUB-KEY',
    );
    // Without an account the person is the seat, and holds it once.
    const again = await post(`entitlements/${subscription.id}/assign-seats`, {
      seats: [{ holderId: fixture.personId }],
    });
    expect(again.status).toBe(422);

    // Usage is not tracked: there is no import to feed a last-used date.
    const usage = await post(`entitlements/${subscription.id}/import-usage`, {
      rows: [{ account: 'lina@example.com', lastUsedAt: '2026-09-01' }],
    });
    expect(usage.status).toBe(404);

    // Bills are not recorded: the cost is the estimate, the spend is finance's.
    const bill = await post(`entitlements/${subscription.id}/bills`, {
      periodStart: '2026-08-01',
      periodEnd: '2026-08-31',
      amount: 135,
    });
    expect(bill.status).toBe(404);

    const stats = await data<{
      total: number;
      subscription: number;
      annualSpend: number | null;
    }>(await app.request('/api/itam/entitlements/stats', manager));
    expect(stats.total).toBe(1);
    expect(stats.subscription).toBe(1);
    expect(stats.annualSpend).toBe(1620);

    const holdings = await data<{
      entitlementSeats: { account: string }[];
    }>(
      await app.request(
        `/api/itam/master/people/${fixture.personId}/holdings`,
        manager,
      ),
    );
    expect(holdings.entitlementSeats).toHaveLength(1);
    expect(holdings.entitlementSeats[0]?.account).toBe('lina@example.com');
  });

  it('computes annual cost from the one price and the billing cycle', () => {
    // Per seat: every seat bought, held or not.
    expect(
      annualCost({
        billingModel: 'perSeat',
        billingCycle: 'month',
        unitPrice: 10,
        seatCount: 5,
      }),
    ).toBe(600);
    // Flat: the price is the whole cycle, whatever the seat cap.
    expect(
      annualCost({
        billingModel: 'flat',
        billingCycle: 'quarter',
        unitPrice: 250,
        seatCount: 40,
      }),
    ).toBe(1000);
    expect(
      annualCost({
        billingModel: 'flat',
        billingCycle: 'year',
        unitPrice: null,
        seatCount: null,
      }),
    ).toBeNull();
  });

  it('licenses a subscription per device as well as per user (2026-10-28)', async () => {
    const subscription = (values: Record<string, unknown>) =>
      post('entitlements', {
        kind: 'subscription',
        softwareProductId: fixture.productId,
        name: 'Endpoint protection',
        billingModel: 'perSeat',
        seatCount: 3,
        billingCycle: 'year',
        unitPrice: 30,
        expiryDate: '2027-03-01',
        ...values,
      });
    // Both kinds state how they are licensed.
    const unlicensed = await subscription({});
    expect(unlicensed.status).toBe(400);
    // A site or free subscription counts no seats, so it is not billed per
    // seat.
    const siteBilledPerSeat = await subscription({ licensingModel: 'site' });
    expect(siteBilledPerSeat.status).toBe(400);

    const created = await subscription({ licensingModel: 'perDevice' });
    expect(created.status).toBe(201);
    const { id } = await data<{ id: string }>(created);
    // Its seats go to devices, never to people, and carry no account.
    const toPerson = await post(`entitlements/${id}/assign-seats`, {
      seats: [
        { holderType: 'person', holderId: fixture.personId, account: 'a@b.c' },
      ],
    });
    expect(toPerson.status).toBe(400);
    const toDevice = await post(`entitlements/${id}/assign-seats`, {
      seats: [{ holderId: fixture.deviceId, account: 'ignored@example.com' }],
    });
    expect(toDevice.status).toBe(200);
    const { seats } = await data<{
      seats: { holderType: string; holderId: string; account: string | null }[];
    }>(await app.request(`/api/itam/entitlements/${id}/seats`, manager));
    expect(seats).toEqual([
      expect.objectContaining({
        holderType: 'device',
        holderId: fixture.deviceId,
        account: null,
      }),
    ]);
    // A device holds a seat once.
    const again = await post(`entitlements/${id}/assign-seats`, {
      seats: [{ holderId: fixture.deviceId }],
    });
    expect(again.status).toBe(422);
  });

  it('rolls a renewing subscription forward and lets a stopped one end', async () => {
    const renewing = await data<{ id: string }>(
      await post('entitlements', {
        kind: 'subscription',
        softwareProductId: fixture.productId,
        name: 'Monthly',
        licensingModel: 'perUser',
        billingModel: 'perSeat',
        seatCount: 2,
        billingCycle: 'month',
        unitPrice: 20,
        expiryDate: '2026-01-31',
      }),
    );
    const stopped = await data<{ id: string }>(
      await post('entitlements', {
        kind: 'subscription',
        softwareProductId: fixture.productId,
        name: 'Stopped',
        licensingModel: 'perUser',
        billingModel: 'perSeat',
        seatCount: 2,
        billingCycle: 'year',
        unitPrice: 200,
        expiryDate: '2026-01-31',
        autoRenew: false,
      }),
    );
    expect(
      (
        await post(`entitlements/${stopped.id}/assign-seats`, {
          seats: [{ holderId: fixture.personId, account: 'a@example.com' }],
        })
      ).status,
    ).toBe(200);

    const service = app.container.resolve(entitlementServiceToken);
    expect(
      await service.advanceRenewals(new Date('2026-04-10T08:00:00Z')),
    ).toBe(1);
    const record = async (id: string) =>
      data<{ expiryDate: string }>(
        await app.request(`/api/itam/entitlements/${id}`, manager),
      );
    // Whole cycles from the day it renews on: Jan 31 → Apr 30.
    expect((await record(renewing.id)).expiryDate.slice(0, 10)).toBe(
      '2026-04-30',
    );
    // Not renewing: the date is its end, and it stays.
    expect((await record(stopped.id)).expiryDate.slice(0, 10)).toBe(
      '2026-01-31',
    );
    const events = await data<
      { event?: { type: string; payload: Record<string, unknown> } }[]
    >(
      await app.request(
        `/api/itam/entitlements/${renewing.id}/history?kind=events`,
        manager,
      ),
    );
    expect(
      events.find((entry) => entry.event?.type === 'renewalAdvanced')?.event
        ?.payload,
    ).toEqual({ from: '2026-01-31', to: '2026-04-30' });

    // The stopped one has ended and still holds a seat to take back.
    const ended = await data<{ id: string }[]>(
      await app.request(
        `/api/itam/entitlements?${new URLSearchParams({
          'filter[view]': 'ended',
        }).toString()}`,
        manager,
      ),
    );
    expect(ended.map((row) => row.id)).toEqual([stopped.id]);
  });

  it('computes the next renewal date by whole cycles', () => {
    expect(nextRenewalDate('2026-01-31', 'month', '2026-02-01')).toBe(
      '2026-02-28',
    );
    expect(nextRenewalDate('2026-01-31', 'quarter', '2026-05-01')).toBe(
      '2026-07-31',
    );
    expect(nextRenewalDate('2025-06-30', 'year', '2026-07-01')).toBe(
      '2027-06-30',
    );
    // Not yet due: unchanged.
    expect(nextRenewalDate('2026-12-31', 'month', '2026-06-01')).toBe(
      '2026-12-31',
    );
  });

  it('lets a flat-priced subscription cap its seats', async () => {
    const created = await post('entitlements', {
      kind: 'subscription',
      name: 'Bundle',
      softwareProductId: fixture.productId,
      licensingModel: 'perUser',
      billingModel: 'flat',
      billingCycle: 'year',
      unitPrice: 400000,
      seatCount: 1,
      expiryDate: '2027-03-01',
    });
    expect(created.status).toBe(201);
    const bundle = await data<{
      id: string;
      seatCount: number;
      annualCost: number;
    }>(created);
    expect(bundle.seatCount).toBe(1);
    expect(Number(bundle.annualCost)).toBe(400000);
    const seat = (account: string) =>
      post(`entitlements/${bundle.id}/assign-seats`, {
        seats: [{ holderId: fixture.personId, account }],
      });
    expect((await seat('a@example.com')).status).toBe(200);
    // The cap holds like a per-seat count does.
    expect((await seat('b@example.com')).status).toBe(422);

    const uncapped = await data<{ seatCount: number | null }>(
      await post('entitlements', {
        kind: 'subscription',
        name: 'Uncapped',
        softwareProductId: fixture.productId,
        licensingModel: 'perUser',
        billingModel: 'flat',
        billingCycle: 'year',
        unitPrice: 1200,
        expiryDate: '2027-03-01',
      }),
    );
    expect(uncapped.seatCount).toBeNull();
  });
});
