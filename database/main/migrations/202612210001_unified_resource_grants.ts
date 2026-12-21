import { defineAuthorizationMigrationV1 } from '@nocobase/app-plugin-authorization/server';
import { defineMigration, type MigrationDefinition } from '@nocobase/db';

/**
 * Moves this application's stored grants to authorization 3.0's one resource
 * type (template 3.0.0-beta.11): an operation was `{ type: 'composite', id:
 * 'itam.<collection>' }` and the settings item `{ type: 'settings', id:
 * 'itam.settings' }`; both are `{ type: 'resource', id }` now, with the same
 * actions and the same record scopes. Permission sets, API keys, agents'
 * allowed actions and the sharing, restriction and default-access rules are
 * all converted by the plugin's versioned helper, which keeps what it changed
 * in the journal so `down` restores it.
 *
 * The lists are frozen: they are the operations as they stood on 2026-12-21,
 * and never read from the live definitions.
 */
const name = '202612210001_unified_resource_grants';
const journal = 'itamResourceGrantJournal';

const OPERATIONS: Readonly<Record<string, readonly string[]>> = {
  people: ['markLeft'],
  devices: [
    'assign',
    'return',
    'transfer',
    'loan',
    'reserve',
    'correctStatus',
    'export',
  ],
  stockItems: ['issue', 'stockIn', 'export'],
  entitlements: ['assignSeat', 'viewKey', 'export'],
  purchaseOrders: ['submit', 'approve', 'order', 'receive', 'export'],
  approvals: ['decide'],
  repairs: ['complete'],
  auditTasks: ['start', 'count', 'finish', 'resolve', 'cancel', 'export'],
  disposals: ['submit', 'approve', 'execute', 'export'],
};

const moved = (type: string, id: string, action: string) => ({
  from: { type, id, action },
  to: [{ type: 'resource', id, action }],
});

const grants = defineAuthorizationMigrationV1({
  name,
  journal,
  exactSystemKeys: true,
  mappings: [
    ...Object.entries(OPERATIONS).flatMap(([collection, actions]) =>
      actions.map((action) => moved('composite', `itam.${collection}`, action)),
    ),
    moved('settings', 'itam.settings', 'read'),
    moved('settings', 'itam.settings', 'update'),
  ],
});

const migration: MigrationDefinition = defineMigration({
  name,
  async up(context) {
    const { builder } = context;
    if (!(await builder.hasCollection(journal)))
      await builder.createCollection(journal, (collection) => {
        collection.string('key', { length: 128 }).primary().notNull();
        collection.json('value').notNull();
        collection.datetime('updatedAt').notNull();
      });
    await grants.up(context);
  },
  async down(context) {
    await grants.down?.(context);
    await context.builder.dropCollection(journal);
  },
});

export default migration;
