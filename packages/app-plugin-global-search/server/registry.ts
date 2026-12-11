import type { GlobalSearchGroup, GlobalSearchRegistry } from './tokens.js';

/** The groups the application registered, in their order. */
export function createGlobalSearchRegistry(): GlobalSearchRegistry {
  const groups = new Map<string, GlobalSearchGroup>();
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
  };
}
