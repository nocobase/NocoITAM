import { z } from 'zod';

import {
  REPAIR_DISPOSITIONS,
  REPAIR_QUOTE_DECISIONS,
  REPAIR_FAULT_CATEGORIES,
  REPAIR_METHODS,
  REPAIR_RECOMMENDATIONS,
  REPAIR_RESULTS,
} from '../../providers/itam/repairs.js';

/** `/api/itam/repairs`: CRUD filtered by device / vendor, plus completion. */
const id = z.string().min(1).max(64);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const repairSchema = z.object({
  deviceId: id,
  method: z.enum(REPAIR_METHODS),
  vendorId: id.nullable().optional(),
  faultDescription: z.string().trim().min(1).max(20000),
  // Required from 2026-10-20: every repair says what kind of fault it is.
  faultCategory: z.enum(REPAIR_FAULT_CATEGORIES),
  sentAt: date.optional(),
  expectedReturnAt: date.nullable().optional(),
  cost: z.number().min(0).nullable().optional(),
  currency: z.string().trim().max(8).nullable().optional(),
  notes: z.string().max(20000).nullable().optional(),
  // Who is responsible for it, and so who may finish it. Left out, it is
  // whoever files the repair.
  ownerId: id.nullable().optional(),
});

export const completeSchema = z
  .object({
    result: z.enum(
      REPAIR_RESULTS.filter((r) => r !== 'inProgress') as [
        'repaired',
        'unrepairable',
        'replaced',
        'cancelled',
        'scrapped',
      ],
    ),
    actualReturnAt: date.optional(),
    cost: z.number().min(0).nullable().optional(),
    currency: z.string().trim().max(8).nullable().optional(),
    notes: z.string().max(20000).nullable().optional(),
    disposition: z.enum(REPAIR_DISPOSITIONS).optional(),
  })
  .strict();

export const repairUpdateSchema = repairSchema
  .omit({ deviceId: true })
  .extend({
    // Corrections to a finished repair: the outcome and when it came back.
    result: z.enum(
      REPAIR_RESULTS.filter((value) => value !== 'inProgress') as [
        string,
        ...string[],
      ],
    ),
    actualReturnAt: date,
    // The vendor's quote while the device is away (2026-10-23), with
    // what Asset Steward advised at that price and what was decided.
    quoteAmount: z.number().min(0).nullable(),
    quoteNotes: z.string().max(20000).nullable(),
    quotedAt: date.nullable(),
    quoteRecommendation: z.enum(REPAIR_RECOMMENDATIONS).nullable(),
    quoteReasons: z.string().max(2000).nullable(),
    quoteDecision: z.enum(REPAIR_QUOTE_DECISIONS).nullable(),
  })
  .partial();
