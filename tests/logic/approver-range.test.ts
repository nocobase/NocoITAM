// @vitest-environment node
import {
  authenticationToken,
  userAdministrationServiceToken,
} from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceContainer } from '@nocobase/service-provider';
import { Hono, type MiddlewareHandler } from 'hono';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  approverDirectoryToken,
  createApproverDirectory,
  startApproverRange,
  type ApproverDirectory,
} from '../../server/providers/itam/approvers.js';
import { createItamLifecycleRuntime } from '../../server/providers/itam/lifecycles.js';
import { userDirectoryRoutes } from '../../server/routes/itam/users.js';
import { requireTestUser } from '../support/test-auth.js';
import {
  createTestDatabase,
  type TestDatabase,
} from '../support/test-database.js';

// 设置 → 基本设置's approver ranges (2026-10-18, purchase orders 2026-10-19): whom
// a submitter may ask to approve, kept as a lifecycle parameter per kind of
// request. It narrows the people
// who hold disposal approval and never widens them; saving it is versioned,
// so a stale page conflicts and a resent request saves nothing twice.

const USERS = [
  { id: 'mia', name: 'Mia' },
  { id: 'ann', name: 'Ann' },
  { id: 'sam', name: 'Sam' },
  { id: 'admin', name: 'Root' },
  { id: 'disabled', name: 'Disabled', disabledAt: '2026-01-01' },
];

const approve = {
  resource: { type: 'resource', id: 'itam.disposals' },
  actions: [{ action: 'approve' }],
};
const approveOrders = {
  resource: { type: 'resource', id: 'itam.purchaseOrders' },
  actions: [{ action: 'approve' }],
};
const SETS = [
  { key: 'root', title: 'Root', grants: [] },
  {
    key: 'itam-asset-manager',
    title: 'IT Asset Manager',
    grants: [
      approve,
      approveOrders,
      {
        resource: { type: 'database.collection', id: 'main.purchaseOrders' },
        actions: [{ action: 'update' }],
      },
    ],
  },
  { key: 'vacant', title: 'Vacant', grants: [approve, approveOrders] },
  { key: 'finance', title: 'Finance', grants: [approve] },
  // Holds an operation of this application's, but not the approval.
  {
    key: 'itam-it-support',
    title: 'IT Support',
    grants: [
      {
        resource: { type: 'resource', id: 'itam.repairs' },
        actions: [{ action: 'complete' }],
      },
    ],
  },
];
const ASSIGNMENTS: Readonly<Record<string, readonly string[]>> = {
  'itam-asset-manager': ['mia'],
  finance: ['ann'],
  root: ['admin', 'disabled'],
  'itam-it-support': ['sam', 'mia'],
};

describe('approver range', () => {
  let db: TestDatabase;
  let container: ServiceContainer;
  let directory: ApproverDirectory;
  let root: Hono;

  beforeEach(async () => {
    db = await createTestDatabase();
    container = new ServiceContainer();
    container.instance(databaseManagerToken, db.database);
    container.instance(authenticationToken, {
      required: () => requireTestUser,
    } as never);
    container.instance(authorizationToken, {
      // Who reads the picker (`x-test-user`), so they are not offered
      // themselves while somebody else may approve (2026-10-30).
      middleware: () =>
        (async (context, next) => {
          context.set('authz', {
            identity: {
              principal: {
                type: 'user',
                id: context.get('auth').user.id,
              },
            },
          });
          await next();
        }) as MiddlewareHandler,
      permissionSets: {
        list: async () => SETS,
        listAssignments: async (key: string) =>
          (ASSIGNMENTS[key] ?? []).map((id) => ({
            subject: { type: 'user', id },
          })),
      },
    } as never);
    container.instance(userAdministrationServiceToken, {
      get: async (id: string) => USERS.find((user) => user.id === id),
      list: async (input: {
        userIds?: readonly string[];
        status?: 'enabled' | 'disabled';
      }) => {
        const items = USERS.filter((user) => {
          if (input.userIds && !input.userIds.includes(user.id)) return false;
          if (input.status === 'enabled') return !user.disabledAt;
          if (input.status === 'disabled') return Boolean(user.disabledAt);
          return true;
        });
        return { items, total: items.length, page: 1, pageSize: 100 };
      },
    } as never);
    const runtime = createItamLifecycleRuntime({
      database: db.database,
      approvals: { forSubject: async () => [] } as never,
      notifier: { notify: async () => {}, deliver: async () => {} },
    });
    directory = createApproverDirectory(container, () => runtime);
    container.instance(approverDirectoryToken, directory);
    root = new Hono();
    root.route(
      '/api',
      await userDirectoryRoutes.createRouter({
        container,
      } as unknown as Application),
    );
  });

  afterEach(async () => {
    await db.destroy();
  });

  const ids = (people: readonly { id: string }[]) =>
    people.map((person) => person.id).sort();
  const save = (input: {
    anyone?: boolean;
    roles?: string[];
    users?: string[];
    revision: number;
    requestId: string;
  }) =>
    directory.saveApproverRange(
      'disposal',
      { anyone: false, roles: [], users: [], ...input },
      'mia',
    );

  it('requires sign-in for the approver list and lookup', async () => {
    for (const path of [
      '/api/itam/users/approvers?filter[subject]=disposal',
      '/api/itam/users/approvers/mia',
    ]) {
      expect((await root.request(path)).status).toBe(401);
      const response = await root.request(path, {
        headers: { 'x-test-user': 'reader' },
      });
      expect(response.status).toBe(200);
    }
  });

  it('is everyone who may approve until an administrator narrows it', async () => {
    const view = await directory.approverRangeView('disposal');
    expect(view).toMatchObject({
      anyone: true,
      roles: [],
      users: [],
      revision: 0,
      updatedById: null,
    });
    expect(ids(view.approvers)).toEqual(['ann', 'mia']);
    // What may be chosen: the sets and people holding the approval.
    expect(view.roleOptions.map((role) => role.key).sort()).toEqual([
      'finance',
      'itam-asset-manager',
      'vacant',
    ]);
    expect(ids(view.userOptions)).toEqual(['ann', 'mia']);
    expect(await directory.mayApprove('disposal', 'sam')).toBe(true);
  });

  it('filters purchase owners by update access and keeps all their badges', async () => {
    const response = await root.request(
      '/api/itam/users?filter[purchaseOwner]=true',
      { headers: { 'x-test-user': 'reader' } },
    );
    expect((await response.json()).data).toMatchObject([
      {
        id: 'mia',
        roles: [{ key: 'itam-asset-manager' }, { key: 'itam-it-support' }],
      },
      { id: 'admin', roles: [] },
    ]);
    expect(await directory.canOwnPurchaseOrder('disabled')).toBe(false);
    expect(await directory.canOwnPurchaseOrder('mia')).toBe(true);
    expect(await directory.canOwnPurchaseOrder('ann')).toBe(false);
  });

  it.each(['purchaseOrder', 'disposal'] as const)(
    'offers only granting sets for %s even without assignees',
    async (subject) => {
      const view = await directory.approverRangeView(subject);
      expect(view.roleOptions.map((r) => r.key)).toEqual([
        'itam-asset-manager',
        'vacant',
        ...(subject === 'disposal' ? ['finance'] : []),
      ]);
      expect(
        view.userOptions.find((u) => u.id === 'mia')?.roles,
      ).toContainEqual({ key: 'itam-it-support', title: 'IT Support' });
      const choose = (roles: string[]) =>
        directory.saveApproverRange(
          subject,
          {
            anyone: false,
            roles,
            users: [],
            revision: 0,
            requestId: crypto.randomUUID(),
          },
          'mia',
        );
      await expect(choose(['itam-it-support'])).rejects.toThrow(
        'Unknown permission set',
      );
      await expect(choose(['vacant'])).rejects.toMatchObject({
        rule: 'NO_APPROVERS',
      });
      expect((await choose(['vacant', 'itam-asset-manager'])).roles).toEqual([
        'vacant',
        'itam-asset-manager',
      ]);
    },
  );

  it('narrows the picker and the submission to the sets and people chosen', async () => {
    const saved = await save({
      roles: ['finance'],
      revision: 0,
      requestId: 'r1',
    });
    expect(saved).toMatchObject({
      anyone: false,
      roles: ['finance'],
      revision: 1,
      updatedById: 'mia',
    });
    expect(ids(saved.approvers)).toEqual(['ann']);
    expect(await directory.mayApprove('disposal', 'ann')).toBe(true);
    expect(await directory.mayApprove('disposal', 'mia')).toBe(false);
    // The submitter's picker offers the range alone.
    const response = await root.request(
      '/api/itam/users/approvers?filter[subject]=disposal',
      { headers: { 'x-test-user': 'reader' } },
    );
    const { data } = (await response.json()) as { data: { id: string }[] };
    expect(ids(data)).toEqual(['ann']);
    // A purchase order's approvers are not narrowed by the disposals' range.
    const orders = await root.request(
      '/api/itam/users/approvers?filter[subject]=purchaseOrder',
      { headers: { 'x-test-user': 'reader' } },
    );
    expect(
      ids(((await orders.json()) as { data: { id: string }[] }).data),
    ).toEqual(['mia']);
  });

  // A submitter asks someone else while somebody else may approve
  // (2026-10-30); the lone approver of a kind still asks themselves.
  it('offers the reader themselves only when nobody else may approve', async () => {
    const picker = async (subject: string) =>
      ids(
        (
          (await (
            await root.request(
              `/api/itam/users/approvers?filter[subject]=${subject}`,
              { headers: { 'x-test-user': 'mia' } },
            )
          ).json()) as { data: { id: string }[] }
        ).data,
      );
    expect(await picker('disposal')).not.toContain('mia');
    expect(await picker('disposal')).toContain('ann');
    expect(await picker('purchaseOrder')).toEqual(['mia']);
    expect(await directory.othersMayApprove('disposal', 'mia')).toBe(true);
    expect(await directory.othersMayApprove('purchaseOrder', 'mia')).toBe(
      false,
    );
  });

  // A request already names its approver; the reference lookup sends the ids
  // alone, so the name reads back without `filter[subject]`, even once the
  // approver has left the range, and only for the ids asked.
  it('reads back the approvers a request already names', async () => {
    await save({ roles: ['finance'], revision: 0, requestId: 'r1' });
    const lookup = async (query: string, user = 'mia') =>
      (
        (await (
          await root.request(`/api/itam/users/approvers?${query}`, {
            headers: { 'x-test-user': user },
          })
        ).json()) as { data: { id: string; name: string }[] }
      ).data;
    // Mia is out of the disposals' range now, and is the reader.
    expect(await lookup('ids=mia')).toEqual([
      expect.objectContaining({ id: 'mia', name: 'Mia' }),
    ]);
    expect(ids(await lookup('ids=mia,sam'))).toEqual(['mia', 'sam']);
    expect(ids(await lookup('ids=mia&ids=ann'))).toEqual(['ann', 'mia']);
    expect(
      ids(await lookup('filter[subject]=disposal&ids=mia', 'ann')),
    ).toEqual(['mia']);
    expect(await lookup('ids=nobody')).toEqual([]);
    // Without ids, the candidate list and its rules stand.
    expect(ids(await lookup('filter[subject]=disposal'))).toEqual(['ann']);
    expect(ids(await lookup('filter[subject]=purchaseOrder', 'ann'))).toEqual([
      'mia',
    ]);
    expect(await lookup('q=mia')).toEqual([]);
  });

  it('conflicts on a stale page and saves a resent request once', async () => {
    await save({ users: ['ann'], revision: 0, requestId: 'r1' });
    // The same request again: the first version, nothing new.
    expect(
      (await save({ users: ['ann'], revision: 0, requestId: 'r1' })).revision,
    ).toBe(1);
    // Another page still showing revision 0.
    await expect(
      save({ users: ['mia'], revision: 0, requestId: 'r2' }),
    ).rejects.toMatchObject({ rule: 'CONFLICT' });
    expect(
      (await save({ anyone: true, revision: 1, requestId: 'r3' })).anyone,
    ).toBe(true);
  });

  it('refuses a range that names nobody, someone who may not approve, or an unknown set', async () => {
    await expect(save({ revision: 0, requestId: 'r1' })).rejects.toMatchObject({
      field: 'roles',
    });
    await expect(
      save({ users: ['sam'], revision: 0, requestId: 'r2' }),
    ).rejects.toMatchObject({ field: 'users' });
    await expect(
      save({ roles: ['itam-it-support'], revision: 0, requestId: 'r3' }),
    ).rejects.toMatchObject({ field: 'roles' });
    expect((await directory.approverRangeView('disposal')).revision).toBe(0);
  });

  it('starts a deployment at the IT Asset Manager set, once, and never over a saved range', async () => {
    await startApproverRange(container);
    const started = await directory.approverRangeView('disposal');
    expect(started).toMatchObject({
      anyone: false,
      roles: ['itam-asset-manager'],
      revision: 1,
      updatedById: 'system',
    });
    expect(ids(started.approvers)).toEqual(['mia']);
    // Purchase orders start the same way.
    expect(await directory.approverRangeView('purchaseOrder')).toMatchObject({
      roles: ['itam-asset-manager'],
      revision: 1,
    });
    // The next start finds it saved.
    await startApproverRange(container);
    expect((await directory.approverRangeView('disposal')).revision).toBe(1);
    // An administrator's choice stands through every later start.
    await save({ anyone: true, revision: 1, requestId: 'r1' });
    await startApproverRange(container);
    expect((await directory.approverRangeView('disposal')).anyone).toBe(true);
  });

  it('keeps each kind of request to its own range and its own approvers', async () => {
    // Only the asset manager approves orders; finance approves disposals.
    const orders = await directory.approverRangeView('purchaseOrder');
    expect(ids(orders.userOptions)).toEqual(['mia']);
    await save({ roles: ['finance'], revision: 0, requestId: 'r1' });
    // Narrowing the disposals' range leaves the orders' as it was.
    expect((await directory.approverRangeView('purchaseOrder')).anyone).toBe(
      true,
    );
    expect(await directory.mayApprove('purchaseOrder', 'mia')).toBe(true);
    // A disposal approver cannot be put in the orders' range.
    await expect(
      directory.saveApproverRange(
        'purchaseOrder',
        {
          anyone: false,
          roles: [],
          users: ['ann'],
          revision: 0,
          requestId: 'r2',
        },
        'mia',
      ),
    ).rejects.toMatchObject({ field: 'users' });
    const response = await root.request(
      '/api/itam/users/approvers?filter[subject]=purchaseOrder',
      { headers: { 'x-test-user': 'reader' } },
    );
    const { data } = (await response.json()) as { data: { id: string }[] };
    expect(ids(data)).toEqual(['mia']);
  });
});
