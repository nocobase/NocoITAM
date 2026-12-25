import {
  createSecretsTableStore,
  isSecretsError,
  type SecretsService,
} from '@nocobase/app-server/secrets';
import { BusinessRuleError } from './errors.js';

const tables = ['entitlements', 'entitlementSeats'] as const;
type Table = (typeof tables)[number];
const purpose = 'itam/product-key';
const binding = (table: Table, id: string) => ({ purpose, aad: [table, id] });

export function registerProductKeyStores(
  secrets: SecretsService,
  connection: Parameters<typeof createSecretsTableStore>[0]['connection'],
) {
  for (const table of tables)
    secrets.registerStore(
      createSecretsTableStore({
        name: 'itam/' + table,
        table,
        connection,
        columns: [
          {
            column: 'productKey',
            purpose,
            aad: (row) => binding(table, String(row.id)).aad,
          },
        ],
      }),
    );
}

export function productKeys(resolve: () => SecretsService) {
  function transform(
    operation: 'seal' | 'open',
    table: Table,
    id: string,
    value: string | undefined | null,
  ) {
    if (!value) return null;
    try {
      return resolve()[operation](value, binding(table, id));
    } catch {
      throw new BusinessRuleError(
        'Cannot access the product key. Check the server master keys (secrets.keys).',
        'entitlements.productKeyUnavailable',
      );
    }
  }
  return {
    seal: transform.bind(null, 'seal'),
    reveal: transform.bind(null, 'open'),
    // Randomized ciphertext cannot tell whether a submitted value changed.
    // A write gets only the comparison result, never the previous value.
    changed(
      table: Table,
      id: string,
      stored: string | undefined,
      next: string | null,
    ) {
      if (!stored || !next) return Boolean(stored) !== Boolean(next);
      try {
        return resolve().open(stored, binding(table, id)) !== next;
      } catch (error) {
        // Losing the old master key must not block an explicit replacement.
        // The new value still has to seal successfully before it is written.
        if (isSecretsError(error)) return true;
        throw error;
      }
    },
  };
}
