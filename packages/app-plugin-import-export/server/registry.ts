import type { ImportExportCollection, ImportExportRegistry } from './tokens.js';

/** The collections the application registered, by name. */
export function createImportExportRegistry(): ImportExportRegistry {
  const collections = new Map<string, ImportExportCollection>();
  return {
    register(collection) {
      if (!/^[a-z][a-zA-Z0-9]*$/.test(collection.name))
        throw new Error(
          `An import-export collection name is a camelCase path segment, not "${collection.name}"`,
        );
      if (collections.has(collection.name))
        throw new Error(
          `The import-export collection "${collection.name}" is already registered`,
        );
      if (!collection.import && !collection.export)
        throw new Error(
          `The import-export collection "${collection.name}" offers neither import nor export`,
        );
      if (collection.import?.group && !collection.import.createGroup)
        throw new Error(
          `The grouped import of "${collection.name}" needs a createGroup hook`,
        );
      if (collection.import?.match?.length && !collection.import.existing)
        throw new Error(
          `The import of "${collection.name}" matches records and needs an existing hook`,
        );
      const entry: ImportExportCollection = collection;
      collections.set(collection.name, entry);
      // Removes only this registration, so a stale release cannot take out
      // a collection registered again under the same name.
      return () => {
        if (collections.get(collection.name) === entry)
          collections.delete(collection.name);
      };
    },
    get: (name) => collections.get(name),
    names: () => [...collections.keys()],
  };
}
