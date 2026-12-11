import { ServiceContainer } from '@nocobase/service-provider';
import { describe, expect, it } from 'vitest';

import { GlobalSearchProvider } from '../../server/providers/global-search.js';
import {
  globalSearchToken,
  type GlobalSearchGroup,
} from '../../server/tokens.js';

const registryOf = () => {
  const container = new ServiceContainer();
  new GlobalSearchProvider({ container }).register();
  return container.resolve(globalSearchToken);
};

const group = (key: string): GlobalSearchGroup => ({
  key,
  search: async () => ({ total: 0, rows: [] }),
});

describe('the registry', () => {
  it('keeps the groups in the order they were registered, once each', () => {
    const registry = registryOf();
    registry.register(group('people'));
    registry.register(group('devices'));
    expect(registry.groups().map((entry) => entry.key)).toEqual([
      'people',
      'devices',
    ]);
    expect(() => registry.register(group('people'))).toThrow(
      /already registered/,
    );
  });

  it('refuses a key that is not camelCase', () => {
    expect(() => registryOf().register(group('purchase-orders'))).toThrow(
      /camelCase/,
    );
  });

  it('removes a group when its registration is released, and only that one', () => {
    const registry = registryOf();
    const release = registry.register(group('people'));
    release();
    expect(registry.groups()).toEqual([]);
    const again = group('people');
    registry.register(again);
    release();
    expect(registry.groups()).toEqual([again]);
  });
});
