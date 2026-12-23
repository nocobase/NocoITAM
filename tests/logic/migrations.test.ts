// @vitest-environment node
import ownership from '../../database/main/migrations/202612230001_file_ownership.js';
import addRepairNo from '../../database/main/migrations/202609190002_add_repair_no.js';
import compositeGrants from '../../database/main/migrations/202609280007_composite_grants.js';
import unifiedGrants from '../../database/main/migrations/202612210001_unified_resource_grants.js';
import requestOwner from '../../database/main/migrations/202610050001_request_owner.js';
import auditOwner from '../../database/main/migrations/202610050002_audit_owner.js';
import disposalLifecycle from '../../database/main/migrations/202610180001_disposal_lifecycle.js';
import repairQuotes from '../../database/main/migrations/202610270004_repair_quotes.js';
import subscriptionLicensing from '../../database/main/migrations/202610280001_subscription_licensing_model.js';
import dropReassignable from '../../database/main/migrations/202610280002_drop_entitlement_reassignable.js';
import reassignableGrants from '../../database/main/migrations/202610280003_drop_reassignable_from_grants.js';
import seatsAddedOrder from '../../database/main/migrations/202610280004_seats_added_order.js';
import { afterEach, describe, expect, it } from 'vitest';

import {
  createTestDatabase,
  schemaClient,
  type TestDatabase,
} from '../support/test-database.js';

const tables = [
  'manufacturers',
  'vendors',
  'categories',
  'models',
  'software_products',
  'locations',
  'departments',
  'people',
  'devices',
  'itam_settings',
  'number_sequences',
  'history_events',
  'change_logs',
  'allocations',
  'attachment_links',
  'reminders',
  'stock_items',
  'stock_holdings',
  'stock_movements',
  'entitlements',
  'entitlement_seats',
  'itam_files',
  'purchase_orders',
  'purchase_order_lines',
  'purchase_receipts',
  // Receiving by delivery document (2026-10-05).
  'receipt_runs',
  'approvals',
  'repairs',
  'audit_tasks',
  'audit_items',
  'disposals',
  'disposal_devices',
  'demo_records',
  // The lifecycle runtime's own log (2026-10-18).
  'lifecycle_transitions',
  'lifecycle_effect_runs',
  // The parameters an administrator sets on a lifecycle (2026-10-18).
  'lifecycle_parameter_heads',
  'lifecycle_parameter_versions',
  'lifecycle_parameter_selections',
  'lifecycle_parameter_requests',
  'lifecycle_parameter_snapshots',
  'lifecycle_parameter_usages',
];

describe('ITAM migrations', () => {
  let db: TestDatabase | undefined;

  afterEach(async () => {
    await db?.destroy();
    db = undefined;
  });

  it('creates every core table on up', async () => {
    db = await createTestDatabase();
    const client = await schemaClient(db.database);
    const present = Object.fromEntries(
      await Promise.all(
        tables.map(async (table) => [
          table,
          await client.schema.hasTable(table),
        ]),
      ),
    );
    expect(present).toEqual(
      Object.fromEntries(tables.map((table) => [table, true])),
    );
    expect(await client.schema.hasColumn('devices', 'device_no')).toBe(true);
    expect(await client.schema.hasColumn('devices', 'assignee_type')).toBe(
      true,
    );
    expect(await client.schema.hasColumn('categories', 'field_template')).toBe(
      true,
    );
    // Discovery was removed on 2026-09-27, with the device's last-seen time.
    expect(await client.schema.hasTable('discovery_imports')).toBe(false);
    // The AI action center went the same day, for the plugin's write tools.
    expect(await client.schema.hasTable('ai_actions')).toBe(false);
    expect(await client.schema.hasTable('ai_findings')).toBe(false);
    expect(await client.schema.hasTable('discovery_candidates')).toBe(false);
    expect(await client.schema.hasColumn('devices', 'last_discovered_at')).toBe(
      false,
    );
  });

  it('numbers existing repairs in creation order and continues the sequence after them', async () => {
    db = await createTestDatabase();
    const client = await schemaClient(db.database);
    const connection = db.database.connection();
    const context = {
      connection,
      query: connection.query,
      builder: connection.builder,
    };
    await addRepairNo.down!(context);
    expect(await client.schema.hasColumn('repairs', 'repair_no')).toBe(false);
    const repair = (id: string, createdAt: Date) => ({
      id,
      deviceId: 'device',
      method: 'internal',
      faultDescription: 'Old row',
      sentAt: '2026-01-01',
      result: 'repaired',
      createdAt,
      updatedAt: createdAt,
    });
    await connection.query
      .insertInto('repairs')
      .values([
        repair('later', new Date('2026-02-01')),
        repair('earlier', new Date('2026-01-01')),
      ])
      .execute();
    await addRepairNo.up(context);
    const rows = await connection.query
      .selectFrom('repairs')
      .select(['id', 'repairNo'])
      .orderBy('repairNo', 'asc')
      .execute<{ id: string; repairNo: string }>();
    expect(rows).toEqual([
      { id: 'earlier', repairNo: 'RP-000001' },
      { id: 'later', repairNo: 'RP-000002' },
    ]);
    expect(
      await connection.query
        .selectFrom('numberSequences')
        .select('nextValue')
        .where('key', '=', 'repair')
        .executeTakeFirst<{ nextValue: number }>(),
    ).toMatchObject({ nextValue: 3 });
  });

  it('gives every stocktake its creator as 负责人', async () => {
    db = await createTestDatabase();
    const client = await schemaClient(db.database);
    const connection = db.database.connection();
    const context = {
      connection,
      query: connection.query,
      builder: connection.builder,
    };
    await auditOwner.down!(context);
    expect(await client.schema.hasColumn('audit_tasks', 'owner_id')).toBe(
      false,
    );
    const now = new Date();
    await connection.query
      .insertInto('auditTasks')
      .values({
        id: 'task',
        name: 'Warehouse',
        scope: {},
        plannedStart: '2026-10-01',
        plannedEnd: '2026-10-20',
        executorIds: ['sam'],
        status: 'inProgress',
        createdById: 'mia',
        createdAt: now,
        updatedAt: now,
      })
      .execute();

    await auditOwner.up(context);
    // The creator, not an executor: who organised it is who answered for it
    // while the field was gone.
    expect(
      await connection.query
        .selectFrom('auditTasks')
        .select('ownerId')
        .executeTakeFirst(),
    ).toEqual({ ownerId: 'mia' });
  });

  it("moves a request's requester to its owner, with the recorded changes", async () => {
    db = await createTestDatabase();
    const client = await schemaClient(db.database);
    const connection = db.database.connection();
    const context = {
      connection,
      query: connection.query,
      builder: connection.builder,
    };
    await requestOwner.down!(context);
    expect(await client.schema.hasColumn('purchase_orders', 'owner_id')).toBe(
      false,
    );
    const now = new Date();
    await connection.query
      .insertInto('purchaseOrders')
      .values({
        id: 'po',
        orderNo: 'PO-1',
        reason: 'other',
        requesterId: 'mia',
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await connection.query
      .insertInto('disposals')
      .values({
        id: 'dp',
        disposalNo: 'DP-1',
        method: 'scrap',
        reason: 'other',
        requesterId: 'sam',
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await connection.query
      .insertInto('changeLogs')
      .values({
        id: 'change',
        subjectType: 'purchaseOrders',
        subjectId: 'po',
        action: 'update',
        field: 'requesterId',
        createdAt: now,
      })
      .execute();

    await requestOwner.up(context);
    expect(
      await connection.query
        .selectFrom('purchaseOrders')
        .select('ownerId')
        .executeTakeFirst(),
    ).toEqual({ ownerId: 'mia' });
    expect(
      await connection.query
        .selectFrom('disposals')
        .select('ownerId')
        .executeTakeFirst(),
    ).toEqual({ ownerId: 'sam' });
    expect(
      await connection.query
        .selectFrom('changeLogs')
        .select('field')
        .where('id', '=', 'change')
        .executeTakeFirst(),
    ).toEqual({ field: 'ownerId' });
    expect(
      await client.schema.hasColumn('purchase_orders', 'requester_id'),
    ).toBe(false);
    expect(await client.schema.hasColumn('disposals', 'requester_id')).toBe(
      false,
    );
  });

  it('moves stored operation and settings grants to composites and back', async () => {
    db = await createTestDatabase();
    const connection = db.database.connection();
    const context = {
      connection,
      query: connection.query,
      builder: connection.builder,
    };
    // The authorization plugin owns this table; the ITAM migrations alone
    // do not create it.
    await connection.builder.createCollection(
      'authorizationPermissionSets',
      (collection) => {
        collection.string('id', { length: 64, primary: true });
        collection.string('key', { length: 255, nullable: false });
        collection.json('grants', { nullable: false });
        collection.datetime('createdAt', { nullable: false });
        collection.datetime('updatedAt', { nullable: false });
      },
    );
    const page = {
      resource: { type: 'page', id: 'devices' },
      actions: [{ action: 'access' }],
    };
    const before = [
      page,
      {
        resource: { type: 'resource', id: 'itam.devices' },
        actions: [
          {
            action: 'assign',
            policy: { type: 'resource', devices: 'allRecords' },
          },
        ],
      },
      {
        resource: { type: 'itam.settings', id: 'general' },
        actions: [{ action: 'read' }, { action: 'update' }],
      },
    ];
    const now = new Date();
    await connection.query
      .insertInto('authorizationPermissionSets')
      .values({
        id: 'set',
        key: 'set',
        grants: before,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    const grants = async () =>
      (
        await connection.query
          .selectFrom('authorizationPermissionSets')
          .select('grants')
          .where('id', '=', 'set')
          .executeTakeFirst<{ grants: unknown }>()
      )?.grants;

    await compositeGrants.up(context);
    expect(await grants()).toEqual([
      page,
      {
        resource: { type: 'composite', id: 'itam.devices' },
        actions: [
          {
            action: 'assign',
            policy: { type: 'composite', scopes: { devices: 'allRecords' } },
          },
        ],
      },
      {
        resource: { type: 'settings', id: 'itam.settings' },
        actions: [{ action: 'read' }, { action: 'update' }],
      },
    ]);
    await compositeGrants.down!(context);
    expect(await grants()).toEqual(before);
  });

  it('moves stored operation and settings grants to one resource type and back', async () => {
    db = await createTestDatabase();
    const connection = db.database.connection();
    const context = {
      connection,
      query: connection.query,
      builder: connection.builder,
    };
    await connection.builder.createCollection(
      'authorizationPermissionSets',
      (collection) => {
        collection.string('id', { length: 64, primary: true });
        collection.string('key', { length: 255, nullable: false });
        collection.string('revision', { length: 64 });
        collection.json('grants', { nullable: false });
        collection.datetime('createdAt', { nullable: false });
        collection.datetime('updatedAt', { nullable: false });
      },
    );
    const page = {
      resource: { type: 'page', id: 'devices' },
      actions: [{ action: 'access' }],
    };
    const assign = [
      {
        action: 'assign',
        policy: { type: 'composite', scopes: { devices: 'allRecords' } },
      },
    ];
    const settings = [{ action: 'read' }, { action: 'update' }];
    const before = [
      page,
      { resource: { type: 'composite', id: 'itam.devices' }, actions: assign },
      {
        resource: { type: 'settings', id: 'itam.settings' },
        actions: settings,
      },
    ];
    const now = new Date();
    await connection.query
      .insertInto('authorizationPermissionSets')
      .values({
        id: 'set',
        key: 'set',
        grants: before,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    // The helper stores the list as a JSON string, as the plugin does.
    const grants = async () => {
      const row = await connection.query
        .selectFrom('authorizationPermissionSets')
        .select('grants')
        .where('id', '=', 'set')
        .executeTakeFirst<{ grants: unknown }>();
      return typeof row?.grants === 'string'
        ? (JSON.parse(row.grants) as unknown)
        : row?.grants;
    };

    // The record scope stays: losing it would widen or empty the grant.
    await unifiedGrants.up(context);
    expect(await grants()).toEqual([
      page,
      { resource: { type: 'resource', id: 'itam.devices' }, actions: assign },
      {
        resource: { type: 'resource', id: 'itam.settings' },
        actions: settings,
      },
    ]);
    await unifiedGrants.down!(context);
    expect(await grants()).toEqual(before);
  });

  it('enforces unique device numbers', async () => {
    db = await createTestDatabase();
    const query = db.database.query();
    const row = {
      id: 'a1',
      deviceNo: 'DE-000001',
      name: 'Laptop',
      modelId: 'm1',
      categoryId: 'c1',
      manufacturerId: 'mf1',
      status: 'inStock',
      ownership: 'owned',
      locationId: 'l1',
      depreciationMethod: 'none',
      ownerId: 'u1',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await query.insertInto('devices').values(row).execute();
    await expect(
      query
        .insertInto('devices')
        .values({ ...row, id: 'a2' })
        .execute(),
    ).rejects.toThrow();
  });

  it('leaves a department without its code or cost center', async () => {
    db = await createTestDatabase();
    const client = await schemaClient(db.database);
    expect(await client.schema.hasColumn('departments', 'code')).toBe(false);
    expect(await client.schema.hasColumn('departments', 'cost_center')).toBe(
      false,
    );
    expect(await client.schema.hasColumn('departments', 'name')).toBe(true);
  });

  it('gives disposals what their lifecycle keeps beside the state', async () => {
    db = await createTestDatabase();
    const client = await schemaClient(db.database);
    expect(
      await client.schema.hasColumn('disposals', 'status_changed_at'),
    ).toBe(true);
    expect(
      await client.schema.hasColumn('disposals', 'lifecycle_version'),
    ).toBe(true);
    expect(await client.schema.hasTable('lifecycle_transitions')).toBe(true);
    // Purchase orders too (2026-10-19).
    expect(
      await client.schema.hasColumn('purchase_orders', 'lifecycle_version'),
    ).toBe(true);
    // And stocktakes (2026-10-19).
    expect(
      await client.schema.hasColumn('audit_tasks', 'lifecycle_version'),
    ).toBe(true);
    // And repairs, whose state is their result (2026-10-19).
    expect(await client.schema.hasColumn('repairs', 'lifecycle_version')).toBe(
      true,
    );
    // And devices (2026-10-19).
    expect(await client.schema.hasColumn('devices', 'lifecycle_version')).toBe(
      true,
    );
    expect(await client.schema.hasTable('lifecycle_effect_runs')).toBe(true);
  });

  it('dates when a disposal already there entered its state, from its last write', async () => {
    // The first version wrote `updatedAt` as it reads back — local text —
    // into the zoned field and failed on every database with a disposal.
    db = await createTestDatabase();
    const connection = db.database.connection();
    const context = {
      connection,
      query: connection.query,
      builder: connection.builder,
    };
    await disposalLifecycle.down!(context);
    const written = new Date('2026-10-16T14:51:55.255Z');
    await connection.query
      .insertInto('disposals')
      .values({
        id: 'dp',
        disposalNo: 'DP-1',
        method: 'scrap',
        reason: 'other',
        ownerId: 'sam',
        status: 'pendingApproval',
        createdAt: written,
        updatedAt: written,
      })
      .execute();
    await disposalLifecycle.up(context);
    const row = await connection.query
      .selectFrom('disposals')
      .select(['statusChangedAt', 'lifecycleVersion'])
      .executeTakeFirst<{
        statusChangedAt: unknown;
        lifecycleVersion: unknown;
      }>();
    expect(new Date(String(row?.statusChangedAt)).getTime()).toBe(
      written.getTime(),
    );
    expect(Number(row?.lifecycleVersion)).toBe(0);
  });

  it("keeps a repair's quote, and drops it on down", async () => {
    db = await createTestDatabase();
    const client = await schemaClient(db.database);
    const columns = [
      'quote_amount',
      'quote_notes',
      'quoted_at',
      'quote_recommendation',
      'quote_reasons',
      'quote_decision',
    ];
    const present = async () =>
      Promise.all(
        columns.map((column) => client.schema.hasColumn('repairs', column)),
      );
    expect(await present()).toEqual(columns.map(() => true));
    const connection = db.database.connection();
    const context = {
      connection,
      query: connection.query,
      builder: connection.builder,
    };
    await repairQuotes.down!(context);
    expect(await present()).toEqual(columns.map(() => false));
    await repairQuotes.up(context);
    expect(await present()).toEqual(columns.map(() => true));
  });

  it('makes every subscription per user, and takes it back on down', async () => {
    db = await createTestDatabase();
    const connection = db.database.connection();
    const context = {
      connection,
      query: connection.query,
      builder: connection.builder,
    };
    const now = new Date();
    const row = (
      id: string,
      kind: string,
      values: Record<string, unknown>,
    ) => ({
      id,
      name: id,
      kind,
      softwareProductId: 'product',
      complianceStatus: 'compliant',
      ownerId: 'owner',
      createdAt: now,
      updatedAt: now,
      ...values,
    });
    await connection.query
      .insertInto('entitlements')
      .values([
        row('perSeat', 'subscription', {
          billingModel: 'perSeat',
          seatCount: 5,
        }),
        row('capped', 'subscription', { billingModel: 'flat', seatCount: 10 }),
        row('open', 'subscription', { billingModel: 'flat', seatCount: null }),
        row('licence', 'perpetual', {
          licensingModel: 'perDevice',
          seatCount: 3,
        }),
      ])
      .execute();
    const models = async () =>
      Object.fromEntries(
        (
          await connection.query
            .selectFrom('entitlements')
            .select(['id', 'licensingModel'])
            .execute<{ id: string; licensingModel: string | null }>()
        ).map((entry) => [entry.id, entry.licensingModel]),
      );
    await subscriptionLicensing.up(context);
    expect(await models()).toEqual({
      perSeat: 'perUser',
      capped: 'perUser',
      open: 'perUser',
      licence: 'perDevice',
    });
    await subscriptionLicensing.down!(context);
    expect(await models()).toEqual({
      perSeat: null,
      capped: null,
      open: null,
      licence: 'perDevice',
    });
  });

  it("drops an entitlement's reassignable, and restores it on down", async () => {
    db = await createTestDatabase();
    const client = await schemaClient(db.database);
    const present = () =>
      client.schema.hasColumn('entitlements', 'reassignable');
    expect(await present()).toBe(false);
    const connection = db.database.connection();
    const context = {
      connection,
      query: connection.query,
      builder: connection.builder,
    };
    await dropReassignable.down!(context);
    expect(await present()).toBe(true);
    await dropReassignable.up(context);
    expect(await present()).toBe(false);
  });

  it('takes reassignable out of the stored entitlement grants', async () => {
    db = await createTestDatabase();
    const connection = db.database.connection();
    const context = {
      connection,
      query: connection.query,
      builder: connection.builder,
    };
    // The authorization plugin owns this table; the ITAM migrations alone
    // do not create it.
    await connection.builder.createCollection(
      'authorizationPermissionSets',
      (collection) => {
        collection.string('id', { length: 64, primary: true });
        collection.string('key', { length: 255, nullable: false });
        collection.json('grants', { nullable: false });
        collection.datetime('createdAt', { nullable: false });
        collection.datetime('updatedAt', { nullable: false });
      },
    );
    const devices = {
      resource: { type: 'database.collection', id: 'main.devices' },
      actions: [{ action: 'update', policy: { fields: ['reassignable'] } }],
    };
    const now = new Date();
    await connection.query
      .insertInto('authorizationPermissionSets')
      .values({
        id: 'set',
        key: 'set',
        grants: [
          devices,
          {
            resource: { type: 'database.collection', id: 'main.entitlements' },
            actions: [
              { action: 'read', policy: { fields: '*' } },
              {
                action: 'update',
                policy: { fields: ['name', 'reassignable', 'notes'] },
              },
            ],
          },
        ],
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await reassignableGrants.up(context);
    expect(
      (
        await connection.query
          .selectFrom('authorizationPermissionSets')
          .select('grants')
          .where('id', '=', 'set')
          .executeTakeFirst<{ grants: unknown }>()
      )?.grants,
    ).toEqual([
      devices,
      {
        resource: { type: 'database.collection', id: 'main.entitlements' },
        actions: [
          { action: 'read', policy: { fields: '*' } },
          { action: 'update', policy: { fields: ['name', 'notes'] } },
        ],
      },
    ]);
  });

  it('names the order on seats it brought in, and takes it off on down', async () => {
    db = await createTestDatabase();
    const connection = db.database.connection();
    const context = {
      connection,
      query: connection.query,
      builder: connection.builder,
    };
    const now = new Date();
    await connection.query
      .insertInto('purchaseOrders')
      .values({
        id: 'po1',
        orderNo: 'PO-000085',
        reason: 'r',
        status: 'received',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    const event = (id: string, source?: string) => ({
      id,
      subjectType: 'entitlements',
      subjectId: 'e1',
      type: 'seatsAdded',
      summary: 'Seats added: 1',
      payload: { quantity: 1, seatCount: 6 },
      sourceType: source ? 'purchaseOrder' : null,
      sourceId: source ?? null,
      createdAt: now,
    });
    await connection.query
      .insertInto('historyEvents')
      .values([event('received', 'po1'), event('byHand')])
      .execute();
    const payloads = async () =>
      Object.fromEntries(
        (
          await connection.query
            .selectFrom('historyEvents')
            .select(['id', 'payload'])
            .where('id', 'in', ['received', 'byHand'])
            .execute<{ id: string; payload: unknown }>()
        ).map((row) => [
          row.id,
          typeof row.payload === 'string'
            ? JSON.parse(row.payload)
            : row.payload,
        ]),
      );
    await seatsAddedOrder.up(context);
    expect(await payloads()).toEqual({
      received: {
        quantity: 1,
        seatCount: 6,
        purchaseOrderId: 'po1',
        targetLabel: 'PO-000085',
      },
      byHand: { quantity: 1, seatCount: 6 },
    });
    await seatsAddedOrder.down!(context);
    expect(await payloads()).toEqual({
      received: { quantity: 1, seatCount: 6 },
      byHand: { quantity: 1, seatCount: 6 },
    });
  });

  it('indexes existing comment files without guessing the uploader on upgrade', async () => {
    db = await createTestDatabase();
    const connection = db.database.connection();
    const { query, builder } = connection;
    const context = { connection, query, builder };
    await ownership.down!(context);
    const id = crypto.randomUUID();
    const now = new Date();
    await query
      .insertInto('itamFiles')
      .values({
        id,
        disk: 'local',
        key: id,
        filename: 'note.txt',
        ext: 'txt',
        mimeType: 'text/plain',
        size: 5,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await query
      .insertInto('historyEvents')
      .values({
        id: 'comment',
        type: 'comment',
        summary: 'note',
        subjectType: 'devices',
        subjectId: 'device',
        payload: { files: [{ id }] },
        createdAt: now,
      })
      .execute();
    await ownership.up(context);
    expect(
      await query
        .selectFrom('itamFiles')
        .select(['commentId', 'pendingUploaderId'])
        .where('id', '=', id)
        .executeTakeFirst(),
    ).toEqual({ commentId: 'comment', pendingUploaderId: null });
  });
  it('is applied once and rolls back cleanly', async () => {
    db = await createTestDatabase();
    const again = await db.migrator.latest();
    expect(again.executed).toEqual([]);

    const rolledBack = await db.migrator.rollback();
    expect(rolledBack.rolledBack.length).toBe(125);
    const client = await schemaClient(db.database);
    const remaining = Object.fromEntries(
      await Promise.all(
        tables.map(async (table) => [
          table,
          await client.schema.hasTable(table),
        ]),
      ),
    );
    expect(remaining).toEqual(
      Object.fromEntries(tables.map((table) => [table, false])),
    );
  });
});
