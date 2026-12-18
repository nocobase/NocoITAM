import type { Agent } from '@nocobase/app-plugin-agents/shared/agents';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { databaseManagerToken } from '@nocobase/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { agentRunServiceToken } from '../../server/providers/itam/agent-runs.js';
import { aiRoutes } from '../../server/routes/itam/ai.js';
import { agentOn } from '../../server/providers/itam/agent-switches.js';
import {
  assistantSetting,
  offeredModels,
  workSettings,
} from '../../server/providers/itam/ai-setup.js';
import { workInstructions } from '../../server/providers/itam-agents/work-agents.js';
import { agentRoutes } from '../../server/routes/itam/agents.js';
import { createTestApp, json, type TestApp } from '../support/test-app.js';

/**
 * The Agents page (2026-12-11, after NocoCRM's): the models Asset Steward's
 * conversations are offered and the Chat Agents that follow them, a work's
 * model, skills and instructions, and 表单整理's switches by form — all an
 * administrator's.
 */

describe('offeredModels', () => {
  const all = ['cloud/small', 'cloud/large', 'local/qwen'];
  it('offers every model until some are picked, the default first', () => {
    expect(
      offeredModels(all, { models: [], defaultModel: null }, 'cloud/large'),
    ).toEqual(['cloud/large', 'cloud/small', 'local/qwen']);
    expect(
      offeredModels(
        all,
        { models: ['local/qwen', 'cloud/small'], defaultModel: 'local/qwen' },
        'cloud/large',
      ),
    ).toEqual(['local/qwen', 'cloud/small']);
  });
  it('drops a model no service offers any more and a default outside', () => {
    expect(
      offeredModels(
        all,
        { models: ['gone/old', 'cloud/small'], defaultModel: 'gone/old' },
        'cloud/large',
      ),
    ).toEqual(['cloud/small']);
  });
});

function fakeAgents() {
  const agents: Agent[] = [
    {
      id: 'chat-small',
      name: 'Asset Steward',
      description: 'old',
      status: 'enabled',
      revision: 1,
      chat: {
        modelService: 'cloud',
        model: 'small',
        effort: null,
        webSearch: false,
      },
    } as Agent,
  ];
  const calls: string[] = [];
  let defaultAgentId: string | null = null;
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
    agents: {
      list: async () => agents,
      createChatAgents: async (input: {
        modelService: string;
        agents: readonly { model: string }[];
      }) => {
        for (const item of input.agents) {
          calls.push(`create ${input.modelService}/${item.model}`);
          agents.push({
            id: `chat-${item.model}`,
            name: item.model,
            description: null,
            status: 'enabled',
            revision: 1,
            chat: {
              modelService: input.modelService,
              model: item.model,
              effort: null,
              webSearch: false,
            },
          } as Agent);
        }
        return [];
      },
      update: async (
        id: string,
        _by: string,
        patch: {
          enabled: boolean;
          name?: string;
          description?: string | null;
        },
      ) => {
        calls.push(
          `${patch.enabled ? 'enable' : 'disable'} ${id}${patch.name ? ` ${patch.name}` : ''}`,
        );
        const agent = agents.find((item) => item.id === id)!;
        Object.assign(agent, {
          ...(patch.name ? { name: patch.name } : {}),
          ...(patch.description !== undefined
            ? { description: patch.description }
            : {}),
          status: patch.enabled ? 'enabled' : 'disabled',
          revision: agent.revision + 1,
        });
        return agent;
      },
    },
    chat: {
      updateSettings: async (
        _by: string,
        patch: { defaultAgentId: string },
      ) => {
        defaultAgentId = patch.defaultAgentId;
        return patch;
      },
    },
  };
  return { fake, calls, defaultAgentId: () => defaultAgentId };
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
      offered: string[];
    }>(await call('GET', 'assistant', undefined, admin));
    expect(setup.enabled).toBe(true);
    expect(setup.catalog).toEqual([
      { key: 'cloud/small', serviceTitle: 'Cloud', label: 'Small' },
      { key: 'cloud/large', serviceTitle: 'Cloud', label: 'Large' },
    ]);
    expect(setup.offered).toEqual(['cloud/small', 'cloud/large']);

    expect(
      (await call('PUT', 'assistant', { enabled: false }, admin)).status,
    ).toBe(200);
    expect((await assistantSetting(database())).enabled).toBe(false);
  });

  it('offers the models picked through the scope, leaving the Chat Agents alone', async () => {
    const saved = await call(
      'PUT',
      'assistant',
      { models: ['cloud/large'], defaultModel: 'cloud/large' },
      admin,
    );
    expect(saved.status).toBe(200);
    expect(
      await data<{ offered: string[] }>(
        await call('GET', 'assistant', undefined, admin),
      ),
    ).toMatchObject({ models: ['cloud/large'], offered: ['cloud/large'] });
    // As NocoCRM: no Chat Agent created, renamed or switched.
    expect(plugin.calls).toEqual([]);
    expect(plugin.defaultAgentId()).toBeNull();

    // A model no service offers, or a default outside those picked.
    expect(
      (await call('PUT', 'assistant', { models: ['gone/old'] }, admin)).status,
    ).toBe(400);
    expect(
      (
        await call(
          'PUT',
          'assistant',
          { models: ['cloud/large'], defaultModel: 'cloud/small' },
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
      models: ['cloud/small', 'cloud/large'],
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
});
