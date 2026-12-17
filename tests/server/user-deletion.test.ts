import { randomUUID } from 'node:crypto';
// @vitest-environment node
import { expect } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  signIn,
  DEFAULT_ADMIN_CREDENTIALS,
} from '@nocobase/app-plugin-authentication/testing';
import { createStandaloneServer } from '../../server/standalone.js';

/**
 * Deleting an account on the Users page, against the real application: the
 * users plugin deletes only through a role scope's deletion hooks, which
 * ITAM adds to the plugin's `app` scope. An account nothing names as
 * somebody who has to act goes, with its roles; one that is still a
 * record's 负责人 or a pending approver, or whose person still holds
 * something, stays, refused with its own reason, never the "deletion not
 * configured" one. A person linked to it alone is no duty.
 */
const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
  },
});

const headers = () => ({
  'content-type': 'application/json',
  origin: 'http://localhost',
  'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
});

type Session = Awaited<ReturnType<typeof signIn>>;

async function createMember(admin: Session, name: string): Promise<string> {
  const response = await admin.fetch('/users', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      name,
      username: name,
      email: `${name}@example.test`,
      password: 'Member-test-123!',
      roleScopes: { app: ['member'] },
    }),
  });
  expect(response.status).toBe(201);
  return (await response.json()).data.id as string;
}

const remove = (session: Session, id: string) =>
  session.fetch(`/users/${id}?confirm=true`, {
    method: 'DELETE',
    headers: headers(),
  });

async function listed(admin: Session, id: string): Promise<boolean> {
  const response = await admin.fetch('/users?pageSize=100');
  expect(response.status).toBe(200);
  const items = (await response.json()).data as { id: string }[];
  return items.some((item) => item.id === id);
}

test('an account that answers for nothing is deleted with its roles', async ({
  testApp,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const id = await createMember(admin, 'disposable');
  expect(await listed(admin, id)).toBe(true);

  const response = await remove(admin, id);
  expect(response.status).toBe(204);
  expect(await listed(admin, id)).toBe(false);
  expect(
    await connection.query
      .selectFrom('authorizationPermissionSetAssignments')
      .select('id')
      .where('subjectType', '=', 'user')
      .where('subjectId', '=', id)
      .execute(),
  ).toEqual([]);
  // Gone already: the plugin answers 404, not a refusal about records.
  const again = await remove(admin, id);
  expect(again.status).toBe(404);
  expect((await again.json()).error.reason).toBe('USER_NOT_FOUND');
});

test('an account still answering for records stays, refused with that reason', async ({
  testApp,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const now = new Date();
  const refused = async (id: string) => {
    const response = await remove(admin, id);
    expect(response.status).toBe(400);
    expect((await response.json()).error.reason).toBe('USER_HOLDS_RECORDS');
    expect(await listed(admin, id)).toBe(true);
  };

  // An approver a pending request waits on; a decided one does not count.
  const approver = await createMember(admin, 'approver');
  const approval = (id: string, status: string) => ({
    id,
    subjectType: 'purchaseOrder',
    subjectId: `po-${id}`,
    title: 'Laptops',
    status,
    requestedById: 'someone-else',
    requestedAt: now,
    approverIds: [approver],
  });
  await connection.query
    .insertInto('approvals')
    .values([approval('done', 'approved'), approval('waiting', 'pending')])
    .execute();
  await refused(approver);
  await connection.query
    .updateTable('approvals')
    .set({ status: 'withdrawn' })
    .where('id', '=', 'waiting')
    .execute();
  expect((await remove(admin, approver)).status).toBe(204);

  // The 入职负责人 of a joiner, then the 负责人 of a record.
  const owner = await createMember(admin, 'owner');
  await connection.query
    .insertInto('people')
    .values({
      id: 'person-joiner',
      name: 'Joiner',
      departmentId: 'dept-any',
      employmentStatus: 'pending',
      hireDate: now.toISOString().slice(0, 10),
      onboardingOwnerId: owner,
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  await refused(owner);
  await connection.query
    .updateTable('people')
    .set({ onboardingOwnerId: null })
    .where('id', '=', 'person-joiner')
    .execute();
  await connection.query
    .insertInto('stockItems')
    .values({
      id: 'stock-owned',
      kind: 'consumable',
      name: 'USB-C cables',
      categoryId: 'category-any',
      locationId: 'location-any',
      ownerId: owner,
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  await refused(owner);
});

test('a person’s sign-in goes unless the person still holds something', async ({
  testApp,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const now = new Date();
  const person = (id: string, userId: string) =>
    connection.query
      .insertInto('people')
      .values({
        id,
        name: id,
        departmentId: 'dept-any',
        employmentStatus: 'active',
        userId,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
  const linkOf = async (id: string) =>
    (
      await connection.query
        .selectFrom('people')
        .select(['userId'])
        .where('id', '=', id)
        .executeTakeFirst()
    )?.userId;

  // Linked and holding nothing: the account goes, the person stays unlinked.
  const linked = await createMember(admin, 'linkedonly');
  await person('person-linked', linked);
  expect((await remove(admin, linked)).status).toBe(204);
  expect(await listed(admin, linked)).toBe(false);
  expect(await linkOf('person-linked')).toBeNull();

  // Using a device somebody else answers for: refused with that reason,
  // and deleted once the device is back.
  const user = await createMember(admin, 'deviceuser');
  const keeper = await createMember(admin, 'keeper');
  await person('person-user', user);
  await connection.query
    .insertInto('devices')
    .values({
      id: 'device-lent',
      deviceNo: 'D-0001',
      name: 'Laptop',
      modelId: 'model-any',
      categoryId: 'category-any',
      manufacturerId: 'manufacturer-any',
      status: 'inUse',
      ownership: 'owned',
      locationId: 'location-any',
      depreciationMethod: 'none',
      ownerId: keeper,
      assigneeType: 'person',
      assigneeId: 'person-user',
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  const response = await remove(admin, user);
  expect(response.status).toBe(400);
  expect((await response.json()).error.reason).toBe('USER_PERSON_HOLDS_ASSETS');
  expect(await listed(admin, user)).toBe(true);
  expect(await linkOf('person-user')).toBe(user);
  await connection.query
    .updateTable('devices')
    .set({ status: 'inStock', assigneeType: null, assigneeId: null })
    .where('id', '=', 'device-lent')
    .execute();
  expect((await remove(admin, user)).status).toBe(204);
  expect(await linkOf('person-user')).toBeNull();
});

test('a closed document does not keep its owner, and stays readable', async ({
  testApp,
  connection,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const now = new Date();
  const owner = await createMember(admin, 'closedowner');
  await connection.query
    .insertInto('purchaseOrders')
    .values({
      id: 'po-closed',
      orderNo: 'PO-0001',
      reason: 'newHire',
      status: 'completed',
      ownerId: owner,
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  expect((await remove(admin, owner)).status).toBe(204);
  expect(
    await connection.query
      .selectFrom('purchaseOrders')
      .select(['ownerId'])
      .where('id', '=', 'po-closed')
      .executeTakeFirst(),
  ).toEqual({ ownerId: owner });
  // The account row stays behind, soft-deleted, for history to name.
  expect(
    await connection.query
      .selectFrom('user')
      .select(['id'])
      .where('id', '=', owner)
      .executeTakeFirst(),
  ).toEqual({ id: owner });
});

test('deleting stays guarded: oneself, and someone without the action', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const self = await remove(admin, admin.user.id);
  expect(self.status).toBe(400);
  expect((await self.json()).error.reason).toBe('SELF_DELETE_NOT_ALLOWED');

  const target = await createMember(admin, 'target');
  await createMember(admin, 'plainmember');
  const member = await signIn(testApp, {
    username: 'plainmember',
    password: 'Member-test-123!',
  });
  expect((await remove(member, target)).status).toBe(403);
  expect(await listed(admin, target)).toBe(true);
});
