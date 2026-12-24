import { inventoryTotal, price } from '../../providers/itam/inventory-input.js';
import { z } from 'zod';

import {
  BILLING_CYCLES,
  BILLING_MODELS,
  ENTITLEMENT_KINDS,
  LICENSING_MODELS,
  SEAT_HOLDER_TYPES,
} from '../../providers/itam/entitlements.js';

/**
 * `/api/itam/entitlements`: both kinds of software entitlement with seat
 * operations and the audited key reveal. The schema
 * accepts the union of columns; the service checks what the kind needs.
 */
const id = z.string().min(1).max(64);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optionalText = z.string().trim().max(512).nullable().optional();

export const entitlementSchema = z.object({
  kind: z.enum(ENTITLEMENT_KINDS),
  softwareProductId: id,
  // Derived from the product; accepted so the form may send them back.
  categoryId: id.nullable().optional(),
  manufacturerId: id.nullable().optional(),
  name: z.string().trim().min(1).max(255),
  licensingModel: z.enum(LICENSING_MODELS).nullable().optional(),
  seatCount: inventoryTotal.nullable().optional(),
  productKey: z.string().max(4000).nullable().optional(),
  startDate: date.nullable().optional(),
  expiryDate: date.nullable().optional(),
  maintenanceExpiryDate: date.nullable().optional(),
  currency: z.string().trim().max(8).nullable().optional(),
  billingModel: z.enum(BILLING_MODELS).nullable().optional(),
  billingCycle: z.enum(BILLING_CYCLES).nullable().optional(),
  unitPrice: price.nullable().optional(),
  autoRenew: z.boolean().optional(),
  consoleUrl: z.string().trim().max(512).nullable().optional(),
  notes: z.string().max(20000).nullable().optional(),
  // The category's extended fields; their shape is the template's,
  // which the record cannot validate against on its own.
  attributes: z.record(z.string(), z.unknown()).nullable().optional(),
  ownerId: id.optional(),
});

export const adjustInput = z
  .object({
    quantity: z.number().int().min(-10000).max(10000),
    notes: optionalText,
  })
  .strict();
export const assignInput = z
  .object({
    seats: z
      .array(
        z.object({
          holderType: z.enum(SEAT_HOLDER_TYPES).optional(),
          holderId: id.nullable().optional(),
          account: z.string().trim().min(1).max(255).nullable().optional(),
          // A perpetual seat may carry its own key.
          productKey: z.string().trim().max(255).nullable().optional(),
        }),
      )
      .min(1)
      .max(200),
  })
  .strict();
export const reclaimInput = z
  .object({ seatIds: z.array(id).min(1).max(200) })
  .strict();
export const revealInput = z.object({ seatId: id.optional() }).strict();
export const seatKeyInput = z
  .object({ seatId: id, productKey: z.string().trim().max(255).nullable() })
  .strict();
