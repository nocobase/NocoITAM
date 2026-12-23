import { approverDirectoryToken } from '../../server/providers/itam/approvers.js';
import type { DemoAccounts } from '../../server/providers/itam/demo.js';
import type { TestApp } from './test-app.js';

// This harness has no Users plugin. Model the importer and any staff
// accounts the demo creates with a purchasing role.
export function allowDemoBuyers(
  app: TestApp,
  importer: string,
): DemoAccounts['create'] {
  const buyers = new Set([importer]);
  app.container.resolve(approverDirectoryToken).canOwnPurchaseOrder = async (
    id,
  ) => buyers.has(id);
  let created = 0;
  return async ({ permissionSet }) => {
    const id = `staff-${String(++created)}`;
    if (
      permissionSet === 'itam-asset-manager' ||
      permissionSet === 'itam-it-support'
    )
      buyers.add(id);
    return id;
  };
}
