// @vitest-environment node
import { overlappingWrites } from '../support/overlapping-writes.js';
import { approvalServiceToken } from '../../server/providers/itam/approvals.js';
import { databaseManagerToken } from '@nocobase/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  maintenanceServiceToken,
  numberingServiceToken,
  procurementServiceToken,
} from '../../server/providers/index.js';
import { purchaseHistory } from '../../server/providers/itam/purchase-history.js';
import { approverDirectoryToken } from '../../server/providers/itam/approvers.js';
import {
  getRecord,
  readerFor,
} from '../../server/providers/itam-agents/reads.js';
import { unrestricted } from '../../server/providers/itam/authz-filter.js';
import { approvalRoutes } from '../../server/routes/itam/approvals.js';
import { deviceRoutes } from '../../server/routes/itam/devices.js';
import { entitlementRoutes } from '../../server/routes/itam/entitlements.js';
import { masterDataRoutes } from '../../server/routes/itam/master-data.js';
import { purchaseOrderRoutes } from '../../server/routes/itam/purchase-orders.js';
import { stockRoutes } from '../../server/routes/itam/stock.js';
import { workbenchRoutes } from '../../server/routes/itam/workbench.js';
import { createTestApp, json, type TestApp } from '../support/test-app.js';

const manager = { user: 'mia', role: 'manager' as const };
const approver = { user: 'ann', role: 'manager' as const };

interface Fixture {
  readonly vendorId: string;
  readonly departmentId: string;
  readonly locationId: string;
  readonly modelId: string;
  readonly accessoryModelId: string;
  readonly productId: string;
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
  const mouse = await create('master/categories', {
    name: 'Test Mouse',
    appliesTo: 'accessory',
  });
  const software = await create('master/categories', {
    name: 'Design',
    appliesTo: 'entitlement',
  });
  return {
    vendorId: await create('master/vendors', {
      name: 'Reseller',
      types: ['equipment'],
    }),
    // An order states the department it is for and the vendor it goes to.
    departmentId: await create('master/departments', { name: 'R&D' }),
    locationId: await create('master/locations', {
      name: 'HQ',
      type: 'company',
    }),
    modelId: await create('master/models', {
      name: 'MacBook Pro 14',
      categoryId: laptop,
      manufacturerId,
    }),
    accessoryModelId: await create('master/models', {
      name: 'MX Master',
      categoryId: mouse,
      manufacturerId,
    }),
    productId: await create('master/softwareProducts', {
      name: 'Test Figma',
      categoryId: software,
      deliveryMethod: 'saas',
    }),
  };
}

describe('procurement', () => {
  let app: TestApp;
  let fixture: Fixture;
  const post = (
    path: string,
    body: Record<string, unknown> = {},
    who = manager,
  ) => app.request(`/api/itam/${path}`, { ...json(body), ...who });
  const data = async <T = Record<string, unknown>>(
    response: Response,
  ): Promise<T> => ((await response.json()) as { data: T }).data;

  beforeEach(async () => {
    app = await createTestApp({ seeds: true });
    for (const routes of [
      masterDataRoutes,
      deviceRoutes,
      stockRoutes,
      entitlementRoutes,
      purchaseOrderRoutes,
      approvalRoutes,
      workbenchRoutes,
    ]) {
      await app.mount(routes);
    }
    fixture = await seedFixture(app);
  });

  afterEach(async () => {
    await app.destroy();
  });

  it('allocates distinct numbers on concurrent first use', async () => {
    const numbers = app.container.resolve(numberingServiceToken);
    const create = async () => {
      const response = await post('purchase-orders', {
        reason: 'newHire',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
      });
      expect(response.status).toBe(201);
      return (await data<{ orderNo: string }>(response)).orderNo;
    };
    const values = await Promise.all([create(), create(), create()]);
    expect(new Set(values).size).toBe(3);
    const [fourth] = await Promise.all([create(), numbers.rewind()]);
    expect(values).not.toContain(fourth);
    expect([...values, fourth]).not.toContain(await create());
  });

  const draftOrder = async () => {
    const { id } = await data<{ id: string }>(
      await post('purchase-orders', {
        reason: 'newHire',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
      }),
    );
    const path = `purchase-orders/${id}`;
    const line = {
      itemType: 'accessory',
      modelId: fixture.accessoryModelId,
      quantity: 4,
      unitPrice: 10,
    };
    const replace = (lines: unknown[]) =>
      app.request(`/api/itam/${path}/lines`, {
        ...json({ lines }),
        method: 'PUT',
        ...manager,
      });
    expect((await replace([line, { ...line, quantity: 1 }])).status).toBe(200);
    return { id, path, line, replace };
  };

  // Hold the committed draft visible while the warehouse writes the final
  // state. The stale editor must wait before reading the order, not just
  // before writing the line. SQLite already serializes these transactions.
  it.runIf(process.env.NOCOBASE_TEST_DB_DIALECT === 'postgres')(
    'rechecks draft status after a concurrent receipt commits',
    async () => {
      const { id, path, line, replace } = await draftOrder();
      const lines = async () =>
        data<{ id: string; quantity: number; receivedQuantity: number }[]>(
          await app.request('/api/itam/' + path + '/lines', manager),
        );
      const [first, last] = await lines();
      let edit: Promise<Response> | undefined;
      await app.db.database.transaction(async (tx) => {
        await tx.query
          .updateTable('purchaseOrders')
          .set({ status: 'partiallyReceived' })
          .where('id', '=', id)
          .execute();
        await tx.query
          .updateTable('purchaseOrderLines')
          .set({ receivedQuantity: 3 })
          .where('id', '=', first!.id)
          .execute();
        edit = replace([
          { ...line, id: first!.id, quantity: 1 },
          { ...line, id: last!.id, quantity: 1 },
        ]);
        // Synchronize on the database wait, independent of request timing.
        const client = await tx.client<{
          raw(sql: string): Promise<{ rows: unknown[] }>;
        }>();
        await vi.waitFor(async () => {
          const blocked = await client.raw(
            'select 1 from pg_locks where not granted and pg_backend_pid() = any(pg_blocking_pids(pid))',
          );
          expect(blocked.rows.length).toBeGreaterThan(0);
        });
      });
      expect((await edit!).status).toBe(422);
      expect((await lines())[0]).toMatchObject({
        quantity: 4,
        receivedQuantity: 3,
      });
    },
  );

  const pendingOrder = async () => {
    const { id, path, line, replace } = await draftOrder();
    expect((await post(path + '/submit', { approverId: 'ann' })).status).toBe(
      200,
    );
    return { id, path, line, replace };
  };

  it('commits a concurrent approval decision only once', async () => {
    const { id } = await pendingOrder();
    const approvals = app.container.resolve(approvalServiceToken);
    const [pending] = await approvals.forSubject('purchaseOrder', id);
    const decide = () =>
      app.db.database.transaction((tx) =>
        approvals.decide(
          String(pending!.id),
          'approved',
          undefined,
          { actorId: 'ann' },
          tx,
        ),
      );
    const results = await Promise.allSettled([decide(), decide()]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { rule: 'NOT_PENDING' },
    });
  });

  it('settles only one concurrent withdrawal, cancellation or decision', async () => {
    const { path } = await pendingOrder();
    const responses = await Promise.all([
      post(path + '/cancel', { reason: 'No longer needed' }),
      post(path + '/withdraw'),
      post(path + '/decide', { decision: 'approved' }, approver),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 422, 422]);
    for (const r of responses)
      if (!r.ok) expect(await r.json()).toMatchObject({ rule: 'NOT_PENDING' });
  });

  const ordered = async () => {
    const order = await pendingOrder();
    const { path } = order;
    expect(
      (
        await post(
          path + '/decide',
          { decision: 'approved', comment: 'ok' },
          approver,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await post(path + '/order', {
          orderedAt: '2026-09-13',
          expectedAt: '2026-09-20',
        })
      ).status,
    ).toBe(200);
    const lines = async () =>
      data<{ id: string; quantity: number; receivedQuantity: number }[]>(
        await app.request('/api/itam/' + path + '/lines', manager),
      );
    const [first, last] = await lines();
    const receipt = (lineId: string, quantity: number) => ({
      lineId,
      quantity,
      locationId: fixture.locationId,
    });
    const receive = (quantity: number) =>
      post(path + '/receive', receipt(first!.id, quantity));
    expect((await receive(1)).status).toBe(200);
    return {
      ...order,
      lines,
      first: first!,
      last: last!,
      receive,
      batch: (id: string, qty: number) =>
        post(path + '/receive-batch', { receipts: [receipt(id, qty)] }),
    };
  };

  it('receives concurrent batches in opposite order into the same stock and license', async () => {
    const { id: stockItemId } = await data<{ id: string }>(
      await post('stock', {
        kind: 'accessory',
        name: 'Mouse',
        modelId: fixture.accessoryModelId,
        locationId: fixture.locationId,
        totalQuantity: 1,
      }),
    );
    const { id: entitlementId } = await data<{ id: string }>(
      await post('entitlements', {
        kind: 'perpetual',
        name: 'Editor',
        softwareProductId: fixture.productId,
        licensingModel: 'perUser',
        seatCount: 1,
      }),
    );
    const prepare = async (reverse: boolean) => {
      const { path, line, replace } = await draftOrder();
      expect(
        (
          await replace([
            { ...line, quantity: 1 },
            {
              itemType: 'perpetual',
              softwareProductId: fixture.productId,
              quantity: 1,
              unitPrice: 15,
            },
          ])
        ).status,
      ).toBe(200);
      expect((await post(path + '/submit', { approverId: 'ann' })).status).toBe(
        200,
      );
      expect(
        (await post(path + '/decide', { decision: 'approved' }, approver))
          .status,
      ).toBe(200);
      expect(
        (
          await post(path + '/order', {
            orderedAt: '2026-09-13',
            expectedAt: '2026-09-20',
          })
        ).status,
      ).toBe(200);
      const [item, license] = await data<{ id: string }[]>(
        await app.request('/api/itam/' + path + '/lines', manager),
      );
      const receipts = [
        { lineId: item!.id, quantity: 1, stockItemId },
        { lineId: license!.id, quantity: 1, entitlementId },
      ];
      return () =>
        post(path + '/receive-batch', {
          receipts: reverse ? receipts.reverse() : receipts,
        });
    };
    const first = await prepare(false);
    const second = await prepare(true);
    const responses = await Promise.all([first(), second()]);
    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    const query = app.db.database.query();
    expect(
      await query
        .selectFrom('stockItems')
        .select('totalQuantity')
        .where('id', '=', stockItemId)
        .executeTakeFirst(),
    ).toEqual({ totalQuantity: 3 });
    expect(
      await query
        .selectFrom('entitlements')
        .select('seatCount')
        .where('id', '=', entitlementId)
        .executeTakeFirst(),
    ).toEqual({ seatCount: 3 });
  });

  it('rejects concurrent over-receipt by hand and by batch', async () => {
    const { first, lines, receive, batch } = await ordered();
    const responses = await Promise.all([receive(2), batch(first.id, 2)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 422]);
    expect((await lines())[0]?.receivedQuantity).toBe(3);
    expect(
      await app.db.database
        .query()
        .selectFrom('stockItems')
        .select('id')
        .execute(),
    ).toHaveLength(2);
  });

  it('settles concurrent final lines and rejects concurrent edits to ordered lines', async () => {
    const { first, last, line, replace, receive, batch, lines, path } =
      await ordered();
    const [results, edit] = await Promise.all([
      overlappingWrites(
        app,
        'purchase_receipts',
        () => receive(3),
        () => batch(last.id, 1),
      ),
      replace([{ ...line, id: first.id, quantity: 1 }]),
    ]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(edit.status).toBe(422);
    for (const item of await lines())
      expect(item.receivedQuantity).toBe(item.quantity);
    expect(
      await data(await app.request('/api/itam/' + path, manager)),
    ).toMatchObject({ status: 'completed' });
  });

  it('shows the approver range to readers and lets only the settings change it', async () => {
    const path = '/api/itam/purchase-orders/lifecycle/approvers';
    const range = await app.request(path, manager);
    expect(range.status).toBe(200);
    expect(
      ((await range.json()) as { data: { anyone: boolean } }).data.anyone,
    ).toBe(true);
    const body = JSON.stringify({
      anyone: true,
      roles: [],
      users: [],
      revision: 0,
      requestId: 'r1',
    });
    const put = (who?: { user: string; role: 'employee' | 'manager' }) =>
      app.request(path, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body,
        ...(who ?? {}),
      });
    expect((await put()).status).toBe(401);
    expect((await put({ user: 'eve', role: 'employee' })).status).toBe(403);
    expect((await put(manager)).status).toBe(200);
  });

  // Root deletes past the state a record is in (2026-10-30): a received
  // order is stopped only while what it brought in is still on the books,
  // and a device it brought in goes first, taking its receipt with it.
  it('lets root delete a received order once what it brought in is gone', async () => {
    const root = { user: 'rob', role: 'root' as const };
    const order = await data<{ id: string }>(
      await post('purchase-orders', {
        reason: 'newHire',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
      }),
    );
    await app.request(`/api/itam/purchase-orders/${order.id}/lines`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lines: [
          {
            itemType: 'device',
            modelId: fixture.modelId,
            quantity: 1,
            unitPrice: 14800,
          },
        ],
      }),
      ...manager,
    });
    const reader = readerFor(app.container, manager.user);
    const details = async (outside: boolean) =>
      getRecord(
        {
          ...reader,
          scope: {
            ...reader.scope,
            may: async (name: string) => {
              const grant = unrestricted(name, 'read');
              if (name !== 'purchaseOrderLines') return grant;
              return {
                ...grant,
                fieldAccess: {
                  input: '*' as const,
                  output: ['id', 'purchaseOrderId', 'quantity'],
                },
                scope: outside
                  ? ({
                      kind: 'filter',
                      version: 1,
                      collection: grant.collection,
                      root: {
                        kind: 'condition',
                        path: ['id'],
                        operator: '$eq',
                        value: 'outside',
                      },
                    } as const)
                  : (true as const),
              };
            },
          },
        },
        'purchaseOrders',
        order.id,
      );
    expect((await details(false)).related).toEqual({
      lines: [{ id: expect.any(String), quantity: 1 }],
    });
    expect((await details(true)).related).toEqual({ lines: [] });
    await post(`purchase-orders/${order.id}/submit`, { approverId: 'ann' });
    await post(
      `purchase-orders/${order.id}/decide`,
      { decision: 'approved', comment: 'ok' },
      approver,
    );
    await post(`purchase-orders/${order.id}/order`, {
      orderedAt: '2026-09-13',
      expectedAt: '2026-09-20',
    });
    const [line] = await data<{ id: string }[]>(
      await app.request(`/api/itam/purchase-orders/${order.id}/lines`, manager),
    );
    expect(
      (
        await post(`purchase-orders/${order.id}/receive`, {
          lineId: line!.id,
          quantity: 1,
          locationId: fixture.locationId,
          serialNos: ['ROOT1'],
        })
      ).status,
    ).toBe(200);
    const impact = (who: typeof manager | typeof root, path: string) =>
      app
        .request(`/api/itam/${path}/delete-impact`, who)
        .then((response) => data<Record<string, unknown>>(response));
    const remove = (who: typeof manager | typeof root, path: string) =>
      app.request(`/api/itam/${path}`, { method: 'DELETE', ...who });

    // An asset manager is held to the order's state, as before.
    expect((await remove(manager, `purchase-orders/${order.id}`)).status).toBe(
      409,
    );
    // Root is stopped by the device the order brought in, and only by it.
    expect(await impact(root, `purchase-orders/${order.id}`)).toMatchObject({
      level: 'blocked',
      references: [{ collection: 'devices', count: 1 }],
    });
    expect((await remove(root, `purchase-orders/${order.id}`)).status).toBe(
      409,
    );
    const [device] = await data<{ id: string }[]>(
      await app.request(
        `/api/itam/devices?filter[purchaseOrderId]=${order.id}`,
        manager,
      ),
    );
    // The device came in on the order: its receipt goes with it.
    expect(await impact(root, `devices/${device!.id}`)).toMatchObject({
      level: 'warn',
      references: [],
      parts: expect.arrayContaining([
        expect.objectContaining({ collection: 'purchaseOrders' }),
      ]),
    });
    expect((await remove(root, `devices/${device!.id}`)).status).toBe(200);
    expect(await impact(root, `purchase-orders/${order.id}`)).toMatchObject({
      level: 'warn',
      references: [],
      parts: expect.arrayContaining([
        expect.objectContaining({ collection: 'purchaseOrderLines', count: 1 }),
        expect.objectContaining({ collection: 'approvals' }),
      ]),
    });
    // An AI review of it waiting in 收件箱 goes with it.
    await app.container
      .resolve(databaseManagerToken)
      .query()
      .insertInto('itamAgentRuns')
      .values({
        id: 'run-review',
        agent: 'approvalReview',
        trigger: 'manual',
        status: 'done',
        subjectType: 'purchaseOrders',
        subjectId: order.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
    expect((await remove(root, `purchase-orders/${order.id}`)).status).toBe(
      200,
    );
    const query = app.container.resolve(databaseManagerToken).query();
    for (const table of [
      'purchaseOrderLines',
      'purchaseReceipts',
      'approvals',
      'itamAgentRuns',
    ] as const)
      expect(
        await query
          .selectFrom(table)
          .select('id')
          .where(
            table === 'approvals' || table === 'itamAgentRuns'
              ? 'subjectId'
              : 'purchaseOrderId',
            '=',
            order.id,
          )
          .execute(),
      ).toEqual([]);
  });

  // A submitter asks someone else while somebody else may approve, and
  // still may ask themselves when nobody else can (2026-10-30).
  it('refuses the submitter as approver only while someone else may approve', async () => {
    const directory = app.container.resolve(approverDirectoryToken);
    let others = true;
    directory.othersMayApprove = async () => others;
    const order = await data<{ id: string }>(
      await post('purchase-orders', {
        reason: 'newHire',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
      }),
    );
    await app.request(`/api/itam/purchase-orders/${order.id}/lines`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lines: [{ itemType: 'device', modelId: fixture.modelId, quantity: 1 }],
      }),
      ...manager,
    });
    const own = await post(`purchase-orders/${order.id}/submit`, {
      approverId: 'mia',
    });
    expect(own.status).toBe(422);
    expect(await own.json()).toMatchObject({ rule: 'SELF_APPROVAL' });
    others = false;
    expect(
      (await post(`purchase-orders/${order.id}/submit`, { approverId: 'mia' }))
        .status,
    ).toBe(200);
  });

  it('runs request → approval → order → receipt → stock-in, generating records', async () => {
    const created = await post('purchase-orders', {
      reason: 'newHire',
      vendorId: fixture.vendorId,
      departmentId: fixture.departmentId,
      description: 'Onboarding',
    });
    expect(created.status).toBe(201);
    const order = await data<{ id: string; orderNo: string; status: string }>(
      created,
    );
    expect(order.orderNo).toBe('PO-000001');
    expect(order.status).toBe('draft');

    const noLines = await post(`purchase-orders/${order.id}/submit`, {
      approverId: 'ann',
    });
    expect(noLines.status).toBe(422);

    const lines = await app.request(
      `/api/itam/purchase-orders/${order.id}/lines`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          lines: [
            {
              itemType: 'device',
              modelId: fixture.modelId,
              quantity: 2,
              unitPrice: 14800,
            },
            {
              itemType: 'accessory',
              modelId: fixture.accessoryModelId,
              quantity: 3,
              unitPrice: 499,
            },
            {
              itemType: 'perpetual',
              softwareProductId: fixture.productId,
              quantity: 5,
              unitPrice: 100,
            },
          ],
        }),
        ...manager,
      },
    );
    expect(lines.status).toBe(200);
    expect((await data<unknown[]>(lines)).length).toBe(3);
    const withTotal = await data<{ estimatedTotal: unknown }>(
      await app.request(`/api/itam/purchase-orders/${order.id}`, manager),
    );
    expect(Number(withTotal.estimatedTotal)).toBe(
      2 * 14800 + 3 * 499 + 5 * 100,
    );

    // An approver must be named.
    expect((await post(`purchase-orders/${order.id}/submit`)).status).toBe(400);

    // The submitter names who should approve, and only they see it queued.
    const submitted = await post(`purchase-orders/${order.id}/submit`, {
      approverId: 'ann',
    });
    expect((await data<{ status: string }>(submitted)).status).toBe(
      'pendingApproval',
    );

    // Only the person it was addressed to decides it.
    const byOther = await post(`purchase-orders/${order.id}/decide`, {
      decision: 'approved',
    });
    expect(byOther.status).toBe(422);

    const queue = await data<{ subjectId: string }[]>(
      await app.request('/api/itam/approvals/pending', approver),
    );
    expect(queue.map((entry) => entry.subjectId)).toContain(order.id);
    for (const role of [
      'manager',
      'support',
      'noCost',
      'limitedDetails',
      'noRelated',
      'outsideRelated',
    ] as const) {
      const base = '/api/itam/purchase-orders/' + order.id;
      const trail = await app.request(base + '/approvals', {
        user: 'ann',
        role,
      });
      const rows = await data<Record<string, unknown>[]>(trail);
      const history = await (
        await app.request(base + '/history', { user: 'ann', role })
      ).text();
      if (role === 'noRelated' || role === 'outsideRelated') {
        expect(rows).toEqual([]);
        expect(history).toContain('approvalRequested');
        expect(history).not.toContain('approvalId');
        expect(history).not.toContain('"amount"');
      } else {
        const full = role === 'manager' || role === 'support';
        expect('amount' in rows[0]).toBe(full);
        expect(history.includes('"amount"')).toBe(full);
        for (const path of ['approvals', 'approvals/pending']) {
          const listed = await data<Record<string, unknown>[]>(
            await app.request('/api/itam/' + path, { user: 'ann', role }),
          );
          expect('amount' in listed[0]).toBe(full);
        }
      }
    }
    // Someone else who may approve is not the one being asked.
    const otherQueue = await data<{ subjectId: string }[]>(
      await app.request('/api/itam/approvals/pending', {
        user: 'mo',
        role: 'manager' as const,
      }),
    );
    expect(otherQueue.map((entry) => entry.subjectId)).not.toContain(order.id);
    // The person asked is told there is something waiting for them.
    expect(
      app.notifications.map((entry) => ({
        to: entry.to.id,
        title: entry.content.title,
      })),
    ).toContainEqual({
      to: 'ann',
      // The notifier resolves a named message; a container without i18n —
      // this one — keeps the key, which is what makes the assertion stable
      // in either language.
      title: expect.stringContaining('notifications.approvalRequested'),
    });
    const approved = await post(
      `purchase-orders/${order.id}/decide`,
      { decision: 'approved', comment: 'ok' },
      approver,
    );
    // ...and the requester hears the answer.
    expect(
      app.notifications.map((entry) => ({
        to: entry.to.id,
        title: entry.content.title,
      })),
    ).toContainEqual({
      to: 'mia',
      title: expect.stringContaining('Approved'),
    });
    expect((await data<{ status: string }>(approved)).status).toBe('approved');

    const ordered = await post(`purchase-orders/${order.id}/order`, {
      orderedAt: '2026-09-13',
      expectedAt: '2026-09-20',
    });
    expect((await data<{ status: string }>(ordered)).status).toBe('ordered');
    // Past the expected date and nothing received: not a 需要关注 rule any
    // more (2026-10-05) — the order is a 待验收到货 to-do already, and its
    // card and summary strip say 到货逾期 N 天.
    const overdue = await app.container
      .resolve(maintenanceServiceToken)
      .reminderCounts();
    expect(overdue.map((entry) => entry.kind)).not.toContain('purchaseOverdue');

    const lineRows = await data<{ id: string; itemType: string }[]>(
      await app.request(`/api/itam/purchase-orders/${order.id}/lines`, manager),
    );
    const deviceLine = lineRows.find((line) => line.itemType === 'device')!;
    const accessoryLine = lineRows.find(
      (line) => line.itemType === 'accessory',
    )!;
    const licenseLine = lineRows.find((line) => line.itemType === 'perpetual')!;

    const overReceipt = await post(`purchase-orders/${order.id}/receive`, {
      lineId: deviceLine.id,
      quantity: 3,
      locationId: fixture.locationId,
      serialNos: ['A', 'B', 'C'],
    });
    expect(overReceipt.status).toBe(422);
    // The receipt answers its own questions and nothing else: `extra` is
    // laid over what the order settled, so a status or price is refused.
    const rewritten = await post(`purchase-orders/${order.id}/receive`, {
      lineId: deviceLine.id,
      quantity: 1,
      locationId: fixture.locationId,
      serialNos: ['X'],
      extra: { status: 'retired', purchasePrice: 1 },
    });
    expect(rewritten.status).toBe(400);
    const receivedDevices = await post(`purchase-orders/${order.id}/receive`, {
      lineId: deviceLine.id,
      quantity: 2,
      locationId: fixture.locationId,
      serialNos: ['C02X1', 'C02X2'],
    });
    expect(receivedDevices.status).toBe(200);
    expect((await data<{ status: string }>(receivedDevices)).status).toBe(
      'partiallyReceived',
    );

    const pending = await app.request(
      `/api/itam/devices?filter[purchaseOrderId]=${order.id}`,
      manager,
    );
    const arrivedDevices = (
      (await pending.json()) as {
        data: {
          id: string;
          status: string;
          serialNo: string;
          purchasePrice: unknown;
        }[];
      }
    ).data;
    expect(arrivedDevices).toHaveLength(2);
    // Vendor, price and date are the order's: not editable on the device.
    const repriced = await app.request(
      `/api/itam/devices/${arrivedDevices[0]!.id}`,
      { ...json({ purchasePrice: 1 }), method: 'PATCH', ...manager },
    );
    expect(repriced.status).toBe(400);
    // Receiving is the check: what arrived is in stock, with no second step.
    expect(arrivedDevices.every((device) => device.status === 'inStock')).toBe(
      true,
    );
    expect(Number(arrivedDevices[0]!.purchasePrice)).toBe(14800);

    const receivedStock = await post(`purchase-orders/${order.id}/receive`, {
      lineId: accessoryLine.id,
      quantity: 3,
      locationId: fixture.locationId,
    });
    expect(receivedStock.status).toBe(200);
    const stock = (
      (await (
        await app.request('/api/itam/stock?filter[kind]=accessory', manager)
      ).json()) as {
        data: { id: string; totalQuantity: number }[];
      }
    ).data;
    expect(stock).toHaveLength(1);
    expect(stock[0]!.totalQuantity).toBe(3);

    const receivedLicense = await post(`purchase-orders/${order.id}/receive`, {
      lineId: licenseLine.id,
      quantity: 5,
      extra: { maintenanceExpiryDate: '2027-09-01' },
    });
    expect(receivedLicense.status).toBe(200);
    const completed = await data<{ status: string; estimatedTotal: unknown }>(
      receivedLicense,
    );
    expect(completed.status).toBe('completed');
    // One amount, from the lines: what was paid is finance's record, not the
    // register's (the actual total went on 2026-09-26).
    expect(Number(completed.estimatedTotal)).toBe(
      2 * 14800 + 3 * 499 + 5 * 100,
    );
    // Every move went through the order's lifecycle (2026-10-19): created,
    // submitted, decided, placed, received in part and then in full, each
    // at the next version, with the notifications they owed sent.
    const log = await app.db.database
      .query()
      .selectFrom('lifecycleTransitions')
      .select(['transition', 'version'])
      .where('lifecycle', '=', 'purchaseOrders')
      .where('recordId', '=', order.id)
      .orderBy('id', 'asc')
      .execute<{ transition: string; version: number }>();
    expect(log.map((entry) => entry.transition)).toEqual([
      '$create',
      'submit',
      'approve',
      'order',
      'receivePartly',
      'complete',
    ]);
    expect(log.map((entry) => Number(entry.version))).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    const effects = await app.db.database
      .query()
      .selectFrom('lifecycleEffectRuns')
      .select(['effect', 'status'])
      .where('recordId', '=', order.id)
      .execute<{ effect: string; status: string }>();
    expect(effects.map((run) => [run.effect, run.status])).toEqual([
      ['purchaseOrders.notifyApprover', 'succeeded'],
      ['purchaseOrders.notifyDecision', 'succeeded'],
    ]);
    const licenses = (
      (await (await app.request('/api/itam/entitlements', manager)).json()) as {
        data: { id: string; seatCount: number }[];
      }
    ).data;
    expect(licenses[0]!.seatCount).toBe(5);
    for (const [path, quantity, price] of [
      [`entitlements/${licenses[0]!.id}`, 5, 100],
      [`stock/${stock[0]!.id}`, 3, 499],
    ] as const) {
      const url = `/api/itam/${path}/purchases`;
      const purchases = await data<Record<string, unknown>[]>(
        await app.request(url, manager),
      );
      expect(purchases).toHaveLength(1);
      const { unitPrice, ...receipt } = purchases[0]!;
      expect(receipt).toMatchObject({ quantity, purchaseOrderId: order.id });
      expect(Number(unitPrice)).toBe(price);
      const restricted = await app.request(url, {
        user: 'nia',
        role: 'noCost',
      });
      expect(restricted.status).toBe(200);
      expect(await data(restricted)).toEqual([receipt]);
      expect((await app.request(url)).status).toBe(401);
      expect(
        (await app.request(url, { user: 'eve', role: 'employee' })).status,
      ).toBe(403);
    }

    // A further order adds seats to the same entitlement instead of
    // creating another record.
    const topUp = await data<{ id: string }>(
      await post('purchase-orders', {
        reason: 'other',
        description: 'Two more seats',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
      }),
    );
    await app.request(`/api/itam/purchase-orders/${topUp.id}/lines`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lines: [
          {
            itemType: 'perpetual',
            softwareProductId: fixture.productId,
            quantity: 2,
            unitPrice: 120,
          },
        ],
      }),
      ...manager,
    });
    await post(`purchase-orders/${topUp.id}/submit`, { approverId: 'ann' });
    await post(
      `purchase-orders/${topUp.id}/decide`,
      { decision: 'approved' },
      approver,
    );
    await post(`purchase-orders/${topUp.id}/order`, {
      orderedAt: '2026-09-13',
      expectedAt: '2026-09-20',
    });
    const topUpLine = (
      await data<{ id: string }[]>(
        await app.request(
          `/api/itam/purchase-orders/${topUp.id}/lines`,
          manager,
        ),
      )
    )[0]!;
    const wrongProduct = await post(`purchase-orders/${topUp.id}/receive`, {
      lineId: topUpLine.id,
      quantity: 2,
      entitlementId: 'missing',
    });
    expect(wrongProduct.status).toBe(400);
    const added = await post(`purchase-orders/${topUp.id}/receive`, {
      lineId: topUpLine.id,
      quantity: 2,
      entitlementId: licenses[0]!.id,
    });
    expect(added.status).toBe(200);
    const grown = await data<{ seatCount: number }>(
      await app.request(`/api/itam/entitlements/${licenses[0]!.id}`, manager),
    );
    expect(grown.seatCount).toBe(7);
    expect(
      await data<unknown[]>(
        await app.request(
          `/api/itam/entitlements/${licenses[0]!.id}/purchases`,
          manager,
        ),
      ),
    ).toHaveLength(2);

    // The original line is readable but the top-up is outside the line scope.
    const scoped = await purchaseHistory(
      app.db.database,
      'entitlement',
      licenses[0]!.id,
      {
        ...unrestricted('purchaseOrderLines', 'read'),
        scope: {
          kind: 'filter',
          version: 1,
          collection: 'main.purchaseOrderLines',
          root: {
            kind: 'group',
            logic: 'and',
            items: [
              {
                kind: 'condition',
                path: ['id'],
                operator: '$eq',
                value: licenseLine.id,
              },
            ],
          },
        },
      },
    );
    expect(scoped).toHaveLength(2);
    expect(
      Number(scoped.find((row) => row.purchaseOrderId === order.id)?.unitPrice),
    ).toBe(100);
    expect(
      scoped.find((row) => row.purchaseOrderId === topUp.id),
    ).not.toHaveProperty('unitPrice');

    const generated = await data<{
      generated: { type: string; kind?: string }[];
    }>(
      await app.request(
        `/api/itam/purchase-orders/${order.id}/receipts`,
        manager,
      ),
    );
    expect(generated.generated.map((record) => record.type).sort()).toEqual([
      'device',
      'device',
      'entitlement',
      'stockItem',
    ]);
    // An entitlement says its kind, as stock does (2026-10-30).
    expect(
      generated.generated.find((record) => record.type === 'entitlement')?.kind,
    ).toBeTruthy();

    const inStock = (
      (await (
        await app.request(
          `/api/itam/devices?filter[purchaseOrderId]=${order.id}`,
          manager,
        )
      ).json()) as { data: { status: string }[] }
    ).data;
    expect(inStock.every((device) => device.status === 'inStock')).toBe(true);

    const blocked = await app.request(`/api/itam/purchase-orders/${order.id}`, {
      method: 'DELETE',
      ...manager,
    });
    expect(blocked.status).toBe(409);

    // The vendor named on an order cannot be deleted while the order exists.
    const vendorImpact = (await (
      await app.request(
        `/api/itam/master/vendors/${fixture.vendorId}/delete-impact`,
        manager,
      )
    ).json()) as {
      data: { level: string; references: { collection: string }[] };
    };
    expect(vendorImpact.data.level).toBe('blocked');
    expect(
      vendorImpact.data.references.map((entry) => entry.collection),
    ).toContain('purchaseOrders');
  });

  it('rejects an ineligible owner on creation and transfer but allows unchanged owners', async () => {
    const header = {
      reason: 'other',
      vendorId: fixture.vendorId,
      departmentId: fixture.departmentId,
    };
    const directory = app.container.resolve(approverDirectoryToken);
    directory.canOwnPurchaseOrder = async (id) => id === 'ann';
    expect(
      (await post('purchase-orders', { ...header, ownerId: 'member' })).status,
    ).toBe(422);
    const order = await data<{ id: string }>(
      await post('purchase-orders', { ...header, ownerId: 'ann' }),
    );
    directory.canOwnPurchaseOrder = async () => false;
    const patch = (ownerId: string) =>
      app.request('/api/itam/purchase-orders/' + order.id, {
        ...json({ ownerId, description: 'Changed' }),
        method: 'PATCH',
        ...manager,
      });
    expect((await patch('member')).status).toBe(422);
    expect(await data(await patch('ann'))).toMatchObject({
      ownerId: 'ann',
      description: 'Changed',
    });
  });

  it('rolls back a whole line replacement when one id is unknown, deleted or foreign', async () => {
    const draft = async () =>
      (
        await data<{ id: string }>(
          await post('purchase-orders', {
            reason: 'other',
            vendorId: fixture.vendorId,
            departmentId: fixture.departmentId,
          }),
        )
      ).id;
    const id = await draft(),
      other = await draft();
    const base = '/api/itam/purchase-orders/' + id;
    const line = {
      itemType: 'device',
      modelId: fixture.modelId,
      quantity: 1,
      unitPrice: 20,
    };
    const put = (order: string, lines: unknown[]) =>
      app.request('/api/itam/purchase-orders/' + order + '/lines', {
        ...json({ lines }),
        method: 'PUT',
        ...manager,
      });
    const [first, deleted] = await data<{ id: string }[]>(
      await put(id, [line, line]),
    );
    const [foreign] = await data<{ id: string }[]>(await put(other, [line]));
    const saved = await data(
      await put(id, [{ ...line, id: first!.id, quantity: 2 }, line]),
    );
    expect(saved).toMatchObject([
      { id: first!.id, quantity: 2 },
      { quantity: 1 },
    ]);
    const read = async (path: string) =>
      data(await app.request(base + path, manager));
    const before = await Promise.all(['', '/lines', '/history'].map(read));
    for (const bad of ['unknown', deleted!.id, foreign!.id]) {
      const response = await put(id, [
        { ...line, id: first!.id, quantity: 5 },
        line,
        { ...line, id: bad },
      ]);
      expect(response.status).toBe(404);
      expect(await Promise.all(['', '/lines', '/history'].map(read))).toEqual(
        before,
      );
    }
  });

  it('keeps a line field the caller cannot read out of their write', async () => {
    const order = await data<{ id: string }>(
      await post('purchase-orders', {
        reason: 'stockReplenishment',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
      }),
    );
    const procurement = app.container.resolve(procurementServiceToken);
    const orderConditions = unrestricted('purchaseOrders', 'update');
    await procurement.setLines(
      order.id,
      [
        {
          itemType: 'device',
          modelId: fixture.modelId,
          quantity: 1,
          unitPrice: 9000,
        },
      ],
      { actorId: 'mia' },
      orderConditions,
    );
    const [line] = await procurement.lines(order.id);
    expect(Number(line?.unitPrice)).toBe(9000);

    // A role without cost access reads every line field but the price.
    const blind = {
      ...unrestricted('purchaseOrderLines', 'read'),
      allFields: false,
      fieldAccess: {
        input: '*' as const,
        output: [
          'id',
          'purchaseOrderId',
          'itemType',
          'modelId',
          'softwareProductId',
          'description',
          'quantity',
          'receivedQuantity',
          'sort',
          'createdAt',
          'updatedAt',
        ],
      },
    };
    // Stating a price they cannot see is refused...
    await expect(
      procurement.setLines(
        order.id,
        [
          {
            id: String(line?.id),
            itemType: 'device',
            modelId: fixture.modelId,
            quantity: 2,
            unitPrice: 1,
          },
        ],
        { actorId: 'mia' },
        orderConditions,
        blind,
      ),
    ).rejects.toThrow(/unitPrice/);
    // ...and the null their client sends in its place leaves the price alone.
    await procurement.setLines(
      order.id,
      [
        {
          id: String(line?.id),
          itemType: 'device',
          modelId: fixture.modelId,
          quantity: 2,
          unitPrice: null,
        },
      ],
      { actorId: 'mia' },
      orderConditions,
      blind,
    );
    const [kept] = await procurement.lines(order.id);
    expect(Number(kept?.quantity)).toBe(2);
    expect(Number(kept?.unitPrice)).toBe(9000);
    const totals = await data<{ estimatedTotal: unknown }>(
      await app.request(`/api/itam/purchase-orders/${order.id}`, manager),
    );
    expect(Number(totals.estimatedTotal)).toBe(18000);
  });

  it('leaves the unit price out of the lines for a reader without cost access', async () => {
    const noCost = { user: 'nia', role: 'noCost' as const };
    const put = (orderId: string, lines: unknown[], who: typeof manager) =>
      app.request(`/api/itam/purchase-orders/${orderId}/lines`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lines }),
        ...who,
      });
    const order = await data<{ id: string }>(
      await post('purchase-orders', {
        reason: 'stockReplenishment',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
      }),
    );
    await put(
      order.id,
      [
        {
          itemType: 'device',
          modelId: fixture.modelId,
          quantity: 2,
          unitPrice: 9000,
        },
      ],
      manager,
    );

    const [priced] = await data<Record<string, unknown>[]>(
      await app.request(`/api/itam/purchase-orders/${order.id}/lines`, manager),
    );
    expect(Number(priced?.unitPrice)).toBe(9000);

    const blind = await app.request(
      `/api/itam/purchase-orders/${order.id}/lines`,
      noCost,
    );
    expect(blind.status).toBe(200);
    const [line] = await data<Record<string, unknown>[]>(blind);
    expect(line).not.toHaveProperty('unitPrice');
    expect(line?.id).toBe(priced?.id);
    expect(Number(line?.quantity)).toBe(2);
    expect(line?.modelId).toBe(fixture.modelId);

    // What saving the lines answers with is narrowed the same way.
    const own = await data<{ id: string }>(
      await post(
        'purchase-orders',
        {
          reason: 'stockReplenishment',
          vendorId: fixture.vendorId,
          departmentId: fixture.departmentId,
        },
        noCost,
      ),
    );
    const saved = await put(
      own.id,
      [{ itemType: 'device', modelId: fixture.modelId, quantity: 1 }],
      noCost,
    );
    expect(saved.status).toBe(200);
    const [written] = await data<Record<string, unknown>[]>(saved);
    expect(written).not.toHaveProperty('unitPrice');
    expect(written?.id).toEqual(expect.any(String));
  });

  /**
   * Anybody may hand an open order over — the one write the owner rule does
   * not cover. Handing a request over is not editing what it asks for, and an
   * order whose 负责人 had left was stuck: only its owner or its creator could
   * touch it, and both were usually the person who had gone. Every other
   * field stays the owner's, and a closed order keeps the 负责人 it had.
   */
  it('lets anybody hand an open order over, and nothing else', async () => {
    const order = await data<{ id: string }>(
      await post('purchase-orders', {
        reason: 'other',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
      }),
    );
    await app.request(`/api/itam/purchase-orders/${order.id}/lines`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lines: [{ itemType: 'device', modelId: fixture.modelId, quantity: 1 }],
      }),
      ...manager,
    });
    await post(`purchase-orders/${order.id}/submit`, { approverId: 'ann' });
    const patch = (body: Record<string, unknown>) =>
      app.request(`/api/itam/purchase-orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        ...approver,
      });

    app.container.resolve(approverDirectoryToken).canOwnPurchaseOrder = async (
      id,
    ) => id === 'ann';
    expect((await patch({ ownerId: 'member' })).status).toBe(422);
    // Waiting for a decision, and not Ann's: she may still hand it over…
    const handed = await patch({ ownerId: 'ann' });
    expect(handed.status).toBe(200);
    expect((await data<{ ownerId: string }>(handed)).ownerId).toBe('ann');
    // The new owner passes the lifecycle guard but did not request approval.
    const withdrawal = await post(
      `purchase-orders/${order.id}/withdraw`,
      {},
      approver,
    );
    expect(withdrawal.status).toBe(422);
    expect(await withdrawal.json()).toMatchObject({ rule: 'NOT_REQUESTER' });
    // …but a write that touches anything else is an edit, and an edit of a
    // request waiting for a decision is refused whoever makes it.
    expect((await patch({ ownerId: 'mia', description: 'x' })).status).toBe(
      422,
    );

    // A closed order keeps the 负责人 it had: that is history now.
    await post(
      `purchase-orders/${order.id}/decide`,
      { decision: 'approved', comment: 'ok' },
      approver,
    );
    await post(`purchase-orders/${order.id}/cancel`, { reason: 'not needed' });
    expect((await patch({ ownerId: 'mia' })).status).toBe(422);
  });

  it('supports withdraw, reject and cancel', async () => {
    const order = await data<{ id: string }>(
      await post('purchase-orders', {
        reason: 'other',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
      }),
    );
    await app.request(`/api/itam/purchase-orders/${order.id}/lines`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lines: [{ itemType: 'device', modelId: fixture.modelId, quantity: 1 }],
      }),
      ...manager,
    });
    // Editing belongs to the side that raised it, the same rule as asking:
    // the approver holds `update` too.
    const rewritten = await app.request(
      `/api/itam/purchase-orders/${order.id}`,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ description: 'Not yours to change' }),
        ...approver,
      },
    );
    expect(rewritten.status).toBe(422);
    // Asking belongs to the side that asked: the approver holds `submit`
    // too, and may not file someone else's request.
    const filed = await post(
      `purchase-orders/${order.id}/submit`,
      { approverId: 'ann' },
      approver,
    );
    expect(filed.status).toBe(422);
    await post(`purchase-orders/${order.id}/submit`, { approverId: 'ann' });
    // Withdrawing belongs to the side that asked: the approver holds
    // `submit` too, and must decide rather than take it off their desk.
    const stolen = await post(
      `purchase-orders/${order.id}/withdraw`,
      {},
      approver,
    );
    expect(stolen.status).toBe(422);
    const withdrawn = await post(`purchase-orders/${order.id}/withdraw`);
    expect((await data<{ status: string }>(withdrawn)).status).toBe('draft');
    await post(`purchase-orders/${order.id}/submit`, { approverId: 'ann' });
    const rejected = await post(
      `purchase-orders/${order.id}/decide`,
      { decision: 'rejected', comment: 'too expensive' },
      approver,
    );
    expect((await data<{ status: string }>(rejected)).status).toBe('rejected');
    // A rejected order is fixed and asked again, not called off: nothing is
    // waiting on it, so there is nothing to cancel.
    const calledOff = await post(`purchase-orders/${order.id}/cancel`, {
      reason: 'never mind',
    });
    expect(calledOff.status).toBe(422);
    // A line's type is its model's kind: a keyboard is not ordered as a
    // device, which would be approved and then refused on arrival.
    const mismatched = await app.request(
      `/api/itam/purchase-orders/${order.id}/lines`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          lines: [
            {
              itemType: 'device',
              modelId: fixture.accessoryModelId,
              quantity: 1,
            },
          ],
        }),
        ...manager,
      },
    );
    expect(mismatched.status).toBe(400);
    // A rejected order is editable again, and changing its lines needs no
    // reason: nothing has been approved on it.
    const fixed = await app.request(
      `/api/itam/purchase-orders/${order.id}/lines`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          lines: [
            {
              itemType: 'accessory',
              modelId: fixture.accessoryModelId,
              quantity: 1,
            },
          ],
        }),
        ...manager,
      },
    );
    expect(fixed.status).toBe(200);
    const resubmitted = await post(`purchase-orders/${order.id}/submit`, {
      approverId: 'ann',
    });
    expect((await data<{ status: string }>(resubmitted)).status).toBe(
      'pendingApproval',
    );
    const cancelled = await post(`purchase-orders/${order.id}/cancel`, {
      reason: 'not needed',
    });
    expect((await data<{ status: string }>(cancelled)).status).toBe(
      'cancelled',
    );
    const approvals = await data<{ status: string }[]>(
      await app.request(
        `/api/itam/purchase-orders/${order.id}/approvals`,
        manager,
      ),
    );
    expect(approvals.map((entry) => entry.status).sort()).toEqual([
      'rejected',
      'withdrawn',
      'withdrawn',
    ]);
  });

  it('lists 我的 as what waits on the reader or what they own, and marks what waits on them', async () => {
    const order = await data<{ id: string }>(
      await post('purchase-orders', {
        reason: 'newHire',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
      }),
    );
    await app.request(`/api/itam/purchase-orders/${order.id}/lines`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lines: [{ itemType: 'device', modelId: fixture.modelId, quantity: 1 }],
      }),
      ...manager,
    });
    await post(`purchase-orders/${order.id}/submit`, { approverId: 'ann' });
    const list = async (who: typeof manager, view?: string) =>
      data<{ id: string; awaitingMe: boolean }[]>(
        await app.request(
          `/api/itam/purchase-orders${view ? `?filter[view]=${view}` : ''}`,
          who,
        ),
      );
    // The requester owns it; the approver has it waiting on them.
    expect(await list(manager, 'mine')).toEqual([
      expect.objectContaining({ id: order.id, awaitingMe: false }),
    ]);
    expect(await list(approver, 'mine')).toEqual([
      expect.objectContaining({ id: order.id, awaitingMe: true }),
    ]);
    // Every list marks the rows waiting on its reader.
    expect(
      (await list(approver)).find((row) => row.id === order.id)?.awaitingMe,
    ).toBe(true);
    expect(
      (await list(manager)).find((row) => row.id === order.id)?.awaitingMe,
    ).toBe(false);
    // 待我审批 alone, as the workbench links to it.
    expect(await list(manager, 'myApproval')).toEqual([]);
    expect((await list(approver, 'myApproval')).map((row) => row.id)).toEqual([
      order.id,
    ]);
  });

  it('counts and lists what waits on an approver, by kind', async () => {
    const order = await data<{ id: string; orderNo: string }>(
      await post('purchase-orders', {
        reason: 'newHire',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
        neededBy: '2026-12-01',
      }),
    );
    await app.request(`/api/itam/purchase-orders/${order.id}/lines`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lines: [{ itemType: 'device', modelId: fixture.modelId, quantity: 1 }],
      }),
      ...manager,
    });
    await post(`purchase-orders/${order.id}/submit`, { approverId: 'ann' });

    const work = async (who: typeof manager, scope = 'mine') =>
      data<
        {
          key: string;
          count: number;
          url: string;
          records: { id: string; title: string; date: string | null }[];
        }[]
      >(await app.request(`/api/itam/workbench/my-work?scope=${scope}`, who));
    const forApprover = await work(approver);
    // One row per kind: a single row counting both would send an approver
    // with disposals waiting to an empty purchase order list.
    expect(
      forApprover.find((item) => item.key === 'pendingPurchaseApprovals'),
    ).toMatchObject({ count: 1, url: '/purchases?view=myApproval' });
    expect(
      forApprover.find((item) => item.key === 'pendingDisposalApprovals'),
    ).toMatchObject({ count: 0, url: '/disposals?view=myApproval' });
    // It waits on the approver it names, not on whoever raised it.
    expect(
      (await work(manager)).find(
        (item) => item.key === 'pendingPurchaseApprovals',
      )?.count,
    ).toBe(0);
    // The team's queue, everybody's default, lists the approval addressed
    // to someone else too, linking to every pending order.
    expect(
      (await work(manager, 'all')).find(
        (item) => item.key === 'pendingPurchaseApprovals',
      ),
    ).toMatchObject({ count: 1, url: '/purchases?status=pendingApproval' });

    // 待验收到货 is the orders this reader raised, by the same rule the
    // service uses for everything the requesting side owns — a purchase
    // order has no 负责人 of its own.
    expect(
      forApprover.find((item) => item.key === 'awaitingReceipt')?.count,
    ).toBe(0);

    // The records come back with the counts: the card lists them straight
    // away rather than waiting to be opened.
    expect(
      forApprover.find((item) => item.key === 'pendingPurchaseApprovals')
        ?.records,
    ).toEqual([
      {
        id: order.id,
        title: order.orderNo,
        date: '2026-12-01',
        url: `/purchases/${order.id}`,
        mine: true,
      },
    ]);
    // In the team's view each approval says whether it waits on the reader
    // (待你审批): the approver's does, the requester's view of it does not.
    const teamRecord = async (who: typeof manager) =>
      (await work(who, 'all')).find(
        (item) => item.key === 'pendingPurchaseApprovals',
      )?.records[0] as { mine?: boolean } | undefined;
    expect((await teamRecord(approver))?.mine).toBe(true);
    expect((await teamRecord(manager))?.mine).toBe(false);

    // The sidebar's number asks for the counts alone: the same counts, no rows.
    const counts = data<{ key: string; count: number; records: unknown[] }[]>(
      await app.request(
        '/api/itam/workbench/my-work?scope=mine&countsOnly=true',
        approver,
      ),
    );
    expect((await counts).map(({ key, count }) => ({ key, count }))).toEqual(
      forApprover.map(({ key, count }) => ({ key, count })),
    );
    expect((await counts).every((item) => item.records.length === 0)).toBe(
      true,
    );
  });

  it('lists an approved order as 待下单 until it is placed', async () => {
    const order = await data<{ id: string; orderNo: string }>(
      await post('purchase-orders', {
        reason: 'newHire',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
        neededBy: '2026-12-01',
      }),
    );
    await app.request(`/api/itam/purchase-orders/${order.id}/lines`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lines: [{ itemType: 'device', modelId: fixture.modelId, quantity: 1 }],
      }),
      ...manager,
    });
    await post(`purchase-orders/${order.id}/submit`, { approverId: 'ann' });
    const card = async (who: typeof manager, key: string, scope = 'mine') =>
      (
        await data<{ key: string; count: number; records: unknown[] }[]>(
          await app.request(`/api/itam/workbench/my-work?scope=${scope}`, who),
        )
      ).find((item) => item.key === key);

    // Waiting for its decision, nothing to place yet.
    expect((await card(manager, 'pendingOrders'))?.count).toBe(0);
    await post(
      `purchase-orders/${order.id}/decide`,
      { decision: 'approved' },
      approver,
    );
    // Approved: the order's own side is to place it — not the approver.
    expect(await card(manager, 'pendingOrders')).toMatchObject({
      count: 1,
      records: [
        {
          id: order.id,
          title: order.orderNo,
          date: '2026-12-01',
          url: `/purchases/${order.id}`,
        },
      ],
    });
    expect((await card(approver, 'pendingOrders'))?.count).toBe(0);
    // The team's view lists it for everybody who may place it.
    expect((await card(approver, 'pendingOrders', 'all'))?.count).toBe(1);

    // Placed: it leaves 待下单 for 待到货入库.
    await post(`purchase-orders/${order.id}/order`, {
      orderedAt: '2026-10-05',
      expectedAt: '2026-10-12',
    });
    expect((await card(manager, 'pendingOrders'))?.count).toBe(0);
    expect((await card(manager, 'awaitingReceipt'))?.count).toBe(1);
  });

  it('lets the requester approve their own order', async () => {
    // A deployment with one Asset Manager has nobody else who may approve,
    // so naming yourself is allowed (2026-09-27).
    const order = await data<{ id: string }>(
      await post('purchase-orders', {
        reason: 'other',
        vendorId: fixture.vendorId,
        departmentId: fixture.departmentId,
      }),
    );
    await app.request(`/api/itam/purchase-orders/${order.id}/lines`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lines: [{ itemType: 'device', modelId: fixture.modelId, quantity: 1 }],
      }),
      ...manager,
    });
    const submitted = await post(`purchase-orders/${order.id}/submit`, {
      approverId: manager.user,
    });
    expect((await data<{ status: string }>(submitted)).status).toBe(
      'pendingApproval',
    );
    // And it reaches their 待我审批: an approval waits on whoever it names,
    // so hiding a self-addressed one left it decidable only from the record
    // page, with the workbench reporting nothing waiting.
    const work = await data<{ key: string; count: number }[]>(
      await app.request('/api/itam/workbench/my-work', manager),
    );
    expect(
      work.find((item) => item.key === 'pendingPurchaseApprovals')?.count,
    ).toBe(1);

    const decided = await post(`purchase-orders/${order.id}/decide`, {
      decision: 'approved',
      comment: 'Only manager here',
    });
    expect((await data<{ status: string }>(decided)).status).toBe('approved');
  });
});
