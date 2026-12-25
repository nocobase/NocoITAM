// @vitest-environment node
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { describe, expect, it } from 'vitest';

import {
  APPROVAL_DOCUMENT_TABLES,
  ITAM_TABLES,
  KEPT_TABLES,
  resetData,
} from '../../scripts/data-reset.js';
import {
  approverDirectoryToken,
  startApproverRange,
} from '../../server/providers/itam/approvers.js';
import { unrestricted } from '../../server/providers/itam/authz-filter.js';
import {
  deviceServiceToken,
  disposalServiceToken,
} from '../../server/providers/itam/index.js';
import { createStandaloneServer } from '../../server/standalone.js';
import { createTestDatabase, timeLimit } from '../support/test-database.js';

const physical = (table: string) =>
  table.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

describe('data:reset', () => {
  it('names every table of the application as wiped or kept', async () => {
    const db = await createTestDatabase();
    try {
      const present: string[] = [];
      const { schemaInspector } = db.database.connection();
      for await (const {
        tableName,
      } of schemaInspector.scanPhysicalCollections())
        if (!/^(__nocobase_|sqlite_)/.test(tableName)) present.push(tableName);
      expect([...ITAM_TABLES, ...KEPT_TABLES].map(physical).sort()).toEqual(
        present.sort(),
      );
    } finally {
      await db.destroy();
    }
  });
});

const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    notification: { channels: { 'in-app': { provider: 'in-app' } } },
  },
});

test(
  'wipes lifecycle data, edited kits and receipts, keeps the MDM connections and still works',
  async ({ app }) => {
    const { container } = app;
    const query = container.resolve(databaseManagerToken).query();
    const actor = await query
      .selectFrom('user')
      .select('id')
      .where('username', '=', DEFAULT_ADMIN_CREDENTIALS.username)
      .executeTakeFirstOrThrow<{ id: string }>();
    const context = { actorId: actor.id, sourceType: 'demo' };
    const submitDisposal = async (serialNo: string) => {
      const device = await container.resolve(deviceServiceToken).create(
        {
          name: serialNo,
          serialNo,
          modelId: 'model-macbook-pro-14-m3',
          locationId: 'loc-hq',
        },
        context,
        unrestricted('devices', 'create'),
      );
      const disposals = container.resolve(disposalServiceToken);
      const disposal = await disposals.create(
        {
          method: 'scrap',
          reason: 'endOfLife',
          description: serialNo,
          recipientName: 'Recycler',
          deviceIds: [String(device.id)],
          ownerId: actor.id,
        },
        context,
        unrestricted('disposals', 'create'),
      );
      await disposals.submit(
        String(disposal.id),
        actor.id,
        context,
        unrestricted('disposals', 'submit'),
      );
    };
    const count = async (table: string) =>
      Number(
        (
          await query
            .selectFrom(table)
            .select((eb) => [eb.fn.countAll().as('total')])
            .executeTakeFirst<{ total: number | string }>()
        )?.total,
      );
    const approvers = container.resolve(approverDirectoryToken);

    await approvers.saveApproverRange(
      'disposal',
      {
        anyone: true,
        roles: [],
        users: [],
        revision: (await approvers.approverRangeView('disposal')).revision,
        requestId: 'data-reset-test',
      },
      actor.id,
    );
    await submitDisposal('RESET-BEFORE');
    const now = new Date();
    await query
      .updateTable('onboardingKits')
      .set({ name: 'Edited kit' })
      .where('id', '=', 'kit-product-designer')
      .execute();
    await query
      .insertInto('mutationReceipts')
      .values({ id: 'receipt', digest: 'digest', expiresAt: now })
      .execute();
    await query
      .insertInto('deviceSyncConnections')
      .values({
        source: 'intune',
        clientId: 'client',
        clientSecretSealed: 'sealed',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    const wiped = [
      'lifecycleTransitions',
      'lifecycleEffectRuns',
      'lifecycleParameterHeads',
      'lifecycleParameterVersions',
      'lifecycleParameterSelections',
      'lifecycleParameterRequests',
      'lifecycleParameterSnapshots',
      'lifecycleParameterUsages',
      'mutationReceipts',
    ];
    for (const table of wiped)
      expect({ table, filled: (await count(table)) > 0 }).toEqual({
        table,
        filled: true,
      });
    // An approval as the plugin keeps it.
    const document = { approvalKey: 'disposal', title: 'DP-000001' };
    const times = { createdAt: now, updatedAt: now };
    const approval: Record<string, Record<string, unknown>> = {
      approvalFlowDocuments: {
        ...document,
        ...times,
        id: 1,
        refKey: 'DP-000001',
        applicantId: actor.id,
        status: 'running',
        lifecycle: 'document',
        data: '{}',
      },
      approvalFlowRuns: {
        ...document,
        id: 1,
        versionId: 1,
        documentId: 1,
        recordVersion: 1,
        seq: 1,
        latest: true,
        initiatorId: actor.id,
        status: 'running',
        cursor: '{}',
        initialData: '{}',
        startedAt: now,
      },
      approvalFlowTasks: {
        ...times,
        id: 1,
        runId: 1,
        nodeRunId: 1,
        approvalKey: 'disposal',
        nodeKey: 'approve',
        kind: 'approve',
        status: 'pending',
      },
    };
    for (const [table, row] of Object.entries(approval))
      await query.insertInto(table).values(row).execute();
    const flows = await count('approvalFlowSettings');
    const kits = await count('onboardingKits');

    await resetData(app, false);

    for (const table of [
      ...wiped,
      ...APPROVAL_DOCUMENT_TABLES,
      'disposals',
      'devices',
    ])
      expect({ table, rows: await count(table) }).toEqual({ table, rows: 0 });
    expect(await count('deviceSyncConnections')).toBe(1);
    expect(flows).toBeGreaterThan(0);
    expect(await count('approvalFlowSettings')).toBe(flows);
    // The seeds wrote the kits again, without the edit.
    expect(await count('onboardingKits')).toBe(kits);
    expect(
      await query
        .selectFrom('onboardingKits')
        .select('name')
        .where('id', '=', 'kit-product-designer')
        .executeTakeFirst(),
    ).toEqual({ name: 'Product designer kit' });

    // What the next start does, and a request made on it.
    expect(
      await container
        .resolve(authorizationToken)
        .permissionSets.get('itam-asset-manager'),
    ).toBeTruthy();
    await startApproverRange(container);
    for (const subject of ['disposal', 'purchaseOrder'] as const)
      expect(await approvers.approverRangeView(subject)).toMatchObject({
        anyone: false,
        roles: ['itam-asset-manager'],
        revision: 1,
      });
    await submitDisposal('RESET-AFTER');
    expect(await count('disposals')).toBe(1);
  },
  timeLimit(120_000),
);
