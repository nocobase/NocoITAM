import {
  createSecretsService,
  type SecretsConfig,
} from '@nocobase/app-server/secrets';
import { defineMigration, type MigrationDefinition } from '@nocobase/db';

const tables = ['entitlements', 'entitlementSeats'] as const;

// The migrator serializes instances and commits the data with the migration
// record. Every old key is plaintext, even one shaped like an envelope.
const migration: MigrationDefinition = defineMigration({
  name: '202612250001_seal_product_keys',
  async up({ query, config }) {
    const secrets = createSecretsService(
      config.get<SecretsConfig>('secrets') ?? {},
    );
    for (const table of tables) {
      let after: string | undefined;
      for (;;) {
        let page = query
          .selectFrom(table)
          .select(['id', 'productKey'])
          .where('productKey', 'is not', null);
        if (after !== undefined) page = page.where('id', '>', after);
        const rows = await page
          .orderBy('id', 'asc')
          .limit(200)
          .execute<{ id: string; productKey: string }>();
        if (!rows.length) break;
        for (const { id, productKey } of rows) {
          const sealed = productKey
            ? secrets.seal(productKey, {
                purpose: 'itam/product-key',
                aad: [table, id],
              })
            : null;
          await query
            .updateTable(table)
            .set({ productKey: sealed })
            .where('id', '=', id)
            .execute();
          after = id;
        }
      }
    }
  },
  async down({ query }) {
    // Never expose keys to an older application or leave ciphertext that
    // a later up would mistakenly encrypt a second time.
    for (const table of tables) {
      if (
        await query
          .selectFrom(table)
          .select('id')
          .where('productKey', 'is not', null)
          .executeTakeFirst()
      )
        throw new Error(
          'Cannot roll back product key encryption while product keys exist.',
        );
    }
  },
});
export default migration;
