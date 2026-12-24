import {
  inventoryTotal,
  price,
  lineQuantity,
} from '../../providers/itam/inventory-input.js';
import { z } from 'zod';
import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import { UnauthorizedFieldsError } from '../../providers/itam/errors.js';
const id = z.string().min(1).max(64);
export const receiveSchema = z
  .object({
    lineId: id,
    quantity: lineQuantity,
    notes: z.string().max(2000).nullable().optional(),
    serialNos: z.array(z.string().max(128)).max(10000).optional(),
    locationId: id.optional(),
    stockItemId: id.nullable().optional(),
    entitlementId: id.nullable().optional(),
    extra: z
      .looseObject({
        unitPrice: price.nullable().optional(),
        minimumQuantity: inventoryTotal.optional(),
      })
      .optional(),
  })
  .strict();

export async function checkReceiptCosts(
  read: () => Promise<DatabaseAuthorizationConditions>,
  receipts: readonly z.infer<typeof receiveSchema>[],
) {
  if (!receipts.some((receipt) => receipt.extra?.unitPrice !== undefined))
    return;
  const access = await read();
  const fields = access.fieldAccess?.output ?? '*';
  if (fields !== '*' && !fields.includes('unitPrice'))
    throw new UnauthorizedFieldsError(['extra.unitPrice']);
}
