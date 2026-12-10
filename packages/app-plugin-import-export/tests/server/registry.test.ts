import { ServiceContainer } from '@nocobase/service-provider';
import { describe, expect, it } from 'vitest';

import { ImportExportProvider } from '../../server/providers/import-export.js';
import {
  importExportToken,
  type ImportExportCollection,
} from '../../server/tokens.js';
import { memoryImport } from '../helpers/collection.js';

const registryOf = () => {
  const container = new ServiceContainer();
  new ImportExportProvider({ container }).register();
  return container.resolve(importExportToken);
};

const products = (
  overrides: Partial<ImportExportCollection<{ actor: string }>> = {},
): ImportExportCollection<{ actor: string }> => ({
  name: 'products',
  authorize: async () => ({ actor: 'ann' }),
  import: memoryImport().definition,
  ...overrides,
});

describe('the registry', () => {
  it('holds the collections the application registers, once each', () => {
    const registry = registryOf();
    registry.register(products());
    expect(registry.names()).toEqual(['products']);
    expect(registry.get('products')?.import).toBeDefined();
    expect(() => registry.register(products())).toThrow(/already registered/);
  });

  it('removes a collection when its registration is released', () => {
    const registry = registryOf();
    const release = registry.register(products());
    release();
    expect(registry.get('products')).toBeUndefined();
    expect(registry.names()).toEqual([]);

    // Registering again works, and the stale release leaves the new one.
    const again = products({
      export: { rows: () => ({ columns: [], rows: [] }) },
    });
    const releaseAgain = registry.register(again);
    release();
    expect(registry.get('products')).toBe(again);
    releaseAgain();
    releaseAgain();
    expect(registry.get('products')).toBeUndefined();
  });

  it('refuses a collection it could not serve', () => {
    const registry = registryOf();
    expect(() => registry.register(products({ name: 'bad-name' }))).toThrow(
      /camelCase/,
    );
    expect(() =>
      registry.register(products({ import: undefined, export: undefined })),
    ).toThrow(/neither import nor export/);
    expect(() =>
      registry.register(
        products({
          import: {
            ...memoryImport().definition,
            group: { by: 'code', lines: {} },
          },
        }),
      ),
    ).toThrow(/createGroup/);
    expect(() =>
      registry.register(
        products({
          import: { ...memoryImport().definition, existing: undefined },
        }),
      ),
    ).toThrow(/existing hook/);
  });
});
