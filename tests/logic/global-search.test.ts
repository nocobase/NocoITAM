// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { globalSearchToken } from '@nocobase/app-plugin-global-search/server/tokens';
import { masterDataRoutes } from '../../server/routes/itam/master-data.js';
import {
  createTestApp,
  globalSearchRoutes,
  json,
  type TestApp,
} from '../support/test-app.js';

const manager = { user: 'mia', role: 'manager' as const };

interface Group {
  readonly key: string;
  readonly total: number;
  readonly rows: readonly Record<string, unknown>[];
}

/**
 * The global search over ITAM's lists: one request, grouped by the list page each
 * result belongs to, each group read under the caller's own `read`.
 */
describe("the global search over ITAM's lists", () => {
  let app: TestApp;

  beforeEach(async () => {
    app = await createTestApp();
    await app.mount(masterDataRoutes);
    await app.mount(globalSearchRoutes);
    const create = async (path: string, body: Record<string, unknown>) => {
      const response = await app.request(`/api/itam/master/${path}`, {
        ...json(body),
        ...manager,
      });
      if (response.status !== 201)
        throw new Error(`${path}: ${await response.text()}`);
    };
    const department = await app.request('/api/itam/master/departments', {
      ...json({ name: 'Northwind R&D' }),
      ...manager,
    });
    const departmentId = ((await department.json()) as { data: { id: string } })
      .data.id;
    await create('people', {
      name: 'Northwind Zhang',
      employeeNo: 'E-7001',
      departmentId,
    });
    await create('vendors', {
      name: 'Northwind Supplies',
      types: ['equipment'],
    });
  });

  afterEach(async () => {
    await app.destroy();
  });

  const search = async (q: string, who: Record<string, string> = manager) => {
    const response = await app.request(
      `/api/globalSearch/records?q=${encodeURIComponent(q)}`,
      who,
    );
    return response;
  };

  it('refuses an anonymous caller', async () => {
    expect((await search('north', {})).status).toBe(401);
  });

  it('groups matches by the page they belong to, in the box order', async () => {
    const response = await search('northwind');
    expect(response.status).toBe(200);
    const groups = ((await response.json()) as { data: Group[] }).data;
    expect(groups.map((group) => group.key)).toEqual([
      'people',
      'vendors',
      'departments',
    ]);
    const people = groups[0]!;
    expect(people.total).toBe(1);
    expect(people.rows[0]).toMatchObject({
      name: 'Northwind Zhang',
      employeeNo: 'E-7001',
    });
    // Only what names a result travels, not the whole record.
    expect(people.rows[0]).not.toHaveProperty('departmentId');
  });

  it('leaves out a group with no match', async () => {
    const groups = (
      (await (await search('E-7001')).json()) as { data: Group[] }
    ).data;
    expect(groups.map((group) => group.key)).toEqual(['people']);
  });

  it('shows a reader only what they may read, without refusing them', async () => {
    // The double's employee holds no collection grant at all.
    const response = await search('northwind', {
      user: 'eve',
      role: 'employee',
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as { data: Group[] }).data).toEqual([]);
  });

  // An agent's tool has no request: the groups decide from the person it
  // acts for, as Asset Steward's own tools do, and reach the same answer.
  it('searches for a person without a request the same way', async () => {
    const registry = app.container.resolve(globalSearchToken);
    const keys = async (userId: string) =>
      (await registry.search({ userId }, 'northwind', { limit: 5 })).map(
        (group) => group.key,
      );
    expect(await keys('mia')).toEqual(['people', 'vendors', 'departments']);
    expect(await keys('eve')).toEqual([]);
  });

  it('leaves the agent tool to Asset Steward', () => {
    expect(app.container.resolve(globalSearchToken).agentToolOffered()).toBe(
      false,
    );
  });

  it('asks for something to search for', async () => {
    expect((await search('   ')).status).toBe(400);
  });
});
