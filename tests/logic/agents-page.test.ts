import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { databaseManagerToken } from '@nocobase/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { agentRunServiceToken } from '../../server/providers/itam/agent-runs.js';
import { aiRoutes } from '../../server/routes/itam/ai.js';
import { agentOn } from '../../server/providers/itam/agent-switches.js';
import {
  assistantOn,
  workSettings,
} from '../../server/providers/itam/ai-setup.js';
import { workInstructions } from '../../server/providers/itam-agents/work-agents.js';
import { agentRoutes } from '../../server/routes/itam/agents.js';
import { settingsServiceToken } from '../../server/providers/itam/settings.js';
import { createTestApp, json, type TestApp } from '../support/test-app.js';

/**
 * The Agents page (2026-12-11, after NocoCRM's): Asset Steward's switch, a
 * work's model, skills and instructions, and 表单整理's switches by form — all
 * an administrator's. Asset Steward's models are the plugin's Chat Agents
 * (chat-agents.test.ts).
 */

function fakeAgents() {
  const fake = {
    models: {
      gateway: {
        catalog: async () => ({
          defaultModel: { modelService: 'cloud', model: 'small' },
          services: [
            {
              name: 'cloud',
              title: 'Cloud',
              models: [
                {
                  kind: 'chat',
                  value: 'small',
                  label: 'Small',
                  capabilities: { webSearch: true },
                },
                { kind: 'chat', value: 'large', label: 'Large' },
              ],
            },
          ],
        }),
      },
      services: {
        defaults: async () => ({
          effectiveChat: { modelService: 'cloud', model: 'small' },
        }),
      },
    },
    skills: {
      list: async () => [
        { id: 's-review', slug: 'approval-review', name: 'approval-review' },
        { id: 's-other', slug: 'other', name: 'other' },
      ],
    },
  };
  return { fake };
}

const admin = { user: 'mia', role: 'manager' as const };
const employee = { user: 'eve', role: 'employee' as const };

describe('the Agents page routes', () => {
  let app: TestApp;
  let plugin: ReturnType<typeof fakeAgents>;
  const call = (
    method: string,
    path: string,
    body: Record<string, unknown> | undefined,
    who: Record<string, string> | null,
  ) =>
    app.request(`/api/itam/agents${path ? `/${path}` : ''}`, {
      ...(body ? json(body) : {}),
      method,
      ...(who ?? {}),
    });
  const data = async <T>(response: Response): Promise<T> =>
    ((await response.json()) as { data: T }).data;
  const database = () => app.container.resolve(databaseManagerToken);

  beforeEach(async () => {
    app = await createTestApp({ seeds: true });
    plugin = fakeAgents();
    app.container.instance(agentsToken, plugin.fake as never);
    await app.mount(agentRoutes);
  });

  afterEach(async () => {
    await app.destroy();
  });

  it('protects the overview and statistics with page access', async () => {
    await app.mount(aiRoutes);
    expect((await call('GET', '', undefined, null)).status).toBe(401);
    expect((await app.request('/api/itam/ai/status', employee)).status).toBe(
      200,
    );
    expect((await call('GET', '', undefined, employee)).status).toBe(403);
    expect(
      (await call('GET', '', undefined, { user: 'sam', role: 'support' }))
        .status,
    ).toBe(200);
  });

  it('lets an administrator alone read and set up Asset Steward', async () => {
    expect((await call('GET', 'assistant', undefined, null)).status).toBe(401);
    expect((await call('GET', 'assistant', undefined, employee)).status).toBe(
      403,
    );
    expect(
      (await call('PUT', 'assistant', { enabled: false }, employee)).status,
    ).toBe(403);
    const setup = await data<{
      enabled: boolean;
      catalog: { key: string; serviceTitle: string; label: string }[];
    }>(await call('GET', 'assistant', undefined, admin));
    expect(setup.enabled).toBe(true);
    expect(setup.catalog).toEqual([
      { key: 'cloud/small', serviceTitle: 'Cloud', label: 'Small' },
      { key: 'cloud/large', serviceTitle: 'Cloud', label: 'Large' },
    ]);

    expect(
      (await call('PUT', 'assistant', { enabled: false }, admin)).status,
    ).toBe(200);
    expect(await assistantOn(database())).toBe(false);
    // Its models are not set here.
    expect(
      (
        await call(
          'PUT',
          'assistant',
          { enabled: true, models: ['cloud/large'] },
          admin,
        )
      ).status,
    ).toBe(400);
  });

  it("keeps a work's model, skills and instructions, each back to its default with null", async () => {
    expect(
      (await call('GET', 'approvalReview/setup', undefined, null)).status,
    ).toBe(401);
    expect(
      (await call('GET', 'approvalReview/setup', undefined, employee)).status,
    ).toBe(403);
    const shipped = workInstructions('approvalReview');
    const before = await data<{
      model: unknown;
      effectiveModel: unknown;
      instructions: string;
      custom: boolean;
      skills: string[];
      defaultSkills: string[];
    }>(await call('GET', 'approvalReview/setup', undefined, admin));
    expect(before).toMatchObject({
      model: null,
      effectiveModel: { modelService: 'cloud', model: 'small' },
      instructions: shipped,
      custom: false,
      skills: ['s-review'],
      defaultSkills: ['s-review'],
    });

    const save = (body: Record<string, unknown>, who = admin) =>
      call('PUT', 'approvalReview/setup', body, who);
    expect(
      (
        await save(
          { model: null, skills: null, instructions: 'Mine.' },
          employee,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await save({
          model: { modelService: 'gone', model: 'old' },
          skills: null,
          instructions: null,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await save({
          model: { modelService: 'cloud', model: 'large' },
          skills: ['s-other'],
          instructions: 'Mine.',
        })
      ).status,
    ).toBe(200);
    expect(
      await data(await call('GET', 'approvalReview/setup', undefined, admin)),
    ).toMatchObject({
      model: { modelService: 'cloud', model: 'large' },
      effectiveModel: { modelService: 'cloud', model: 'large' },
      instructions: 'Mine.',
      custom: true,
      skills: ['s-other'],
    });
    // The shipped instructions written back are kept as no change.
    await save({ model: null, skills: null, instructions: shipped });
    expect((await workSettings(database())).approvalReview).toMatchObject({
      model: null,
      skills: null,
      instructions: null,
    });
  });

  it('switches 表单整理 by form, and lists it with the works', async () => {
    await app.mount(aiRoutes);
    expect(
      await data(await app.request('/api/itam/ai/status', admin)),
    ).toMatchObject({
      available: true,
      webSearch: true,
      model: { modelService: 'cloud', model: 'small' },
    });
    const runs = app.container.resolve(agentRunServiceToken);
    const start = (subjectId: string) =>
      runs.start({
        agent: 'deviceSync',
        trigger: 'synced',
        subjectType: 'devices',
        subjectId,
        startedById: null,
        deciderId: null,
      });
    const stale = await start('stale');
    await database()
      .query()
      .updateTable('itamAgentRuns')
      .set({ createdAt: new Date(Date.now() - 10 * 86400000) })
      .where('id', '=', stale.id)
      .execute();
    const active = await start('active');
    const overview = await data<{ agent: string; last30: unknown }[]>(
      await call('GET', '', undefined, admin),
    );
    expect(overview.map((agent) => agent.agent)).toEqual([
      'approvalReview',
      'deviceSync',
      'onboardingAdvice',
      'formCapture',
    ]);
    expect(overview.at(-1)?.last30).toBeNull();
    expect(overview[0]).toMatchObject({
      working: 0,
      last7: { runs: 0 },
      last30: { runs: 0 },
    });
    expect(overview[1]).toMatchObject({
      working: 1,
      last7: { runs: 1, waiting: 1, failed: 0 },
      last30: { runs: 2, waiting: 1, failed: 1 },
      lastRunAt: active.createdAt,
    });
    expect(await runs.get(stale.id)).toMatchObject({
      status: 'failed',
      failure: 'timedOut',
    });
    expect(await agentOn(database(), 'formCapture', 'repairs')).toBe(true);
    expect(
      (
        await call(
          'PUT',
          'formCapture/switches',
          { triggers: { repairs: false } },
          employee,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await call(
          'PUT',
          'formCapture/switches',
          { triggers: { repairs: false } },
          admin,
        )
      ).status,
    ).toBe(200);
    expect(await agentOn(database(), 'formCapture', 'repairs')).toBe(false);
    expect(await agentOn(database(), 'formCapture', 'catalog')).toBe(true);
  });

  it('lists 入职建议 with its runs, and switches it from where the old setting left it', async () => {
    const insert = (id: string, status: string, daysAgo: number) => {
      const at = new Date(Date.now() - daysAgo * 86_400_000);
      return database()
        .query()
        .insertInto('onboardingRuns')
        .values({
          id,
          personId: 'joiner-1',
          actorId: 'mia',
          trigger: 'asked',
          status,
          inputs: '',
          summary: status === 'ready' ? 'One laptop chosen.' : null,
          createdAt: at,
          updatedAt: at,
        })
        .execute();
    };
    await database()
      .query()
      .insertInto('people')
      .values({
        id: 'joiner-1',
        name: 'Sun Hao',
        departmentId: 'dept-rd',
        employmentStatus: 'active',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
    await insert('ready', 'ready', 1);
    // Left running by a process that stopped: over, and failed.
    await insert('stale', 'running', 10);
    await insert('old', 'failed', 40);
    type Work = {
      agent: string;
      switches: { enabled: boolean };
      triggers: string[];
    };
    const work = async () =>
      (await data<Work[]>(await call('GET', '', undefined, admin))).find(
        (agent) => agent.agent === 'onboardingAdvice',
      );
    expect(await work()).toMatchObject({
      triggers: [],
      switches: { enabled: true },
      working: 0,
      last7: { runs: 1, failed: 0 },
      last30: { runs: 2, failed: 1 },
    });

    const runs = async (query: string, who: Record<string, string> | null) =>
      call('GET', `onboardingAdvice/runs${query}`, undefined, who);
    expect((await runs('', null)).status).toBe(401);
    const listed = await data<{ id: string; personName: string }[]>(
      await runs('', admin),
    );
    expect(listed.map((run) => run.id)).toEqual(['ready', 'stale', 'old']);
    expect(listed[0]).toMatchObject({
      personName: 'Sun Hao',
      status: 'ready',
      summary: 'One laptop chosen.',
    });
    expect(
      (await data<{ id: string }[]>(await runs('?status=failed', admin))).map(
        (run) => run.id,
      ),
    ).toEqual(['stale', 'old']);

    // Off in 设置 before its card: off still, until switched here.
    const settings = app.container.resolve(settingsServiceToken);
    await settings.set('ai', {
      ...(await settings.get('ai')),
      onboardingAdvice: false,
    });
    expect((await work())?.switches.enabled).toBe(false);
    // Another work's switch leaves it off.
    await call('PUT', 'deviceSync/switches', { enabled: false }, admin);
    expect((await work())?.switches.enabled).toBe(false);
    const on = { enabled: true };
    expect(
      (await call('PUT', 'onboardingAdvice/switches', on, employee)).status,
    ).toBe(403);
    expect(
      (await call('PUT', 'onboardingAdvice/switches', on, admin)).status,
    ).toBe(200);
    expect((await work())?.switches.enabled).toBe(true);

    // Its shipped instructions hold how to choose, to be written over.
    const setup = await data<{ instructions: string; custom: boolean }>(
      await call('GET', 'onboardingAdvice/setup', undefined, admin),
    );
    expect(setup.custom).toBe(false);
    expect(setup.instructions).toContain('sameLocationAsJoiner');
  });
});
