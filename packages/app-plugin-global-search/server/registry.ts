import type { GlobalSearchRecordGroupResult } from '../shared/global-search.js';
import type { GlobalSearchGroup, GlobalSearchRegistry } from './tokens.js';

/** The groups the application registered, in their order. */
export function createGlobalSearchRegistry(): GlobalSearchRegistry {
  const groups = new Map<string, GlobalSearchGroup>();
  let agentTool = true;
  return {
    register(group) {
      if (!/^[a-z][a-zA-Z0-9]*$/.test(group.key))
        throw new Error(
          `A global search group key is camelCase, not "${group.key}"`,
        );
      if (groups.has(group.key))
        throw new Error(
          `The global search group "${group.key}" is already registered`,
        );
      const entry: GlobalSearchGroup = group;
      groups.set(group.key, entry);
      // Removes only this registration, so a stale release cannot take out
      // a group registered again under the same key.
      return () => {
        if (groups.get(group.key) === entry) groups.delete(group.key);
      };
    },
    groups: () => [...groups.values()],
    async search(reader, term, { groups: only, limit }) {
      const wanted = only ? new Set(only) : undefined;
      const found = await Promise.all(
        [...groups.values()]
          .filter((group) => !wanted || wanted.has(group.key))
          .map(
            async (
              group,
            ): Promise<GlobalSearchRecordGroupResult | undefined> => {
              const matches = await group.search(reader, term, limit);
              return matches && matches.total > 0
                ? {
                    key: group.key,
                    total: matches.total,
                    rows: matches.rows.slice(0, limit),
                  }
                : undefined;
            },
          ),
      );
      return found.filter(
        (group): group is GlobalSearchRecordGroupResult => group !== undefined,
      );
    },
    offerAgentTool(offer) {
      agentTool = offer;
    },
    agentToolOffered: () => agentTool,
  };
}
