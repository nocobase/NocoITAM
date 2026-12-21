import { ApiError } from '@nocobase/app-server/router';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import {
  registerTableViewPermissions,
  tableViewOperations,
  tableViewSourcesToken,
  type TableViewAccess,
} from '@nocobase/app-plugin-table-views/server';
import type { ServiceContainer } from '@nocobase/service-provider';

import { decideWith, type Authorize } from './authz-resources.js';
import { LIST_TABLES } from './list-tables.js';

/**
 * Registers ITAM's main lists with the table-views plugin (2026-12-21) and
 * its two permissions, "use table settings" and "set everyone's table
 * default", in the role editor. Registering grants nothing: an administrator
 * gives them to roles. Returns the function that removes the lists again,
 * for the provider's `shutdown()`.
 */
export function registerItamTableViews(
  container: ServiceContainer,
): () => void {
  registerTableViewPermissions(container.resolve(authorizationToken));
  const registry = container.resolve(tableViewSourcesToken);
  const releases = Object.values(LIST_TABLES)
    .filter((table) => table.settings)
    .map((table) =>
      registry.register(table.source, accessTo(table.collection)),
    );
  return () => {
    for (const release of releases) release();
  };
}

/**
 * Whoever may read a list's records may read its settings, by the decision
 * the list route makes (`decideWith`): the plugin's own
 * `operationTableViewAccess` asks for `read` without naming fields, which
 * authorization refuses on a Collection even to root.
 */
const accessTo = (collection: string): TableViewAccess => ({
  async canRead({ authz }) {
    const authorize = authz.authorize.bind(authz) as unknown as Authorize;
    if (await decideWith(authorize, collection, 'read')) return;
    throw new ApiError({
      status: 'PERMISSION_DENIED',
      reason: 'FORBIDDEN',
      domain: 'itam',
      message: `You may not read ${collection}.`,
    });
  },
  canCustomize: ({ authz }) => authz.can(tableViewOperations.customize),
  canPublish: ({ authz }) => authz.can(tableViewOperations.publish),
});
