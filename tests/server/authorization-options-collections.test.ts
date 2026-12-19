import type { DatabaseManager } from '@nocobase/db';
import { expect, it, vi } from 'vitest';

const plugin = vi.hoisted(() => ({
  collections: [] as { name: string; title: unknown; fields: string[] }[],
}));
vi.mock('@nocobase/app-plugin-authorization/server/route-kit', () => ({
  authorizationOptions: () =>
    Promise.resolve({
      sections: [],
      subjectTypes: [],
      recordAccess: [],
      collections: plugin.collections,
    }),
}));

const { cachedAuthorizationOptions, withRegisteredCollections } =
  await import('../../server/providers/authorization-options.js');

type Host = Parameters<typeof withRegisteredCollections>[1];
type Options = Parameters<typeof withRegisteredCollections>[0];

// Authorization's registrations: ITAM's connection-qualified Collection, a bare one the plugin described itself,
// and one of a connection this process does not have.
const host = {
  database: {
    collections: {
      list: () => [
        {
          name: 'main.devices',
          title: { key: 'admin.authz.collections.devices', ns: 'app' },
        },
        { name: 'users', title: 'Users' },
        { name: 'archive.devices', title: 'Archived devices' },
      ],
    },
  },
} as unknown as Host;

const connections: Record<string, Record<string, unknown>> = {
  main: {
    devices: {
      fields: [
        { name: 'id', type: 'bigInt' },
        { name: 'name', type: 'string' },
        { name: 'model', type: 'belongsTo', target: 'models' },
        { name: 'modelId', type: 'bigInt' },
      ],
    },
  },
};
const database = {
  connection: (name = 'main') => {
    const collections = connections[name];
    if (!collections) throw new Error(`No connection ${name}`);
    return {
      collections: {
        get: (bare: string) => Promise.resolve(collections[bare]),
      },
    };
  },
} as unknown as DatabaseManager;

const read = (collections: Options['collections']): Options => ({
  sections: [],
  subjectTypes: [],
  recordAccess: [],
  collections,
});

it('lists a connection-qualified Collection the plugin could not describe, with its own fields', async () => {
  const users = { name: 'users', title: 'Users', fields: ['id'] };
  const options = await withRegisteredCollections(
    read([users]),
    host,
    database,
  );
  expect(options.collections).toEqual([
    users,
    {
      name: 'main.devices',
      title: {
        key: 'admin.authz.collections.devices',
        ns: 'app',
        defaultValue: 'main.devices',
      },
      // A relation is governed by a grant's relations, never by its field list.
      fields: ['id', 'name', 'modelId'],
    },
  ]);
});

it('answers the permission check from its own cached reading', async () => {
  plugin.collections = [];
  const owner = { ...host } as Host;
  const inspector = await cachedAuthorizationOptions(owner, {
    inspector: database,
  });
  expect(inspector.collections.map((item) => item.name)).toEqual([
    'main.devices',
  ]);
  // The role editor's reading is the plugin's, unchanged.
  expect((await cachedAuthorizationOptions(owner)).collections).toEqual([]);
});
