import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { ServiceContainer } from '@nocobase/service-provider';
import { describe, expect, it } from 'vitest';

import { GlobalSearchProvider } from '../../server/providers/global-search.js';
import {
  GLOBAL_SEARCH_TOOL,
  globalSearchToken,
  type GlobalSearchRegistry,
} from '../../server/tokens.js';

interface Registered {
  readonly name: string;
  readonly options: {
    readonly version: string;
    readonly definition: () => {
      readonly description: string;
      readonly execute: (input: unknown, options: unknown) => Promise<unknown>;
      readonly public: {
        input(value: unknown): unknown;
        output(value: unknown): unknown;
      };
    };
  };
}

/** The Agents plugin's configurator, recording what the plugin gives it. */
const agentsStub = () => {
  const tools: Registered[] = [];
  const scopes: (() => unknown)[] = [];
  return {
    tools,
    scopes,
    service: {
      onlineAgent: {
        configurator: {
          registerTool: (name: string, options: Registered['options']) =>
            tools.push({ name, options }),
          registerOnlineAgentGlobalScope: (scope: () => unknown) =>
            scopes.push(scope),
        },
      },
    },
  };
};

const start = async (
  withAgents: boolean,
): Promise<{
  registry: GlobalSearchRegistry;
  agents: ReturnType<typeof agentsStub>;
}> => {
  const container = new ServiceContainer();
  const agents = agentsStub();
  if (withAgents) container.instance(agentsToken, agents.service as never);
  const provider = new GlobalSearchProvider({ container });
  provider.register();
  const registry = container.resolve(globalSearchToken);
  // Groups come from the application's providers, which boot after the
  // plugin's: the tool's description is read on its first use.
  await provider.boot();
  registry.register({
    key: 'people',
    description: 'employees',
    search: async (reader, term, limit) => {
      const rows = [
        { id: 1, name: 'Ann Lee' },
        { id: 2, name: 'Bo Annis' },
      ].filter((row) => row.name.toLowerCase().includes(term));
      return { total: rows.length, rows: rows.slice(0, limit) };
    },
  });
  registry.register({
    key: 'secrets',
    search: async (reader) =>
      reader.userId === 'ann'
        ? { total: 1, rows: [{ id: 's1', name: 'Ann’s safe' }] }
        : null,
  });
  return { registry, agents };
};

const run = (
  agents: ReturnType<typeof agentsStub>,
  input: unknown,
  user = 'bo',
) =>
  agents.tools[0]!.options.definition().execute(input, {
    context: { user: { id: user } },
  });

describe('the agent tool', () => {
  it('is not offered without the Agents plugin', async () => {
    const { agents } = await start(false);
    expect(agents.tools).toEqual([]);
    expect(agents.scopes).toEqual([]);
  });

  it('is registered with the groups it searches, and offered with the default tools', async () => {
    const { agents } = await start(true);
    expect(agents.tools.map((tool) => tool.name)).toEqual([GLOBAL_SEARCH_TOOL]);
    expect(agents.tools[0]!.options.definition().description).toContain(
      'people (employees), secrets',
    );
    expect(agents.scopes[0]!()).toEqual({
      tool: ['bash', 'skill', GLOBAL_SEARCH_TOOL],
    });
  });

  it('leaves the tools alone once the application turns it off', async () => {
    const { registry, agents } = await start(true);
    registry.offerAgentTool(false);
    expect(agents.scopes[0]!()).toEqual({});
  });

  it('searches as the person chatting, leaving out what they may not read', async () => {
    const { agents } = await start(true);
    expect(await run(agents, { q: 'ann' })).toEqual([
      {
        key: 'people',
        total: 2,
        rows: [
          { id: 1, name: 'Ann Lee' },
          { id: 2, name: 'Bo Annis' },
        ],
      },
    ]);
    expect(await run(agents, { q: 'ann', limit: 1 }, 'ann')).toEqual([
      { key: 'people', total: 2, rows: [{ id: 1, name: 'Ann Lee' }] },
      { key: 'secrets', total: 1, rows: [{ id: 's1', name: 'Ann’s safe' }] },
    ]);
    expect(await run(agents, { q: 'ann', groups: ['secrets'] })).toEqual([]);
  });

  it('shows the page what was searched and the counts, never the rows', async () => {
    const { agents } = await start(true);
    const view = agents.tools[0]!.options.definition().public;
    expect(view.input({ q: 'ann', limit: 3 })).toEqual({ q: 'ann' });
    expect(view.output(await run(agents, { q: 'ann' }, 'ann'))).toEqual([
      { key: 'people', total: 2 },
      { key: 'secrets', total: 1 },
    ]);
  });

  it('answers a failing group as an error the model can read', async () => {
    const { registry, agents } = await start(true);
    registry.register({
      key: 'broken',
      search: async () => {
        throw new Error('The list is unavailable.');
      },
    });
    expect(await run(agents, { q: 'ann' })).toEqual({
      error: { message: 'The list is unavailable.' },
    });
  });
});
