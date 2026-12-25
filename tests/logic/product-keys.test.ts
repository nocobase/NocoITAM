// @vitest-environment node
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import {
  createSecretsService,
  type SecretsConfig,
} from '@nocobase/app-server/secrets';
import { createTestDatabase } from '@nocobase/app-testing/server';
import { createMigrator } from '@nocobase/db';
import { expect, it } from 'vitest';

import {
  productKeys,
  registerProductKeyStores,
} from '../../server/providers/itam/product-keys.js';
import { timeLimit } from '../support/test-database.js';

const master = (version: number) => ({
  version,
  key: randomBytes(32).toString('hex'),
});

it(
  'upgrades both plaintext columns once and rotates them with their original row bindings',
  async () => {
    const test = await createTestDatabase({});
    try {
      const { database } = test;
      const query = database.query();
      const old = master(1);
      const current = master(2);
      const start = (secrets: SecretsConfig) =>
        createMigrator({
          database,
          packageName: 'itam',
          directory: path.resolve('database/main/migrations'),
          config: {
            get: <T>(path: string) =>
              path === 'secrets' ? (secrets as T) : undefined,
          },
        });
      await start({}).upTo('202612230001_file_ownership');
      await query
        .insertInto('entitlements')
        .values({
          id: 'same',
          softwareProductId: 'software',
          kind: 'perpetual',
          name: 'License',
          ownerId: 'owner',
          complianceStatus: 'idle',
          createdAt: new Date(),
          updatedAt: new Date(),
          productKey: 'old shared',
        })
        .execute();
      await query
        .insertInto('entitlementSeats')
        .values({
          id: 'same',
          entitlementId: 'same',
          holderType: 'person',
          assignedAt: new Date(),
          productKey: 'old seat',
        })
        .execute();
      const tables = ['entitlements', 'entitlementSeats'] as const;
      const read = () =>
        Promise.all(
          tables.map(
            async (table) =>
              (
                await query
                  .selectFrom(table)
                  .select('productKey')
                  .where('id', '=', 'same')
                  .executeTakeFirstOrThrow<{ productKey: string }>()
              ).productKey,
          ),
        );
      const original = ['old shared', 'old seat'];
      await expect(start({}).latest()).rejects.toThrow();
      expect(await read()).toEqual(original);
      const boot = () => start({ keys: [old] }).latest();
      expect((await boot()).executed).toContain(
        '202612250001_seal_product_keys',
      );
      const sealed = await read();
      expect((await boot()).executed).toEqual([]);
      expect(await read()).toEqual(sealed);
      const secrets = createSecretsService({ keys: [current, old] });
      const keys = productKeys(() => secrets);
      for (const [i, table] of tables.entries()) {
        expect(sealed[i]).not.toContain(original[i]);
        expect(keys.reveal(table, 'same', sealed[i])).toBe(original[i]);
        expect(() => keys.reveal(table, 'other', sealed[i])).toThrow();
        expect(() => keys.reveal(table, 'same', sealed[1 - i])).toThrow();
      }
      registerProductKeyStores(secrets, () => database.connection());
      expect(secrets.stores()).toHaveLength(2);
      const context = { secrets, batchSize: 1, dryRun: false };
      for (const store of secrets.stores()) {
        expect(await store.status(context)).toMatchObject({
          total: 1,
          needsReseal: 1,
        });
        expect(await store.reseal(context)).toEqual({ resealed: 1, failed: 0 });
        expect(await store.status(context)).toMatchObject({
          byVersion: { 2: 1 },
          needsReseal: 0,
        });
      }
      const rotated = await read();
      const onlyCurrent = productKeys(() =>
        createSecretsService({ keys: [current] }),
      );
      expect(
        tables.map((table, i) => onlyCurrent.reveal(table, 'same', rotated[i])),
      ).toEqual(original);
      await expect(start({ keys: [current] }).rollback()).rejects.toThrow(
        /Cannot roll back/,
      );
      expect(await read()).toEqual(rotated);
    } finally {
      await test.destroy();
    }
  },
  timeLimit(30000),
);
