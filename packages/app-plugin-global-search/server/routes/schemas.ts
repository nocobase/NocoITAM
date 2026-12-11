import { z } from 'zod';

import type { GlobalSearchRecordGroupResult } from '../tokens.js';

export const SearchQuery: z.ZodType<{
  q: string;
  groups?: string;
  limit: number;
}> = z.object({
  q: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .meta({ description: 'What the reader typed.' }),
  groups: z.string().max(1000).optional().meta({
    description:
      'Comma-separated group keys to search; every registered group when left out.',
  }),
  limit: z.coerce.number().int().min(1).max(50).default(5).meta({
    description: 'The most rows each group answers.',
  }),
});

export const RecordGroupSchema: z.ZodType<GlobalSearchRecordGroupResult> = z
  .object({
    key: z
      .string()
      .meta({ description: 'The group the application registered.' }),
    total: z
      .number()
      .int()
      .meta({ description: 'Every match the caller may read.' }),
    rows: z.array(z.record(z.string(), z.unknown())).meta({
      description: 'The first matches, each with an `id`.',
    }),
  })
  .meta({ ref: 'GlobalSearchRecordGroup' });
