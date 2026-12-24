import type { DatabaseConnection } from '@nocobase/db';
import { lockReferences } from './locks.js';

/**
 * Which records point at a master-data record, per collection; any hit
 * blocks deletion. A person is only blocked by what is still open (an
 * unreleased seat, a holding, a device assigned to them)
 * and allocation history that name them — a leaver is marked as left, not
 * deleted. Purchase orders and disposals name their 负责人 by user id,
 * which is not a person id, so they cannot be matched and do not block.
 */
export const REFERENCES: Readonly<
  Record<
    string,
    readonly {
      collection: string;
      field: string;
      /** Extra conditions; `null` means IS NULL. */
      where?: readonly { field: string; value: string | null }[];
    }[]
  >
> = {
  manufacturers: [
    { collection: 'models', field: 'manufacturerId' },
    { collection: 'softwareProducts', field: 'manufacturerId' },
    { collection: 'entitlements', field: 'manufacturerId' },
    { collection: 'devices', field: 'manufacturerId' },
    { collection: 'stockItems', field: 'manufacturerId' },
  ],
  vendors: [
    { collection: 'devices', field: 'vendorId' },
    { collection: 'devices', field: 'lenderVendorId' },
    { collection: 'purchaseOrders', field: 'vendorId' },
    { collection: 'repairs', field: 'vendorId' },
    { collection: 'disposals', field: 'recipientVendorId' },
  ],
  categories: [
    { collection: 'categories', field: 'parentId' },
    { collection: 'models', field: 'categoryId' },
    { collection: 'softwareProducts', field: 'categoryId' },
    { collection: 'entitlements', field: 'categoryId' },
    { collection: 'devices', field: 'categoryId' },
    { collection: 'stockItems', field: 'categoryId' },
  ],
  models: [
    { collection: 'devices', field: 'modelId' },
    { collection: 'stockItems', field: 'modelId' },
    { collection: 'purchaseOrderLines', field: 'modelId' },
  ],
  softwareProducts: [
    { collection: 'entitlements', field: 'softwareProductId' },
    { collection: 'purchaseOrderLines', field: 'softwareProductId' },
  ],
  locations: [
    { collection: 'locations', field: 'parentId' },
    { collection: 'devices', field: 'locationId' },
    { collection: 'people', field: 'locationId' },
    { collection: 'stockItems', field: 'locationId' },
  ],
  departments: [
    { collection: 'departments', field: 'parentId' },
    { collection: 'people', field: 'departmentId' },
    { collection: 'onboardingKits', field: 'departmentId' },
    { collection: 'devices', field: 'departmentId' },
    { collection: 'purchaseOrders', field: 'departmentId' },
  ],
  people: [
    {
      collection: 'devices',
      field: 'assigneeId',
      where: [{ field: 'assigneeType', value: 'person' }],
    },
    {
      collection: 'stockHoldings',
      field: 'holderId',
      where: [{ field: 'holderType', value: 'person' }],
    },
    {
      collection: 'entitlementSeats',
      field: 'holderId',
      where: [
        { field: 'holderType', value: 'person' },
        { field: 'releasedAt', value: null },
      ],
    },
    {
      collection: 'allocations',
      field: 'targetId',
      where: [{ field: 'targetType', value: 'person' }],
    },
  ],
};

// Use the same relationships in both directions. Lock only supplied fields
// so editing an unrelated value never depends on historical references.
export async function protectReferences(
  tx: DatabaseConnection,
  collection: string,
  values: object,
) {
  const row = values as Record<string, unknown>;
  for (const [parent, links] of Object.entries(REFERENCES)) {
    const fields = new Map<string, string>();
    for (const link of links) {
      if (link.collection !== collection) continue;
      const value = row[link.field];
      if (typeof value !== 'string' || !value) continue;
      if (
        link.where?.some(({ field, value }) => (row[field] ?? null) !== value)
      )
        continue;
      if (!fields.has(value)) fields.set(value, link.field);
    }
    if (fields.size)
      await lockReferences(
        tx,
        parent,
        [...fields.keys()],
        (id) => fields.get(id)!,
        'Referenced record not found',
      );
  }
}
