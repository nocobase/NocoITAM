import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { approvalEngineToken } from '@nocobase/app-plugin-approvals/server/tokens';
import { userAdministrationServiceToken } from '@nocobase/app-plugin-authentication';
import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest, type TestApp } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect, vi } from 'vitest';

import { approvalEnginePortToken } from '../../server/providers/itam/approval-engine.js';
import { createStandaloneServer } from '../../server/standalone.js';
import type { QualityManifest } from '../../server/test-data/quality/seed.js';
import { queuedWrites } from '../support/overlapping-writes.js';

// Purchase orders and disposals are decided by the approvals plugin
// (server/providers/itam/approval-plugin.ts): the real application, its real
// flows in `approvals/`, through ITAM's own routes.
const origin = 'http://127.0.0.1:13999';
const password = 'quality-test-password';
const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  server: { env: { APP_TEST_DATA: 'quality' } },
  config: {
    secrets: { keys: [{ version: 1, key: randomBytes(32).toString('hex') }] },
    ...(!process.env.NOCOBASE_TEST_DB_DIALECT ||
    process.env.NOCOBASE_TEST_DB_DIALECT === 'sqlite'
      ? { database: { connections: { main: { filename: ':memory:' } } } }
      : {}),
    approvals: { dir: path.resolve('approvals') },
    app: { publicOrigin: origin, testDataPassword: password },
    auth: {
      secret: 'test-auth-secret-at-least-32-characters',
      trustedOrigins: [origin, 'http://localhost'],
    },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Row = Record<string, unknown>;

async function fixture(testApp: TestApp) {
  const manifest = JSON.parse(
    await readFile(
      testApp.application.paths.storage('quality/manifest.json'),
      'utf8',
    ),
  ) as QualityManifest;
  const idOf = (key: string) => {
    const found = manifest.identities.find((entry) => entry.key === key);
    if (!found) throw new Error(`No ${key} identity.`);
    return found.id;
  };
  const sessions = new Map<string, Awaited<ReturnType<typeof signIn>>>();
  const post = async (
    key: string,
    url: string,
    body: unknown = {},
    method = 'POST',
  ) => {
    const email = manifest.identities.find((entry) => entry.key === key)?.signIn
      .email;
    const session =
      sessions.get(key) ??
      (await signIn(testApp, { email: email ?? '', password }));
    sessions.set(key, session);
    const response = await session.fetch(url, {
      method,
      headers: {
        'content-type': 'application/json',
        Origin: origin,
        'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
      },
      body: JSON.stringify(body),
    });
    return {
      status: response.status,
      body: (await response.json()) as Row & { error?: Row; data?: Row },
    };
  };
  const connection = testApp.application.container
    .resolve(databaseManagerToken)
    .connection();
  const rows = (table: string) =>
    connection.query.selectFrom(table).selectAll().execute<Row>();
  const draftOf = async (table: string, key: string) => {
    const found = (await rows(table)).find(
      (row) => row.ownerId === idOf(key) && row.status === 'draft',
    );
    if (!found) throw new Error(`No draft in ${table} for ${key}.`);
    return String(found.id);
  };
  const statusOf = async (table: string, id: string) =>
    (await rows(table)).find((row) => row.id === id)?.status;
  const numberOf = async (id: string) => {
    const found = [
      ...(await rows('purchaseOrders')),
      ...(await rows('disposals')),
    ].find((row) => row.id === id);
    return String(found?.orderNo ?? found?.disposalNo);
  };
  // In the order they were made: a query without one has none on PostgreSQL.
  const inOrder = async (table: string) =>
    (await rows(table)).sort((a, b) => Number(a.id) - Number(b.id));
  const documentsOf = async (id: string) => {
    const number = await numberOf(id);
    return (await inOrder('approvalFlowDocuments'))
      .filter((row) => row.refKey === number)
      .map((row) => row.status);
  };
  return {
    connection,
    idOf,
    post,
    rows,
    inOrder,
    draftOf,
    statusOf,
    numberOf,
    documentsOf,
  };
}

test('a root-only administrator can create and take over purchase orders', async ({
  testApp,
}) => {
  const f = await fixture(testApp);
  const ownerId = f.idOf('administrator');
  const id = await f.draftOf('purchaseOrders', 'support');
  const draft = (await f.rows('purchaseOrders')).find((row) => row.id === id)!;
  const url = '/itam/purchase-orders';
  expect(
    await f.post('administrator', url, {
      reason: 'other',
      vendorId: draft.vendorId,
      departmentId: draft.departmentId,
      ownerId,
    }),
  ).toMatchObject({ status: 201, body: { data: { ownerId } } });
  expect(
    await f.post('administrator', url + '/' + id, { ownerId }, 'PATCH'),
  ).toMatchObject({
    status: 200,
    body: { data: { ownerId } },
  });
}, 60_000);

test('rejects a disabled buyer even when the request claims to be demo data', async ({
  testApp,
}) => {
  const f = await fixture(testApp);
  const ownerId = f.idOf('otherSupport');
  const users = testApp.application.container.resolve(
    userAdministrationServiceToken,
  );
  await users.disable(ownerId);
  try {
    const id = await f.draftOf('purchaseOrders', 'support');
    const draft = (await f.rows('purchaseOrders')).find(
      (row) => row.id === id,
    )!;
    const url = '/itam/purchase-orders';
    const input = { reason: 'other', vendorId: draft.vendorId, ownerId };
    const refused = { status: 422, body: { rule: 'INVALID_PURCHASE_OWNER' } };
    expect(await f.post('support', url, input)).toMatchObject(refused);
    expect(
      await f.post(
        'support',
        url + '?sourceType=demo&skipOwnerCheck=true',
        input,
      ),
    ).toMatchObject(refused);
    expect(
      await f.post('support', url, {
        ...input,
        sourceType: 'demo',
        skipOwnerCheck: true,
      }),
    ).toMatchObject({ status: 400 });
    expect(
      await f.post('support', url + '/' + id, { ownerId }, 'PATCH'),
    ).toMatchObject(refused);
    expect(
      (await f.rows('purchaseOrders')).find((row) => row.id === id)?.ownerId,
    ).toBe(draft.ownerId);
  } finally {
    await users.enable(ownerId);
  }
}, 60_000);

test('decides a disposal in the approvals plugin and tells each person once', async ({
  testApp,
}) => {
  const f = await fixture(testApp);
  const notifier = testApp.application.container.resolve(
    notificationServiceToken,
  );
  const sent = vi.spyOn(notifier, 'send');
  const notified = vi.spyOn(notifier, 'notify');
  const id = await f.draftOf('disposals', 'support');
  const url = `/itam/disposals/${id}`;
  const approverId = f.idOf('manager');

  // The record's own refusal, not the plugin's "hook failed"; nothing stays.
  expect(
    await f.post('otherSupport', `${url}/submit`, { approverId }),
  ).toMatchObject({ status: 422, body: { rule: 'NOT_OWNER' } });
  expect(await f.documentsOf(id)).toEqual([]);

  // Outside the range set for disposals.
  expect(
    await f.post('support', `${url}/submit`, { approverId: f.idOf('member') }),
  ).toMatchObject({ status: 422, body: { rule: 'APPROVER_NOT_IN_RANGE' } });

  expect(
    (await f.post('support', `${url}/submit`, { approverId })).status,
  ).toBe(200);
  expect(await f.statusOf('disposals', id)).toBe('pendingApproval');
  expect(await f.documentsOf(id)).toEqual(['running']);

  expect(
    await f.post('otherManager', `${url}/decide`, { decision: 'approved' }),
  ).toMatchObject({ status: 422, body: { rule: 'NOT_APPROVER' } });

  // The plugin's own endpoint does not get round the record's checks.
  const number = await f.numberOf(id);
  const document = (await f.rows('approvalFlowDocuments')).find(
    (row) => row.refKey === number && row.status === 'running',
  );
  // The number is shown beside the title, which does without it.
  expect(document?.title).not.toContain(number);
  const run = (await f.rows('approvalFlowRuns')).find(
    (row) => row.documentId === document?.id,
  );
  const task = (await f.rows('approvalFlowTasks')).find(
    (row) => row.runId === run?.id,
  );
  expect(
    (
      await f.post(
        'manager',
        `/approvalFlows/tasks/${String(task?.id)}/approve`,
        {
          requestId: randomUUID(),
          revision: run?.revision,
        },
      )
    ).status,
  ).toBe(400);
  expect(await f.documentsOf(id)).toEqual(['running']);

  expect(
    (
      await f.post('manager', `${url}/decide`, {
        decision: 'approved',
        comment: 'Go ahead',
      })
    ).status,
  ).toBe(200);
  // A later request starts after approval and gets the lifecycle refusal.
  expect(await f.post('support', `${url}/withdraw`)).toMatchObject({
    status: 422,
    body: { rule: 'INVALID_STATUS' },
  });
  expect(
    await f.post('manager', `${url}/decide`, { decision: 'approved' }),
  ).toMatchObject({
    status: 422,
    body: { rule: 'INVALID_STATUS' },
  });
  expect(await f.statusOf('disposals', id)).toBe('approved');
  expect(await f.documentsOf(id)).toEqual(['approved']);
  expect(
    (await f.rows('approvals')).filter((row) => row.subjectId === id),
  ).toMatchObject([{ status: 'approved', comment: 'Go ahead' }]);

  await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
  expect(notified).not.toHaveBeenCalled();
}, 60_000);

test('tells the owner once for concurrent approvals without a comment', async ({
  testApp,
}) => {
  const f = await fixture(testApp);
  const id = await f.draftOf('purchaseOrders', 'otherSupport');
  const url = `/itam/purchase-orders/${id}`;
  expect(
    (
      await f.post('otherSupport', `${url}/submit`, {
        approverId: f.idOf('manager'),
      })
    ).status,
  ).toBe(200);
  const approve = () =>
    f.post('manager', `${url}/decide`, { decision: 'approved' });
  // Sign-in and SQLite scheduling can otherwise turn this into two serial
  // requests. Both must see the pending order before either starts its flow.
  const port = testApp.application.container.resolve(approvalEnginePortToken);
  const run = port.run.bind(port);
  let arrived = 0;
  const gate = vi.spyOn(port, 'run').mockImplementation(async (move) => {
    arrived++;
    await vi.waitFor(() => expect(arrived).toBe(2));
    return run(move);
  });
  const results = await Promise.all([approve(), approve()]).finally(() =>
    gate.mockRestore(),
  );
  expect(results.sort((a, b) => a.status - b.status)).toMatchObject([
    { status: 200 },
    { status: 422, body: { rule: 'NOT_PENDING' } },
  ]);
  expect(await f.statusOf('purchaseOrders', id)).toBe('approved');

  // In the inbox itself: the channel refuses a message without a body.
  const number = await f.numberOf(id);
  await vi.waitFor(async () =>
    expect(
      (await f.rows('notificationInAppItems')).filter(
        (row) =>
          row.userId === f.idOf('otherSupport') &&
          String(row.title).startsWith(`Approved: ${number}`),
      ),
    ).toMatchObject([{ body: 'The approver left no comment' }]),
  );
}, 60_000);

test('rejects, asks again, withdraws and cancels a purchase order', async ({
  testApp,
}) => {
  const f = await fixture(testApp);
  const id = await f.draftOf('purchaseOrders', 'support');
  const url = `/itam/purchase-orders/${id}`;
  const submit = async (approver = 'manager') =>
    expect(
      (
        await f.post('support', `${url}/submit`, {
          approverId: f.idOf(approver),
        })
      ).status,
    ).toBe(200);

  await submit();
  // A rejection says why; without a reason nothing moves.
  expect(
    await f.post('manager', `${url}/decide`, {
      decision: 'rejected',
      comment: ' ',
    }),
  ).toMatchObject({ status: 400 });
  expect(await f.statusOf('purchaseOrders', id)).toBe('pendingApproval');
  expect(
    (
      await f.post('manager', `${url}/decide`, {
        decision: 'rejected',
        comment: 'Use the stock first',
      })
    ).status,
  ).toBe(200);
  expect(await f.statusOf('purchaseOrders', id)).toBe('rejected');

  await submit();
  expect(await f.post('otherSupport', `${url}/withdraw`)).toMatchObject({
    status: 422,
    body: { rule: 'NOT_OWNER' },
  });
  // On the plugin's own page a withdrawal would leave the order waiting.
  const number = await f.numberOf(id);
  const running = (await f.rows('approvalFlowDocuments')).find(
    (row) => row.refKey === number && row.status === 'running',
  );
  expect(
    await f.post(
      'support',
      `/approvalFlows/documents/${String(running?.id)}/withdraw`,
      { requestId: randomUUID() },
    ),
  ).toMatchObject({ status: 400 });
  expect(await f.documentsOf(id)).toEqual(['rejected', 'running']);
  expect((await f.post('support', `${url}/withdraw`)).status).toBe(200);
  expect(await f.statusOf('purchaseOrders', id)).toBe('draft');
  expect(await f.documentsOf(id)).toEqual(['rejected', 'withdrawn']);

  // Taken back in the plugin but not ended, as when stopped halfway: the
  // order still waits, and withdrawing it again ends both.
  await submit();
  const halfway = (await f.rows('approvalFlowDocuments')).find(
    (row) => row.refKey === number && row.status === 'running',
  );
  await testApp.application.container.resolve(approvalEngineToken).withdraw({
    documentId: String(halfway?.id),
    actor: { id: f.idOf('support') },
    requestId: randomUUID(),
  });
  expect(await f.statusOf('purchaseOrders', id)).toBe('pendingApproval');
  expect((await f.post('support', `${url}/withdraw`)).status).toBe(200);
  expect(await f.statusOf('purchaseOrders', id)).toBe('draft');

  await submit('otherManager');
  // An earlier decision does not make its author the current approver.
  expect(
    await f.post('manager', `${url}/cancel`, { reason: 'Not needed' }),
  ).toMatchObject({ status: 422, body: { rule: 'NOT_INVOLVED' } });
  expect(await f.statusOf('purchaseOrders', id)).toBe('pendingApproval');
  expect(
    (await f.post('support', `${url}/cancel`, { reason: 'Not needed' })).status,
  ).toBe(200);
  expect(await f.statusOf('purchaseOrders', id)).toBe('cancelled');
  expect(await f.documentsOf(id)).toEqual([
    'rejected',
    'withdrawn',
    'withdrawn',
    'terminated',
  ]);
  expect(
    (await f.rows('approvals'))
      .filter((row) => row.subjectId === id)
      .map((row) => row.status)
      .sort(),
  ).toEqual(['rejected', 'withdrawn', 'withdrawn', 'withdrawn']);
}, 60_000);

test('decides a request asked before the plugin, and returns one an administrator ends', async ({
  testApp,
}) => {
  const f = await fixture(testApp);
  // The tests share one application: whatever the first left it as.
  const id = String(
    (await f.rows('disposals')).find((row) => row.ownerId === f.idOf('support'))
      ?.id,
  );
  const url = `/itam/disposals/${id}`;
  const approverId = f.idOf('manager');
  const requestedById = f.idOf('support');
  // As an earlier release left it: pending, with no document.
  await f.connection.query
    .updateTable('disposals')
    .set({ status: 'pendingApproval' })
    .where('id', '=', id)
    .execute();
  await f.connection.query
    .insertInto('approvals')
    .values({
      id: randomUUID(),
      subjectType: 'disposal',
      subjectId: id,
      title: 'Earlier request',
      status: 'pending',
      requestedById,
      requestedAt: new Date(),
      approverIds: JSON.stringify([approverId]),
    })
    .execute();
  // Left without one where its approver is unknown; opened once otherwise,
  // changing nothing on the record.
  const engine = testApp.application.container.resolve(approvalEnginePortToken);
  const earlier = await f.documentsOf(id);
  await f.connection.query
    .updateTable('approvals')
    .set({ approverIds: JSON.stringify(['nobody']) })
    .where('title', '=', 'Earlier request')
    .execute();
  expect(await engine.adoptExisting()).toMatchObject([{ subjectId: id }]);
  expect(await f.documentsOf(id)).toEqual(earlier);
  await f.connection.query
    .updateTable('approvals')
    .set({ approverIds: JSON.stringify([approverId]) })
    .where('title', '=', 'Earlier request')
    .execute();
  expect(await engine.adoptExisting()).toEqual([]);
  expect(await engine.adoptExisting()).toEqual([]);
  expect(await f.documentsOf(id)).toEqual([...earlier, 'running']);
  expect(await f.statusOf('disposals', id)).toBe('pendingApproval');

  expect(
    (
      await f.post('manager', `${url}/decide`, {
        decision: 'rejected',
        comment: 'Use the stock first',
      })
    ).status,
  ).toBe(200);
  expect(await f.statusOf('disposals', id)).toBe('rejected');
  expect(await f.documentsOf(id)).toEqual([...earlier, 'rejected']);

  expect(
    (await f.post('support', `${url}/submit`, { approverId })).status,
  ).toBe(200);
  const number = await f.numberOf(id);
  const running = (await f.rows('approvalFlowDocuments')).find(
    (row) => row.status === 'running' && row.refKey === number,
  );
  expect(
    (
      await f.post(
        'administrator',
        `/approvalFlows/documents/${String(running?.id)}/terminate`,
        { requestId: randomUUID(), reason: 'Approver is away' },
      )
    ).status,
  ).toBe(200);
  expect(await f.statusOf('disposals', id)).toBe('draft');

  // Deleting the record takes what the plugin kept of it along.
  await testApp.application.container
    .resolve(approvalEnginePortToken)
    .forget(f.connection, [id]);
  await f.connection.query
    .deleteFrom('approvals')
    .where('subjectId', '=', id)
    .execute();
  expect(await f.documentsOf(id)).toEqual([]);
  const documents = new Set(
    (await f.rows('approvalFlowDocuments')).map((row) => row.id),
  );
  const runs = await f.rows('approvalFlowRuns');
  expect(runs.every((row) => documents.has(row.documentId))).toBe(true);
  const runIds = new Set(runs.map((row) => row.id));
  for (const table of ['approvalFlowTasks', 'approvalFlowEvents'])
    expect((await f.rows(table)).every((row) => runIds.has(row.runId))).toBe(
      true,
    );
}, 60_000);

test('brings past approvals into the plugin as they were', async ({
  testApp,
}) => {
  const f = await fixture(testApp);
  const engine = testApp.application.container.resolve(approvalEnginePortToken);
  const subjectId = String((await f.rows('disposals'))[0]?.id);
  const number = await f.numberOf(subjectId);
  const before = await f.documentsOf(subjectId);
  const requestedById = f.idOf('support');
  const manager = f.idOf('manager');
  const past = (
    day: number,
    status: string,
    decidedById: string,
    comment: string | null = null,
  ) => ({
    id: randomUUID(),
    subjectType: 'disposal',
    subjectId,
    title: `${number} Past ${status}`,
    amount: 12.5,
    status,
    requestedById,
    requestedAt: new Date(2024, 2, day, 9, 30),
    approverIds: [manager],
    decidedById,
    decidedAt: new Date(2024, 2, day + 1, 15, 45),
    comment,
  });
  const rejected = past(1, 'rejected', manager, 'Repair it first');
  const withdrawn = past(5, 'withdrawn', requestedById);
  const approved = past(9, 'approved', manager);
  const unexplained = past(10, 'rejected', manager);
  const orphan = past(12, 'approved', 'nobody');
  for (const values of [rejected, withdrawn, approved, unexplained, orphan])
    await f.connection.query.insertInto('approvals').values(values).execute();
  const record = await f.statusOf('disposals', subjectId);

  // The one decided by somebody unknown is left out, not left waiting.
  expect(await engine.adoptExisting()).toMatchObject([{ subjectId }]);
  expect(await f.documentsOf(subjectId)).toEqual([
    ...before,
    'rejected',
    'withdrawn',
    'approved',
    'rejected',
  ]);
  expect(await f.statusOf('disposals', subjectId)).toBe(record);

  const documents = (await f.inOrder('approvalFlowDocuments')).filter((row) =>
    String(row.title).startsWith('Past '),
  );
  const same = (value: unknown, date: Date) =>
    expect(
      Math.abs(new Date(value as string).getTime() - date.getTime()),
    ).toBeLessThan(1_000);
  const runs = await f.rows('approvalFlowRuns');
  for (const [index, values] of [rejected, withdrawn, approved].entries()) {
    const document = documents[index];
    const run = runs.find((row) => row.documentId === document?.id);
    same(document?.createdAt, values.requestedAt);
    same(run?.startedAt, values.requestedAt);
    same(run?.endedAt, values.decidedAt);
    const events = (await f.inOrder('approvalFlowEvents')).filter(
      (row) => row.runId === run?.id,
    );
    same(events[0]?.at, values.requestedAt);
    same(events.at(-1)?.at, values.decidedAt);
  }
  expect(
    (await f.rows('approvalFlowTasks')).map((row) => row.comment),
  ).toContain('Repair it first');

  // Again changes nothing.
  expect(await engine.adoptExisting()).toMatchObject([{ subjectId }]);
  expect(await f.documentsOf(subjectId)).toHaveLength(before.length + 4);
}, 60_000);

for (const [table, path, physical] of [
  ['purchaseOrders', 'purchase-orders', 'purchase_orders'],
  ['disposals', 'disposals', 'disposals'],
] as const) {
  async function submitted(f: Awaited<ReturnType<typeof fixture>>) {
    const sample = (await f.rows('devices')).find(
      (r) => r.modelId && r.locationId,
    )!;
    let id: string;
    if (table === 'purchaseOrders') {
      const order = (await f.rows(table)).find(
        (r) => r.departmentId && r.vendorId,
      )!;

      const created = await f.post('support', '/itam/purchase-orders', {
        reason: 'newHire',
        vendorId: order.vendorId,
        departmentId: order.departmentId,
      });
      expect(created.status).toBe(201);
      id = String(created.body.data!.id);
      expect(
        (
          await f.post(
            'support',
            '/itam/purchase-orders/' + id + '/lines',
            {
              lines: [
                {
                  itemType: 'device',
                  modelId: sample.modelId,
                  quantity: 1,
                  unitPrice: 10,
                },
              ],
            },
            'PUT',
          )
        ).status,
      ).toBe(200);
    } else {
      const device = await f.post('support', '/itam/devices', {
        modelId: sample.modelId,
        locationId: sample.locationId,
        serialNo: randomUUID(),
      });
      expect(device.status).toBe(201);
      const created = await f.post('support', '/itam/disposals', {
        method: 'scrap',
        reason: 'damaged',
        description: 'Broken',
        deviceIds: [device.body.data!.id],
        recipientName: 'Recycler',
        dataWipe: 'notRequired',
      });
      expect(created.status).toBe(201);
      id = String(created.body.data!.id);
    }
    const url = '/itam/' + path + '/' + id;
    expect(
      (
        await f.post('support', url + '/submit', {
          approverId: f.idOf('manager'),
        })
      ).status,
    ).toBe(200);
    return { id, url };
  }

  for (const action of ['withdraw', 'approve'] as const) {
    test(`refuses a concurrent ${action} between the two withdrawal steps for ${table}`, async ({
      testApp,
    }) => {
      const f = await fixture(testApp);
      const { id, url } = await submitted(f);
      const engine = testApp.application.container.resolve(approvalEngineToken);
      // Pause the competing request once it has found the running document.
      // Let it finish after the real return commits but before cancellation.
      const ready = Promise.withResolvers<void>();
      const returned = Promise.withResolvers<void>();
      const withdraw = engine.withdraw.bind(engine);
      const act = engine.act.bind(engine);
      const pause = () => {
        ready.resolve();
        return returned.promise;
      };
      const gate =
        action === 'withdraw'
          ? vi
              .spyOn(engine, 'withdraw')
              .mockImplementationOnce(async (input) => {
                await pause();
                return withdraw(input);
              })
          : vi.spyOn(engine, 'act').mockImplementationOnce(async (...args) => {
              await pause();
              return act(...args);
            });
      const takeBack = () => f.post('support', url + '/withdraw');
      const other =
        action === 'withdraw'
          ? takeBack()
          : f.post('manager', url + '/decide', { decision: 'approved' });
      const cancel = engine.cancel.bind(engine);
      const finish = vi
        .spyOn(engine, 'cancel')
        .mockImplementationOnce(async (input) => {
          expect(await f.documentsOf(id)).toEqual(['returned']);
          expect(await f.statusOf(table, id)).toBe('pendingApproval');
          returned.resolve();
          await other;
          return cancel(input);
        });
      try {
        await Promise.race([
          ready.promise,
          other.then(() => {
            throw new Error(
              'The competing request did not reach the approval engine',
            );
          }),
        ]);
        const winner = await takeBack();
        expect(winner.status).toBe(200);
        expect(await other).toMatchObject({
          status: 422,
          body: { rule: 'NOT_PENDING' },
        });
        expect(await f.statusOf(table, id)).toBe('draft');
        expect(await f.documentsOf(id)).toEqual(['withdrawn']);
      } finally {
        returned.resolve();
        gate.mockRestore();
        finish.mockRestore();
      }
    }, 60_000);
  }
  test(`keeps ${table} consistent during concurrent approval and deletion`, async ({
    testApp,
  }) => {
    const f = await fixture(testApp);
    const postgres = f.connection.dialect === 'postgres';
    for (const deleteFirst of postgres ? [true, false] : [true]) {
      const { id, url } = await submitted(f);
      const number = await f.numberOf(id);
      const document = (await f.rows('approvalFlowDocuments')).find(
        (r) => r.refKey === number && r.status === 'running',
      )!;
      const run = (await f.rows('approvalFlowRuns')).find(
        (r) => String(r.documentId) === String(document.id),
      )!;
      const remove = () => f.post('administrator', url, {}, 'DELETE');
      const approve = () =>
        f.post('manager', url + '/decide', { decision: 'approved' });
      const db = testApp.application.container.resolve(databaseManagerToken);
      // SQLite uses one connection, so exercise the serial delete-first case.
      const [first, second] = postgres
        ? await queuedWrites(
            db,
            { table: physical, id },
            deleteFirst ? remove : approve,
            deleteFirst ? approve : remove,
          )
        : [await remove(), await approve()];
      expect(first!.status).toBe(200);
      if (!deleteFirst) {
        expect(second).toMatchObject({
          status: 422,
          body: { rule: 'CONFLICT' },
        });
        expect(await f.statusOf(table, id)).toBe('approved');
        expect(await f.documentsOf(id)).toEqual(['approved']);
        expect(
          (await f.rows('approvals')).filter((r) => r.subjectId === id),
        ).toMatchObject([{ status: 'approved' }]);
        continue;
      }

      expect(second).toMatchObject(
        postgres
          ? { status: 422, body: { rule: 'NOT_PENDING' } }
          : { status: 404 },
      );
      expect(await f.statusOf(table, id)).toBeUndefined();
      expect(
        (await f.rows('approvals')).filter((r) => r.subjectId === id),
      ).toHaveLength(0);
      expect(
        (await f.rows('approvalFlowDocuments')).filter(
          (r) => r.refKey === number,
        ),
      ).toHaveLength(0);
      expect(
        (await f.rows('approvalFlowRuns')).filter(
          (r) => String(r.documentId) === String(document.id),
        ),
      ).toHaveLength(0);
      expect(
        (await f.rows('approvalFlowTasks')).filter(
          (r) => String(r.runId) === String(run.id),
        ),
      ).toHaveLength(0);
    }
  }, 60_000);
}
