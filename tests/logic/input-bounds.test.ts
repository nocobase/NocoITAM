// @vitest-environment node
import { beforeEach, afterEach, expect, it } from 'vitest';
import { runRecordTool } from '../../server/routes/itam/ai-records.js';
import { unrestricted } from '../../server/providers/itam/authz-filter.js';
import { settingsServiceToken } from '../../server/providers/itam/settings.js';
import { settingsRoutes } from '../../server/routes/itam/settings.js';
import { deviceRoutes } from '../../server/routes/itam/devices.js';
import { stockRoutes } from '../../server/routes/itam/stock.js';
import { entitlementRoutes } from '../../server/routes/itam/entitlements.js';
import { purchaseOrderRoutes } from '../../server/routes/itam/purchase-orders.js';
import {
  parseListOptions,
  type ItamContext,
} from '../../server/routes/itam/http.js';
import { createTestApp, json, type TestApp } from '../support/test-app.js';

let app: TestApp;
const admin = { user: 'mia', role: 'manager' as const };
beforeEach(async () => {
  app = await createTestApp();
  for (const routes of [
    settingsRoutes,
    deviceRoutes,
    stockRoutes,
    entitlementRoutes,
    purchaseOrderRoutes,
  ])
    await app.mount(routes);
});
afterEach(() => app.destroy());
const put = (key: string, value: unknown) =>
  app.request('/api/itam/settings/' + key, {
    ...json(value),
    method: 'PUT',
    ...admin,
  });
it('rejects invalid patches across all documents and preserves nested siblings', async () => {
  for (const [key, value, path] of [
    ['general', { currency: ' ' }, 'currency'],
    ['general', { timeZone: 'Not/AZone' }, 'timeZone'],
    ['general', { aiLanguage: 'x' }, 'aiLanguage'],
    ['general', { dateFormat: false }, 'dateFormat'],
    ['thresholds', { idleSeatRatio: 7 }, 'idleSeatRatio'],
    ['thresholds', { warrantyDays: -5 }, 'warrantyDays'],
    ['thresholds', { idleDays: 3651 }, 'idleDays'],
    ['thresholds', { auditDays: 1.5 }, 'auditDays'],
    ['deviceSync', { staleDays: 0 }, 'staleDays'],
    ['deviceSync', { recentDays: 3651 }, 'recentDays'],
    ['deviceSync', { ignorePersonal: 'false' }, 'ignorePersonal'],
    ['numbering', { device: { width: 13 } }, 'device.width'],
    ['numbering', { device: { start: 0 } }, 'device.start'],
    ['ai', { businessNotes: 3 }, 'businessNotes'],
  ] as const) {
    const response = await put(key, value);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ issues: [{ path }] });
  }
  expect((await put('general', { other: true })).status).toBe(400);
  expect((await put('numbering', { device: { prefix: 'NEW-' } })).status).toBe(
    200,
  );
  expect(
    await (await put('numbering', { device: { width: 12 } })).json(),
  ).toMatchObject({
    data: { device: { prefix: 'NEW-', width: 12, start: 1 } },
  });
  expect(
    (await put('deviceSync', { recentDays: 1, staleDays: 3650 })).status,
  ).toBe(200);
  expect(
    (
      await put('thresholds', {
        idleDays: 0,
        warrantyDays: 3650,
        idleSeatRatio: 1,
      })
    ).status,
  ).toBe(200);
});
it('reads legacy rows safely and lets an administrator repair them', async () => {
  const settings = app.container.resolve(settingsServiceToken);
  await settings.set('general', { currency: 'EUR' });
  await app.db.database
    .query()
    .updateTable('itamSettings')
    .set({ value: { currency: 'EUR', timeZone: 'Not/AZone' } })
    .where('key', '=', 'general')
    .execute();
  const read = async () =>
    (await app.request('/api/itam/settings', admin)).json();
  expect(await read()).toMatchObject({
    meta: { fallbackFields: ['general.timeZone'] },
  });
  expect((await settings.all()).general).toMatchObject({
    currency: 'EUR',
    timeZone: 'Asia/Shanghai',
  });
  await expect(
    settings.set('general', { timeZone: 'Not/AZone' }),
  ).rejects.toThrow();
  expect(
    await (await put('general', { timeZone: 'UTC' })).json(),
  ).toMatchObject({ data: { currency: 'EUR', timeZone: 'UTC' } });
  expect(await read()).toMatchObject({ meta: { fallbackFields: [] } });
});
it('rejects malformed purchase lines before loading the order', async () => {
  for (const body of ['', '{', '[]']) {
    const response = await app.request('/api/itam/purchase-orders/id/lines', {
      ...admin,
      method: 'PUT',
      body,
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ field: 'body' });
  }
});
it('bounds list parameters and treats filter keys as data', async () => {
  const list = (q: string) => app.request('/api/itam/devices?' + q, admin);
  expect(await (await list('page=2.9&pageSize=999')).json()).toMatchObject({
    page: 2,
    pageSize: 200,
  });
  expect(await (await list('page=-2&pageSize=1.8')).json()).toMatchObject({
    page: 1,
    pageSize: 1,
  });
  const many = Array(10001).fill('a');
  for (const [q, field] of [
    ['page=10000000', 'page'],
    ['ids=' + many.join(','), 'ids'],
    ['filter=' + JSON.stringify({ id: many }), 'filter.id'],
    ['filter[id]=a&'.repeat(10001), 'filter.id'],
  ]) {
    const response = await list(q);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ field });
  }
  const { filter } = parseListOptions({
    req: { url: 'http://localhost/?filter[__proto__]=x' },
  } as ItamContext);
  expect(Object.getPrototypeOf(filter!)).toBeNull();
});
it('bounds prices, stock, seats and receipt serials', async () => {
  for (const [path, body, field] of [
    [
      'devices',
      { modelId: 'm', locationId: 'l', purchasePrice: -1 },
      'purchasePrice',
    ],
    [
      'stock',
      {
        kind: 'accessory',
        modelId: 'm',
        locationId: 'l',
        name: 'Mouse',
        totalQuantity: 1000001,
      },
      'totalQuantity',
    ],
    [
      'entitlements',
      {
        kind: 'subscription',
        name: 'S',
        softwareProductId: 'p',
        seatCount: 1000001,
      },
      'seatCount',
    ],
    [
      'purchase-orders/id/receive',
      { lineId: 'l', quantity: 1, serialNos: Array(10001).fill('s') },
      'serialNos',
    ],
    [
      'purchase-orders/id/receive',
      { lineId: 'l', quantity: 1, extra: { unitPrice: -1 } },
      'extra.unitPrice',
    ],
  ] as const) {
    const response = await app.request('/api/itam/' + path, {
      ...json(body),
      ...admin,
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ issues: [{ path: field }] });
  }
});
it('blocks price overrides in both receipt paths before writing', async () => {
  const receipt = { lineId: 'l', quantity: 1, extra: { unitPrice: 1 } };
  for (const [path, body] of [
    ['receive', receipt],
    ['receive-batch', { receipts: [receipt] }],
  ] as const) {
    const response = await app.request('/api/itam/purchase-orders/id/' + path, {
      ...json(body),
      user: 'nia',
      role: 'noCost',
    });
    expect(response.status).toBe(403);
    expect(await response.text()).toContain('extra.unitPrice');
  }
});

it('refuses a hidden line price when the assistant executes a receipt', async () => {
  const decide = async (collection: string, action: string) => ({
    ...unrestricted(collection, action),
    fieldAccess: { input: '*' as const, output: ['id', 'quantity'] },
  });
  await expect(
    runRecordTool(
      app.container,
      { actorId: 'nia', decide, may: decide },
      'itam_receive_purchase_line',
      {
        title: 'Receive subscription',
        orderId: 'order',
        lineId: 'line',
        quantity: 1,
        extra: { unitPrice: 9 },
      },
    ),
  ).rejects.toThrow(/extra.unitPrice/);
});
