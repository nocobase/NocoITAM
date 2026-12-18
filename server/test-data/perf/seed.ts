import { createHash } from 'node:crypto';
import { DEFAULT_APPROVER_RANGE } from '../../lifecycles/approver-range.js';
import { PICTURE_FILE_IDS } from '../../../database/main/seeds/202609150001_seed_itam_manufacturers_models.js';
import type { Application } from '@nocobase/app-server/application';
import { apiDocsToken } from '@nocobase/app-server/router';
import { encodeKeyPermissions } from '@nocobase/app-plugin-api-keys/shared/scopes';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { demoServiceToken } from '../../providers/itam/demo.js';
import {
  baseline,
  OPERATOR,
  SERVICE,
  RULE,
  SEED,
  stamp,
  timestamps,
} from './baseline.js';
import { parameters } from './parameters.js';

const MARKER = 'perf-dataset-v1';
const starter = 'person-li-xiao';
type Row = Record<string, unknown>;

// Use the native administrator for the personal key and approvals. Neither
// additional identity has a login. Disabled keys have no usable secret or
// grants. The default rule selects one synthetic record only.
function accounts(admin: string, deviceId: string) {
  const set = 'system-key-' + SERVICE;
  const user = [OPERATOR, SERVICE].map((id) => ({
    ...timestamps,
    id,
    name: id,
    email: id + '@example.invalid',
    kind: id === SERVICE ? 'service' : 'person',
    emailVerified: false,
  }));
  const authorizationPermissionSets = [
    {
      ...timestamps,
      id: 'perf-set',
      key: set,
      title: JSON.stringify('Performance service'),
      grants: '[]',
    },
  ];
  const authorizationPermissionSetAssignments = user.map(
    ({ id: subjectId }) => {
      const permissionSetKey = subjectId === SERVICE ? set : 'itam-it-support';
      return {
        ...timestamps,
        id: 'user:' + subjectId + ':' + permissionSetKey,
        subjectType: 'user',
        subjectId,
        permissionSetKey,
      };
    },
  );
  const apikey = [admin, SERVICE].map((referenceId) => {
    const id = referenceId === admin ? 'perf-personal-key' : 'perf-system-key';
    return {
      ...timestamps,
      id,
      name: id,
      configId: 'default',
      referenceId,
      enabled: false,
      key: 'disabled:' + id,
      permissions: encodeKeyPermissions({ grants: [] }),
    };
  });
  const apiKeySystemKeys = [
    {
      ...timestamps,
      identityId: SERVICE,
      keyId: 'perf-system-key',
      ownerId: admin,
      createdById: admin,
    },
  ];
  const authorizationDefaultAccessRules = [
    {
      ...timestamps,
      id: 'perf-default-access',
      key: RULE,
      resourceType: 'database.collection',
      resourceId: 'main.devices',
      actions: JSON.stringify([
        {
          action: 'read',
          selection: { type: 'records', ids: [deviceId] },
        },
      ]),
    },
  ];
  return {
    user,
    authorizationPermissionSets,
    authorizationPermissionSetAssignments,
    apikey,
    apiKeySystemKeys,
    authorizationDefaultAccessRules,
  };
}

// Bulk inserts bypass lifecycle creation. Freeze the same default approvers
// with the identity used by 202611230002_lifecycle_parameter_snapshots.
function snapshots(data: ReturnType<typeof baseline>) {
  return (['purchaseOrders', 'disposals'] as const).flatMap((lifecycle) => {
    const group =
      lifecycle === 'purchaseOrders'
        ? 'purchaseOrderApprovers'
        : 'disposalApprovers';
    return data[lifecycle].map(({ id: recordId, createdAt }) => ({
      id: createHash('sha256')
        .update(JSON.stringify(['itam', lifecycle, recordId]))
        .digest('hex'),
      payload: {
        scope: 'itam',
        lifecycle,
        recordId,
        at: createdAt.toISOString(),
        revision: 0,
        values: { approverRange: DEFAULT_APPROVER_RANGE },
        sources: {
          approverRange: {
            group,
            schemaVersion: 1,
            revision: 0,
            origin: 'default',
          },
        },
      },
    }));
  });
}

// Only installation master records are allowed alongside the baseline.
const masters = [
  'models',
  'categories',
  'manufacturers',
  'departments',
  'locations',
  'softwareProducts',
];
const kits = [
  'kit-admin',
  'kit-customer',
  'kit-finance',
  'kit-hr',
  'kit-it',
  'kit-marketing',
  'kit-product',
  'kit-product-designer',
  'kit-qa',
  'kit-rd',
  'kit-sales',
];

const emptyTables = [
  'lifecycleTransitions',
  'lifecycleEffectRuns',
  'lifecycleParameterUsages',
  'mutationReceipts',
  'purchaseReceipts',
  'attachmentLinks',
  'reminders',
  'receiptRuns',
  'onboardingRuns',
  'managedDevices',
  'deviceSyncRuns',
  'deviceSyncDismissals',
  'deviceSyncExemptions',
  'itamAgentRuns',
  'itamPlans',
  'itamPlanSteps',
  'notificationDispatches',
  'notificationDeliveries',
  'notificationInAppItems',
  'apiKeyEvents',
  'authorizationSharingRules',
  'authorizationRestrictionRules',
  'agConversations',
  'agRuns',
];

async function checkIds(
  db: DatabaseConnection,
  table: string,
  expected: string[],
  column = 'id',
) {
  const allowed = new Set(expected);
  const actual = await db.query
    .selectFrom(table)
    .select(column)
    .limit(allowed.size + 1)
    .execute();
  if (
    actual.length !== allowed.size ||
    actual.some((row) => !allowed.delete(String(row[column])))
  )
    throw new Error(
      'Performance test data requires an empty business database or the intact baseline (' +
        table +
        ').',
    );
}

async function install(
  db: DatabaseConnection,
  admin: string,
  tables: Record<string, Row[]>,
) {
  const marker = await db.query
    .selectFrom('itamSettings')
    .select('value')
    .where('key', '=', MARKER)
    .executeTakeFirst();
  const existing = !!marker;
  if (
    existing &&
    ((marker.value as Row)?.admin !== admin ||
      (marker.value as Row)?.seed !== SEED)
  )
    throw new Error('Performance baseline seed or administrator changed.');
  // Installation records have one fixed creation log each, including the starter employee.
  const logs = await db.query
    .selectFrom('changeLogs')
    .select(['id', 'subjectType', 'subjectId', 'origin', 'action'])
    .limit(501)
    .execute();
  if (
    logs.length > 500 ||
    logs.some(
      (row) =>
        row.origin !== 'install' ||
        row.action !== 'create' ||
        row.id !==
          'install:' + String(row.subjectType) + ':' + String(row.subjectId),
    )
  )
    throw new Error(
      'Performance test data requires only installation change logs.',
    );
  for (const table of masters)
    await checkIds(
      db,
      table,
      logs
        .filter((row) => row.subjectType === table)
        .map((row) => String(row.subjectId)),
    );
  await checkIds(db, 'onboardingKits', kits);
  await checkIds(db, 'itamFiles', Object.values(PICTURE_FILE_IDS));
  for (const table of emptyTables) await checkIds(db, table, []);
  await checkIds(db, 'deviceSyncConnections', [], 'source');
  await checkIds(db, 'demoRecords', [], 'recordId');
  await checkIds(db, 'numberSequences', [], 'key');
  for (const [table, records] of Object.entries(tables)) {
    const column = table === 'apiKeySystemKeys' ? 'identityId' : 'id';
    const ids = existing ? records.map((row) => String(row[column])) : [];
    if (table === 'people') ids.push(starter);
    if (table === 'user') ids.push(admin);
    if (
      table === 'authorizationPermissionSets' ||
      table === 'authorizationPermissionSetAssignments'
    ) {
      // Initial roles and their assignments have installation-generated ids.
      const found = await db.query
        .selectFrom(table)
        .select('id')
        .where(
          table === 'authorizationPermissionSets' ? 'key' : 'subjectId',
          'in',
          table === 'authorizationPermissionSets'
            ? ['root', 'member', 'itam-asset-manager', 'itam-it-support']
            : [admin],
        )
        .execute();
      ids.push(...found.map((row) => String(row.id)));
    }
    await checkIds(db, table, ids, column);
  }
  if (existing) return;
  for (const [table, records] of Object.entries(tables)) {
    // Stay within SQLite's compound-select limit and driver bind limits.
    for (let start = 0; start < records.length; start += 400)
      await db.query
        .insertInto(table)
        .values(records.slice(start, start + 400))
        .execute();
  }
  await db.query
    .insertInto('itamSettings')
    .values({ key: MARKER, value: { admin, seed: SEED }, updatedAt: stamp })
    .execute();
}

function relationships(records: Row[]) {
  const fields = Object.keys(records[0]).filter((key) =>
    /^(id|kind|status|result|type|action|scope|quantity|deviceNo|orderNo|repairNo|disposalNo)$|(?:Id|Ids|Type)$/.test(
      key,
    ),
  );
  return records.map((record) => {
    const row: Row = {};
    for (const key of fields) if (record[key] != null) row[key] = record[key];
    return row;
  });
}

export async function seedPerformanceData(app: Application) {
  if ((await app.container.resolve(demoServiceToken).status()).generated)
    throw new Error(
      'Performance test data requires a database without sample data.',
    );
  const database = app.container.resolve(databaseManagerToken);
  const query = database.query();
  const user = await query
    .selectFrom('user')
    .select('id')
    .where(
      'username',
      '=',
      (
        app.config.get<string>('users.initialAdmin.username') ?? 'nocobase'
      ).toLowerCase(),
    )
    .executeTakeFirst();
  const skill = await query
    .selectFrom('agSkills')
    .select(['id', 'currentVersion', 'slug'])
    .where('slug', '=', 'onboarding')
    .executeTakeFirst();
  if (!user || !skill)
    throw new Error(
      'Performance test data requires the initial administrator and onboarding skill.',
    );
  const admin = String(user.id);
  const assignment = await query
    .selectFrom('authorizationPermissionSetAssignments')
    .select(['id', 'subjectId', 'permissionSetKey'])
    .where('subjectType', '=', 'user')
    .where('subjectId', '=', admin)
    .where('permissionSetKey', '=', RULE)
    .executeTakeFirstOrThrow();
  const schedule = await query
    .selectFrom('scheduleDefinitions')
    .select(['id', 'key'])
    .where('key', '=', 'itam.daily-maintenance')
    .executeTakeFirst();
  const business = baseline(admin);
  const keys = accounts(admin, business.devices[0].id);
  const document = await app.container.resolve(apiDocsToken).getDocument();
  const params = parameters(
    business,
    {
      userId: admin,
      assignmentId: String(assignment.id),
      skillId: String(skill.id),
      version: String(skill.currentVersion),
      ...(schedule ? { scheduleId: String(schedule.id) } : {}),
    },
    document.paths ?? {},
  );
  const lifecycleParameterSnapshots = snapshots(business);
  await database.transaction(async (db) =>
    install(db, admin, { ...keys, ...business, lifecycleParameterSnapshots }),
  );
  const entities: Record<string, Row[]> = {};
  for (const [table, records] of Object.entries(business))
    entities[table] = relationships(records);
  entities.lifecycleParameterSnapshots = lifecycleParameterSnapshots.map(
    ({ id, payload: { lifecycle, recordId } }) => ({ id, lifecycle, recordId }),
  );
  entities.people.push(
    await query
      .selectFrom('people')
      .select(['id', 'departmentId', 'locationId'])
      .where('id', '=', starter)
      .executeTakeFirstOrThrow(),
  );
  for (const table of [...masters, 'onboardingKits'])
    entities[table] = await query
      .selectFrom(table)
      .select('id')
      .orderBy('id', 'asc')
      .execute();
  entities.permissionSetAssignments = [assignment];
  if (schedule) entities.schedules = [schedule];
  entities.skills = [
    { id: skill.id, slug: skill.slug, version: skill.currentVersion },
  ];
  entities.defaultAccess = [
    {
      id: 'perf-default-access',
      key: RULE,
      resourceId: 'main.devices',
      deviceId: params.params.id,
    },
  ];
  entities.personalApiKeys = [{ id: 'perf-personal-key', userId: admin }];
  entities.systemApiKeys = [
    {
      id: SERVICE,
      identityId: SERVICE,
      keyId: 'perf-system-key',
      ownerId: admin,
    },
  ];
  const identities = [
    { id: admin, key: 'administrator', role: 'administrator' },
    { id: OPERATOR, key: 'operator', role: 'itam-it-support' },
    { id: SERVICE, key: 'service', role: 'service' },
  ];
  const counts = Object.fromEntries(
    Object.entries(entities).map(([table, records]) => [table, records.length]),
  );
  return {
    manifest: { seed: SEED, identities, projects: [], entities, counts },
    params,
  };
}
