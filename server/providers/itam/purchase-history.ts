import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import type { DatabaseManager } from '@nocobase/db';

import { compileAuthzScope, outputFields } from './authz-filter.js';
import { decodeRow, type Row } from './collection-query.js';

/** Receipts belong to the visible item. Only the price comes from the order line. */
export async function purchaseHistory(
  database: DatabaseManager,
  type: 'entitlement' | 'stockItem',
  id: string,
  lineAccess: DatabaseAuthorizationConditions | undefined,
): Promise<readonly Row[]> {
  let query = database
    .query()
    .selectFrom('purchaseReceipts')
    .innerJoin(
      'purchaseOrders',
      'purchaseOrders.id',
      'purchaseReceipts.purchaseOrderId',
    )
    .select([
      'purchaseReceipts.id as id',
      'purchaseReceipts.quantity as quantity',
      'purchaseReceipts.createdAt as receivedAt',
      'purchaseOrders.id as purchaseOrderId',
      'purchaseOrders.orderNo as orderNo',
      'purchaseOrders.reason as reason',
      'purchaseOrders.status as status',
      'purchaseOrders.vendorId as vendorId',
      'purchaseOrders.orderedAt as orderedAt',
      'purchaseOrders.currency as currency',
    ])
    .where('purchaseReceipts.generatedType', '=', type)
    .where('purchaseReceipts.generatedId', '=', id)
    .orderBy('purchaseReceipts.createdAt', 'desc');

  if (lineAccess && outputFields(['unitPrice'], lineAccess).length) {
    query = query
      .leftJoin('purchaseOrderLines', (join) => {
        if (lineAccess.scope === true) {
          return join.onRef(
            'purchaseOrderLines.id',
            '=',
            'purchaseReceipts.lineId',
          );
        }
        // Resolve the unique line ID inside its scope. A missing match
        // leaves the receipt visible without a price.
        return join.on((eb) =>
          eb(
            'purchaseOrderLines.id',
            '=',
            eb
              .selectFrom('purchaseOrderLines')
              .select('id')
              .whereRef('id', '=', 'purchaseReceipts.lineId')
              .where((filter) => compileAuthzScope(filter, lineAccess.scope)),
          ),
        );
      })
      .select([
        'purchaseOrderLines.id as pricedLineId',
        'purchaseOrderLines.unitPrice as unitPrice',
      ]);
  }
  const rows = await query.execute<Row>();
  return rows.map(({ pricedLineId, unitPrice, ...receipt }) =>
    decodeRow(pricedLineId == null ? receipt : { ...receipt, unitPrice }),
  );
}
