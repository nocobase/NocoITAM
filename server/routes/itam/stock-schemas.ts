import { inventoryTotal } from '../../providers/itam/inventory-input.js';
import { z } from 'zod';

import {
  HOLDER_TYPES,
  STOCK_ADJUST_REASONS,
  STOCK_KINDS,
} from '../../providers/itam/stock.js';

/** `/api/itam/stock`: accessories, consumables and components. */
const id = z.string().min(1).max(64);
const optionalText = z.string().trim().max(512).nullable().optional();

export const stockSchema = z.object({
  kind: z.enum(STOCK_KINDS),
  name: z.string().trim().min(1).max(255),
  // Follows the model, as on devices: the service reads it from the model,
  // so the create dialog, which no longer shows it, need not send it.
  categoryId: id.optional(),
  modelId: id,
  manufacturerId: id.nullable().optional(),
  locationId: id,
  totalQuantity: inventoryTotal.optional(),
  minimumQuantity: inventoryTotal.optional(),
  notes: z.string().max(20000).nullable().optional(),
  // The category's extended fields; their shape is the template's,
  // which the record cannot validate against on its own.
  attributes: z.record(z.string(), z.unknown()).nullable().optional(),
  ownerId: id.optional(),
});

export const quantityInput = z.object({
  holderType: z.enum(HOLDER_TYPES),
  holderId: id,
  quantity: z.number().int().min(1).max(10000),
  notes: optionalText,
});

export const stockInInput = z
  .object({
    quantity: z.number().int().min(1).max(10000),
    notes: optionalText,
    purchaseOrderId: id.nullable().optional(),
  })
  .strict();
export const adjustInput = z
  .object({
    quantity: z.number().int().min(-10000).max(10000),
    reason: z.enum(STOCK_ADJUST_REASONS),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();
