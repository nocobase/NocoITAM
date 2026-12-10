// @vitest-environment node
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import type { WebSearchResult } from '@nocobase/app-plugin-agents/shared/web-search';
import { ServiceContainer } from '@nocobase/service-provider';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  searchWeb,
  webSearchAvailable,
} from '../../server/providers/itam/web-search.js';
import { aiRoutes } from '../../server/routes/itam/ai.js';
import { createTestApp, json, type TestApp } from '../support/test-app.js';

// What the model was asked, and its answer: a model reading citing one page
// the search found and one it did not.
const model = vi.hoisted(() => ({ asked: [] as string[] }));
vi.mock('../../server/providers/itam/ai-model.js', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../server/providers/itam/ai-model.js')
  >()),
  openSession: async () => ({
    model: { modelService: 'main', model: 'chat-1' },
    ask: async () => '',
    askJson: async (content: string) => {
      model.asked.push(content);
      return {
        reading: {
          name: 'OptiPlex 7010 SFF',
          manufacturerName: 'Dell',
          warrantyMonths: 36,
          sources: [
            { title: 'Dell', url: 'https://www.dell.com/optiplex-7010' },
            { title: 'Made up', url: 'https://example.com/invented' },
          ],
        },
        said: 'Check the category.',
      };
    },
  }),
  readSkill: async () => '',
}));

type SearchRequest = {
  model: { modelService: string; model: string };
  queries: readonly string[];
  source: string;
};
let searches: SearchRequest[];
let answer: () => Promise<WebSearchResult>;
/** Whether the model can search, read at each call. */
let searching = true;

/** The Agents plugin as the web search reads it: a model that can search, or not. */
function agentsWith(canSearch: boolean) {
  return {
    models: {
      services: {
        defaults: async () => ({
          chat: null,
          effectiveChat: { modelService: 'main', model: 'chat-1' },
        }),
        capabilities: async () => ({ webSearch: canSearch && searching }),
      },
      gateway: {
        catalog: async () => ({ defaultModel: null }),
        search: async (request: SearchRequest) => {
          searches.push(request);
          return answer();
        },
      },
    },
  };
}

const found: WebSearchResult = {
  results: [
    {
      query: 'Dell OptiPlex',
      status: 'success',
      findings: '- OptiPlex 7010 SFF, 3-year warranty.',
      sources: [
        { title: 'Dell', url: 'https://www.dell.com/optiplex-7010' },
        { title: 'Dell again', url: 'https://www.dell.com/optiplex-7010' },
        { title: '', url: 'ftp://files.example/a' },
      ],
    },
    { query: 'Dell OptiPlex official', status: 'failed', reason: 'noEvidence' },
  ],
};

beforeEach(() => {
  searches = [];
  searching = true;
  answer = async () => found;
});
afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * Searching the web through the Agents plugin's native web search
 * (2026-12-10), with ITAM's model when the plugin can search with it.
 */
describe('web search', () => {
  const container = (canSearch: boolean) => {
    const services = new ServiceContainer();
    services.instance(agentsToken, agentsWith(canSearch) as never);
    return services;
  };

  it('needs a model the plugin can search with', async () => {
    expect(await webSearchAvailable(container(false))).toBe(false);
    await expect(searchWeb(container(false), ['Dell'])).rejects.toMatchObject({
      rule: 'WEB_SEARCH_UNAVAILABLE',
    });
    expect(searches).toEqual([]);
    expect(await webSearchAvailable(container(true))).toBe(true);
  });

  it("searches with ITAM's model and keeps what each query found, with its pages once", async () => {
    const results = await searchWeb(container(true), [
      '  Dell   OptiPlex ',
      'Dell OptiPlex',
      'x'.repeat(200),
    ]);
    expect(searches[0]).toMatchObject({
      model: { modelService: 'main', model: 'chat-1' },
      queries: ['Dell OptiPlex', 'x'.repeat(128)],
      source: 'agents.webSearch',
    });
    expect(results).toEqual([
      {
        query: 'Dell OptiPlex',
        findings: '- OptiPlex 7010 SFF, 3-year warranty.',
        pages: [
          {
            title: 'Dell',
            url: 'https://www.dell.com/optiplex-7010',
            site: 'dell.com',
          },
        ],
      },
    ]);
  });

  it('says why a search could not run', async () => {
    answer = () => Promise.reject(new Error('quota'));
    await expect(searchWeb(container(true), ['Dell'])).rejects.toMatchObject({
      rule: 'WEB_SEARCH_FAILED',
    });
  });
});

describe('AI 整理 of a model, with the web', () => {
  let app: TestApp;

  beforeEach(async () => {
    model.asked = [];
    app = await createTestApp({ seeds: true });
    app.container.instance(agentsToken, agentsWith(true) as never);
    await app.mount(aiRoutes);
  });
  afterEach(async () => {
    await app.destroy();
  });

  it('hands the model what the search found, and keeps only the sources it found', async () => {
    const response = await app.request('/api/itam/ai/read', {
      ...json({
        task: 'model',
        material: 'Dell OptiPlex 7010 SFF',
        context: { categories: [] },
        language: 'en-US',
      }),
      user: 'mia',
      role: 'manager',
    });
    expect(response.status).toBe(200);
    const { data } = (await response.json()) as {
      data: { reading: { sources: { url: string }[] }; searched: boolean };
    };
    expect(data.searched).toBe(true);
    expect(searches[0].queries).toEqual([
      'Dell OptiPlex 7010 SFF',
      'Dell OptiPlex 7010 SFF official specifications',
    ]);
    expect(data.reading.sources.map((source) => source.url)).toEqual([
      'https://www.dell.com/optiplex-7010',
    ]);
    expect(model.asked[0]).toContain('"web":[');
    expect(model.asked[0]).toContain('This time you can use the web');
  });

  it('reads without the web when the default model cannot search', async () => {
    searching = false;
    const response = await app.request('/api/itam/ai/read', {
      ...json({
        task: 'model',
        material: 'Dell OptiPlex 7010 SFF',
        context: { categories: [] },
        language: 'en-US',
      }),
      user: 'mia',
      role: 'manager',
    });
    const { data } = (await response.json()) as { data: { searched: boolean } };
    expect(data.searched).toBe(false);
    expect(searches).toEqual([]);
    expect(model.asked[0]).toContain('You cannot search the web this time');
  });
});
