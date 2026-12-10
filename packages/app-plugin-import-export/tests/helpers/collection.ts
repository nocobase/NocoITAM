import type { RecordImportDefinition } from '../../server/tokens.js';

/** What the hooks of `memoryImport` were asked to write. */
export interface Written {
  readonly created: Record<string, unknown>[];
  readonly updated: { id: string; values: Record<string, unknown> }[];
  readonly groups: {
    header: Record<string, unknown>;
    lines: Record<string, unknown>[];
  }[];
}

/**
 * An import over in-memory records: categories to reference by name and
 * products to match by code.
 */
export function memoryImport(
  overrides: Partial<RecordImportDefinition<{ actor: string }>> = {},
): { definition: RecordImportDefinition<{ actor: string }>; written: Written } {
  const written: Written = { created: [], updated: [], groups: [] };
  const definition: RecordImportDefinition<{ actor: string }> = {
    fields: [
      { key: 'code', type: 'text', required: true, aliases: ['sku'] },
      { key: 'name', type: 'text', required: true, aliases: ['product name'] },
      {
        key: 'categoryId',
        type: 'reference',
        reference: 'categories',
        aliases: ['category'],
      },
      { key: 'price', type: 'number' },
      { key: 'active', type: 'boolean' },
      { key: 'launchedOn', type: 'date' },
      { key: 'kind', type: 'enum', options: ['good', 'service'] },
      { key: 'tags', type: 'list', options: ['new', 'sale'] },
    ],
    match: ['code'],
    defaults: { source: 'import' },
    lookup: async (collection) =>
      collection === 'categories'
        ? [
            { id: 'c1', names: ['Office Supplies'] },
            { id: 'c2', names: ['Москва склад'] },
          ]
        : [],
    existing: async () => [{ id: 'p1', code: 'A-1' }],
    create: async (values) => {
      written.created.push({ ...values });
      return { id: `new-${written.created.length}` };
    },
    update: async (id, values) => {
      written.updated.push({ id, values: { ...values } });
    },
    ...overrides,
  };
  return { definition, written };
}
