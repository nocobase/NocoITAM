import { checkViewQuery } from '@nocobase/app-plugin-table-views/shared';
import { expect, it } from 'vitest';

import { DEVICE_FIELDS } from '../../client/lib/itam/devices.js';
import { ENTITLEMENT_FIELDS } from '../../client/lib/itam/entitlements.js';
import type { FieldDefinition } from '../../client/lib/itam/fields.js';
import { masterDataByName } from '../../client/lib/itam/master-data.js';
import {
  AUDIT_TASK_FIELDS,
  DISPOSAL_FIELDS,
  REPAIR_FIELDS,
} from '../../client/lib/itam/operations.js';
import { PO_FIELDS } from '../../client/lib/itam/procurement.js';
import { stockFields } from '../../client/lib/itam/stock.js';
import { ITAM_COLLECTIONS } from '../../server/providers/itam/collections.js';
import { LIST_TABLES } from '../../server/providers/itam/list-tables.js';

// The browser and the list routes check table settings against one
// declaration; these hold it to the pages' fields and the Collections.

const PAGE_FIELDS: Readonly<Record<string, readonly FieldDefinition[]>> = {
  devices: DEVICE_FIELDS,
  accessories: stockFields('accessory'),
  consumables: stockFields('consumable'),
  components: stockFields('component'),
  entitlements: ENTITLEMENT_FIELDS,
  purchaseOrders: PO_FIELDS,
  repairs: REPAIR_FIELDS,
  disposals: DISPOSAL_FIELDS,
  auditTasks: AUDIT_TASK_FIELDS,
};

const fieldsOf = (name: string) =>
  PAGE_FIELDS[name] ?? masterDataByName(name)?.fields ?? [];

it.each(Object.entries(LIST_TABLES))(
  '%s declares only its own stored columns',
  (name, table) => {
    const collection = ITAM_COLLECTIONS.find(
      (entry) => entry.name === table.collection,
    )!;
    const columns = fieldsOf(name).filter((field) => field.column);
    for (const [key, declared] of Object.entries(table.source.fields)) {
      const reference = collection.sortByReference?.[key];
      if (reference) {
        // Listed in the name's column, and sorted by only.
        expect(declared.filter).toBeUndefined();
        continue;
      }
      expect(collection.fields).toContain(key);
      const column = columns.find((field) => field.key === key);
      expect(column).toMatchObject({ key });
      if (declared.type === 'enum')
        expect(declared.values).toEqual(
          column!.options!.map((option) => option.value),
        );
    }
    // A column left out of the declaration loses its sort: only references,
    // lists of values and calculated figures may be.
    for (const field of columns) {
      if (field.type === 'reference' || field.type === 'multiselect') continue;
      if (!collection.fields.includes(field.key)) continue;
      if (table.source.fields.manufacturerName && field.key === 'name')
        continue;
      expect(Object.keys(table.source.fields)).toContain(field.key);
    }
  },
);

it('refuses a field a list does not declare', () => {
  const { source } = LIST_TABLES.devices;
  expect(
    checkViewQuery(source, {
      filters: [{ field: 'purchasePrice', op: 'gte', value: 1 }],
      sort: [],
    }),
  ).toEqual({ field: 'purchasePrice', reason: 'notAllowed' });
});
