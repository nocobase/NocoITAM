import { withinRowLimit } from '../../shared/csv.js';
import { z } from 'zod';

import type {
  RecordExportData,
  RecordImportField,
  RecordImportLabels,
  RecordImportPreview,
  RecordImportProblem,
  RecordImportReport,
  RecordImportRow,
} from '../tokens.js';

const collection = z
  .string()
  .meta({ description: 'The collection the application registered.' });

export const CollectionParam: z.ZodType<{ collection: string }> = z.object({
  collection,
});

export const ImportStepParam: z.ZodType<{
  collection: string;
  step: 'preview' | 'validate' | 'commit';
}> = z.object({
  collection,
  step: z.enum(['preview', 'validate', 'commit']).meta({
    description:
      'preview suggests a mapping, validate checks every row, commit writes the rows that pass.',
  }),
});

const LabelsSchema: z.ZodType<RecordImportLabels> = z
  .strictObject({
    fields: z.record(z.string(), z.string().max(200)).optional().meta({
      description: 'Field key → its name in the reader’s language.',
    }),
    options: z
      .record(z.string(), z.record(z.string(), z.string().max(200)))
      .optional()
      .meta({
        description:
          'Field key → option → its name in the reader’s language; `true` and `false` for a boolean.',
      }),
  })
  .meta({ ref: 'CsvImportLabels' });

export const ImportInput: z.ZodType<{
  csv: string;
  mapping?: Record<string, string | undefined>;
  labels?: RecordImportLabels;
}> = z.strictObject({
  csv: z
    .string()
    .min(1)
    .max(10_000_000)
    .refine(withinRowLimit, 'A CSV file can contain up to 5,000 data rows.')
    .meta({ description: 'The file as text, its first line the header.' }),
  mapping: z.record(z.string(), z.string().optional()).optional().meta({
    description:
      'Field key → column name; the preview’s suggestion when left out.',
  }),
  labels: LabelsSchema.optional().meta({
    description:
      'What the reader calls the fields and options, so a file in their language maps and reads.',
  }),
});

export const ExportQuery: z.ZodType<{
  columns?: string;
  layout?: 'records' | 'lines';
  [parameter: string]: unknown;
}> = z.looseObject({
  layout: z.enum(['records', 'lines']).optional().meta({
    description:
      '`lines` exports one row per line of each document, as its grouped import reads them; `records` (the default) one row per record.',
  }),
  columns: z.string().optional().meta({
    description:
      'Comma-separated columns to export; every readable column when left out. The other parameters are the application’s list filter.',
  }),
});

const FieldSchema: z.ZodType<RecordImportField> = z
  .object({
    key: z.string(),
    type: z.enum([
      'text',
      'number',
      'boolean',
      'date',
      'enum',
      'reference',
      'list',
    ]),
    required: z.boolean().optional(),
    reference: z.string().optional(),
    options: z.array(z.string()).optional(),
    aliases: z.array(z.string()).optional(),
  })
  .meta({ ref: 'CsvImportField' });

export const ImportDefinitionSchema: z.ZodType<{
  fields: RecordImportField[];
  match: string[];
  groupBy?: string;
}> = z
  .object({
    fields: z.array(FieldSchema),
    match: z.array(z.string()),
    groupBy: z.string().optional(),
  })
  .meta({ ref: 'CsvImportDefinition' });

export const ImportPreviewSchema: z.ZodType<RecordImportPreview> = z
  .object({
    columns: z.array(z.string()),
    sample: z.array(z.record(z.string(), z.string())),
    total: z.number().int(),
    fields: z.array(FieldSchema),
    mapping: z.record(z.string(), z.string().optional()),
    groupBy: z.string().optional(),
  })
  .meta({ ref: 'CsvImportPreview' });

const ProblemSchema: z.ZodType<RecordImportProblem> = z
  .object({
    code: z
      .enum([
        'required',
        'notANumber',
        'notADate',
        'notAnOption',
        'unknownItems',
        'noMatch',
        'ambiguous',
        'duplicate',
        'differs',
        'groupFailed',
        'exists',
        'conflict',
        'writeFailed',
        'cannotCreate',
        'rejected',
      ])
      .meta({
        description:
          'What went wrong; `rejected` is a refusal of the application’s, worded from `message`.',
      }),
    field: z.string().optional(),
    params: z
      .record(
        z.string(),
        z.union([z.string(), z.number(), z.array(z.string())]),
      )
      .optional(),
    message: z.string().meta({ description: 'The problem in English.' }),
  })
  .meta({ ref: 'CsvImportProblem' });

const RowSchema: z.ZodType<RecordImportRow> = z
  .object({
    line: z.number().int(),
    status: z.enum(['create', 'update', 'error', 'created', 'updated']),
    problems: z.array(ProblemSchema),
    // The values the application's fields define, of whatever type each has.
    values: z.record(z.string(), z.unknown()),
    id: z.string().optional(),
  })
  .meta({ ref: 'CsvImportRow' });

export const ImportReportSchema: z.ZodType<RecordImportReport> = z
  .object({
    total: z.number().int().meta({ description: 'The file’s rows.' }),
    creates: z.number().int().meta({
      description:
        'Records to create or created; a grouped import counts a document once.',
    }),
    updates: z.number().int(),
    errors: z.number().int().meta({ description: 'Rows with a problem.' }),
    rows: z.array(RowSchema),
  })
  .meta({ ref: 'CsvImportReport' });

export const ExportDataSchema: z.ZodType<RecordExportData> = z
  .object({
    truncated: z.boolean().optional(),
    fileName: z
      .string()
      .meta({ description: 'The file’s name without `.csv`.' }),
    columns: z.array(z.string()),
    // The cells the application's columns hold, of whatever type each has.
    rows: z.array(z.record(z.string(), z.unknown())),
  })
  .meta({ ref: 'CsvExportData' });
