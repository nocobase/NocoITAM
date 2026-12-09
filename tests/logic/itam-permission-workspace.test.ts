// The role editor shows only the business operations the application opts
// into (client/pages/settings/permission-workspace.ts), so
// every operation ITAM registers on the server has to be listed there, or an
// administrator can no longer grant or see it.
import { describe, expect, it } from 'vitest';
import { permissionWorkspaceSelection } from '../../client/pages/settings/permission-workspace.js';
import { ITAM_COLLECTIONS } from '../../server/providers/itam/collections.js';
import {
  operationsOf,
  resourceIdOf,
} from '../../server/providers/itam/authz-resources.js';

const selected = (id: string) =>
  permissionWorkspaceSelection.business.find(
    (entry) => entry.type === 'composite' && entry.id === id,
  )?.actions;

describe("ITAM's permission workspace", () => {
  it("lists every Collection's operations", () => {
    const withOperations = ITAM_COLLECTIONS.filter(
      (collection) => operationsOf(collection).length > 0,
    );
    expect(
      permissionWorkspaceSelection.business.map((entry) => entry.id).sort(),
    ).toEqual(
      withOperations.map((collection) => resourceIdOf(collection.name)).sort(),
    );
    for (const collection of withOperations)
      expect(selected(resourceIdOf(collection.name))).toEqual([
        ...operationsOf(collection),
      ]);
  });
});
