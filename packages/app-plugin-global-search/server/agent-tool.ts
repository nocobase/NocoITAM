import type {
  OnlineAgentJson,
  OnlineAgentToolContext,
} from '@nocobase/app-plugin-agents/server/online-agent';
import type { ServiceContainer } from '@nocobase/service-provider';
import { z } from 'zod';

import { GLOBAL_SEARCH_TOOL, globalSearchToken } from './tokens.js';

/**
 * The tools a native conversation has when no scope names any — the Agents
 * plugin's own default (`configuration.ts` there). The plugin's scope keeps
 * them beside the search, since a scope's list replaces the one before it.
 */
const AGENTS_DEFAULT_TOOLS = ['bash', 'skill'] as const;

const ROWS = 10;

const SearchToolInput = z.object({
  q: z.string().trim().min(1).max(100),
  groups: z.array(z.string().max(64)).max(50).optional(),
  limit: z.number().int().min(1).max(20).optional(),
});

/**
 * Gives the Agents plugin's native conversations `GLOBAL_SEARCH_TOOL`, a
 * keyword search over the registered groups for the person chatting, when
 * that plugin is registered; a no-op otherwise. The tool is always
 * registered; a global scope offers it while `offerAgentTool` leaves it on.
 * The Agents plugin is an optional peer, so it is loaded here rather than
 * imported where the plugin starts.
 */
export async function registerGlobalSearchTool(
  container: ServiceContainer,
): Promise<void> {
  const agentsModule =
    await import('@nocobase/app-plugin-agents/server/tokens').catch(
      () => undefined,
    );
  if (!agentsModule || !container.has(agentsModule.agentsToken)) return;
  const configurator = container.resolve(agentsModule.agentsToken).onlineAgent
    .configurator;
  const registry = container.resolve(globalSearchToken);

  configurator.registerTool<z.infer<typeof SearchToolInput>, OnlineAgentJson>(
    GLOBAL_SEARCH_TOOL,
    {
      version: '1',
      // Resolved on the first conversation, after every provider's `boot()`
      // registered its groups, so the description names them.
      definition: () => ({
        description: `Finds records by keywords in the lists the reader may read: ${registry
          .groups()
          .map((group) =>
            group.description
              ? `${group.key} (${group.description})`
              : group.key,
          )
          .join(
            ', ',
          )}. \`q\` is matched word by word against what identifies a record — its number, name or other text. \`groups\` narrows it to some lists. Each list that matched answers how many records match and its first \`limit\` (default ${ROWS}); a list the reader may not read, or with no match, is left out. It finds by words only: it cannot filter by a field, a status or a date.`,
        inputSchema: SearchToolInput,
        execute: async ({ q, groups, limit }, options) => {
          const context = (
            options as unknown as { context: OnlineAgentToolContext }
          ).context;
          try {
            const found = await registry.search(
              { userId: String(context.user.id) },
              q,
              { ...(groups ? { groups } : {}), limit: limit ?? ROWS },
            );
            return JSON.parse(JSON.stringify(found)) as OnlineAgentJson;
          } catch (error) {
            return {
              error: {
                message: error instanceof Error ? error.message : String(error),
              },
            };
          }
        },
        // The page sees what was searched and how many each list found,
        // never the rows: the answer says what the person needs of them.
        public: {
          input: ({ q, groups }) => ({ q, ...(groups ? { groups } : {}) }),
          output: (value) =>
            Array.isArray(value)
              ? value.map((group) => {
                  const found = group as { key?: unknown; total?: unknown };
                  return {
                    key: String(found.key),
                    total: Number(found.total),
                  };
                })
              : value,
        },
      }),
    },
  );
  configurator.registerOnlineAgentGlobalScope(() =>
    registry.agentToolOffered()
      ? { tool: [...AGENTS_DEFAULT_TOOLS, GLOBAL_SEARCH_TOOL] }
      : {},
  );
}
