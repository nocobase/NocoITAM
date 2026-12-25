/**
 * The quality dataset (APP_TEST_DATA=quality): the identities on ITAM's
 * permission ladder (identities.ts), a share of every kind of business
 * record for each owner, and the manifest the quality test's dimensions read
 * from application storage (quality/manifest.json). People come from the
 * Users plugin and records from ITAM's own services, acting as their owner,
 * so the records carry the same numbers, history and owners as real ones.
 *
 * Ids come from the database, so they differ between fresh databases; a
 * repeat start on the same database rebuilds the manifest from the marker row
 * without writing anything. Credentials and record content never enter the
 * manifest: only ids, relationships, synthetic markers and permission lists.
 */
import { createHash } from 'node:crypto';
import type { Application } from '@nocobase/app-server/application';
import { apiDocsToken } from '@nocobase/app-server/router';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { userManagementServiceToken } from '@nocobase/app-plugin-users/server/tokens';
import { databaseManagerToken, type DatabaseManager } from '@nocobase/db';

import { unrestricted } from '../../providers/itam/authz-filter.js';
import {
  decideWith,
  type Authorize,
} from '../../providers/itam/authz-resources.js';
import type { Row } from '../../providers/itam/collection-query.js';
import { LIST_TABLES } from '../../providers/itam/list-tables.js';
import {
  ITAM_COLLECTIONS,
  ITAM_SETTINGS_RESOURCE,
} from '../../providers/itam/collections.js';
import { addDays, today } from '../../providers/itam/dates.js';
import { demoServiceToken } from '../../providers/itam/demo.js';
import type { OperationContext } from '../../providers/itam/devices.js';
import {
  auditServiceToken,
  deviceServiceToken,
  disposalServiceToken,
  entitlementServiceToken,
  masterDataServiceToken,
  procurementServiceToken,
  repairServiceToken,
  stockServiceToken,
} from '../../providers/itam/index.js';
import { itamActionGate } from '../../providers/itam-agents/gate.js';
import {
  BASIC_READER_ROLE,
  qualityMarker,
  deletersOf,
  editorsOf,
  ENTITY_ROUTES,
  QUALITY_APPROVER,
  QUALITY_AUTHENTICATION,
  QUALITY_DISPOSABLE_OPERATIONS,
  QUALITY_ENTITIES,
  QUALITY_IDENTITIES,
  QUALITY_SEED,
  qualityDeclarations,
  readersOf,
  type QualityDeclaration,
  type QualityEntity,
} from './identities.js';

import {
  DEFAULT_ACCESS_KEY,
  ensureAccess,
  INVITEE,
  PERSONAL_KEY,
  SYSTEM_KEY,
  type QualityAccess,
} from './access.js';
import {
  AIR,
  KEYBOARD,
  KIT,
  MEMORY,
  PRODUCT,
  approvalDeliveries,
  createComponent,
  createReaderRole,
  createSubscription,
  createSupplement,
  type Delivery,
} from './supplement.js';

export const QUALITY_MARKER = 'quality-dataset-v1';

/**
 * Include the people and notification records the supplemental flows touch.
 * Installation seeds create one starter employee but no vendors.
 */
const BUSINESS_TABLES = [
  'people',
  'vendors',
  'devices',
  'stockItems',
  'entitlements',
  'purchaseOrders',
  'repairs',
  'disposals',
  'auditTasks',
  'purchaseReceipts',
  'notificationDispatches',
  'notificationDeliveries',
  'notificationInAppItems',
] as const;

/**
 * The seeded master data the records stand on (database/main/seeds/); the
 * generator refuses a database without them rather than invent its own.
 */
const SEEDED = {
  laptopModel: 'model-macbook-pro-14-m3',
  cableCategory: 'cat-cable',
  cableModel: 'model-usb-c-cable-1m',
  softwareProduct: 'sp-figma',
  location: 'loc-hq',
  department: 'dept-it',
} as const;

/** What the marker row keeps: the ids the generator created. */
interface QualityState {
  version: 1;
  supplement?: Awaited<ReturnType<typeof createSupplement>> & {
    deliveries: Delivery[];
  };
  access?: QualityAccess;
  identities: Record<string, string>;
  disposable: { operation: string; id: string; targetId?: string }[];
  vendorId: string;
  /** Record ids by owner key, then entity. */
  records: Record<string, Partial<Record<QualityEntity, string>>>;
}

interface ManifestIdentity {
  id: string;
  key: string;
  role: string;
  permissionSet?: string;
  username: string;
  source: 'generated';
  purpose: string;
  signIn: { email: string };
  grants: string[];
}

interface ProtectedRecord {
  entity: string;
  id: string;
  markers: string[];
  read: string[];
  write: string[];
  readBack?: string;
  boundary: 'record-action' | 'personal';
  on?: string[];
}

export interface QualityManifest {
  seed: number;
  identities: ManifestIdentity[];
  authentication: typeof QUALITY_AUTHENTICATION;
  protected: ProtectedRecord[];
  bindings: {
    values: Record<string, string>;
    paths: Record<string, Record<string, string>>;
  };
  declarations: QualityDeclaration[];
  projects: never[];
  entities: Record<
    string,
    {
      id: string;
      kind: string;
      [field: string]: string | string[] | number | null;
    }[]
  >;
  disposableIdentities: {
    id: string;
    username: string;
    source: 'generated';
    purpose: 'session-invalidation';
    operation: string;
    targetUserId?: string;
    targetUsername?: string;
    signIn: { email: string };
  }[];
}

export interface QualitySeedResult {
  seed: number;
  digest: string;
  durationMs: number;
  reused: boolean;
  counts: Record<string, number>;
  manifest: QualityManifest;
}

const username = (key: string) =>
  `quality_${key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}`;
const emailOf = (name: string) => `${name}@example.test`;

/**
 * Refuses a database that holds business data the generator did not write:
 * configuration alone cannot protect a real database an isolated process was
 * pointed at by mistake.
 */
export async function assertQualityIsolation(
  app: Application,
  state: QualityState | undefined,
): Promise<void> {
  if ((await app.container.resolve(demoServiceToken).status()).generated)
    throw new Error(
      'Quality test data requires a database without the sample data.',
    );
  const query = app.container.resolve(databaseManagerToken).query();
  // The original marker predates notification ids. Only its two submitted
  // orders could already have sent a request to the quality approver.
  const deliveries =
    state?.supplement?.deliveries ??
    (state
      ? (
          await approvalDeliveries(
            app,
            [
              state.records.support.submittedPurchaseOrders!,
              state.records.otherSupport.submittedPurchaseOrders!,
            ],
            0,
          )
        ).filter(
          (row) => row.recipientId === state.identities[QUALITY_APPROVER],
        )
      : []);
  for (const table of BUSINESS_TABLES) {
    const own = Object.values(state?.records ?? {})
      .flatMap((records) =>
        QUALITY_ENTITIES.filter(
          (entity) => ENTITY_ROUTES[entity].table === table,
        ).map((entity) => records[entity]),
      )
      .filter((id): id is string => Boolean(id));
    if (table === 'people') own.push('person-li-xiao');
    if (table === 'vendors' && state) own.push(state.vendorId);
    if (table === 'purchaseReceipts' && state?.supplement?.receiptId)
      own.push(state.supplement.receiptId);
    for (const delivery of deliveries) {
      if (table === 'notificationDispatches') own.push(delivery.notificationId);
      if (table === 'notificationDeliveries') own.push(delivery.id);
      if (table === 'notificationInAppItems') own.push(delivery.messageId);
    }
    let rows = query.selectFrom(table).select('id');
    if (own.length) rows = rows.where('id', 'not in', own);
    if (await rows.limit(1).executeTakeFirst())
      throw new Error(
        `Quality test data requires an isolated database without other business data (${table}).`,
      );
  }
}

async function readState(
  database: DatabaseManager,
): Promise<QualityState | undefined> {
  const row = await database
    .query()
    .selectFrom('itamSettings')
    .select('value')
    .where('key', '=', QUALITY_MARKER)
    .executeTakeFirst();
  if (!row) return undefined;
  const value: unknown =
    typeof row.value === 'string' ? JSON.parse(row.value) : row.value;
  return value as QualityState;
}

async function assertSeeded(database: DatabaseManager): Promise<void> {
  const query = database.query();
  const present = async (table: string, id: string) =>
    Boolean(
      await query
        .selectFrom(table)
        .select('id')
        .where('id', '=', id)
        .executeTakeFirst(),
    );
  const missing: string[] = [];
  for (const [table, id] of [
    ['models', AIR],
    ['models', KEYBOARD],
    ['models', MEMORY],
    ['categories', 'cat-keyboard'],
    ['departments', PRODUCT],
    ['models', SEEDED.laptopModel],
    ['models', SEEDED.cableModel],
    ['categories', SEEDED.cableCategory],
    ['softwareProducts', SEEDED.softwareProduct],
    ['locations', SEEDED.location],
    ['departments', SEEDED.department],
  ] as const)
    if (!(await present(table, id))) missing.push(id);
  if (missing.length)
    throw new Error(
      `Quality test data needs the seeded master data: ${missing.join(', ')}.`,
    );
}

async function createPerson(
  app: Application,
  name: string,
  roles: readonly string[],
  password: string,
): Promise<string> {
  // User management refuses to hand out root, so the administrator gets it
  // from the permission sets directly, as the installation's own does.
  const managed = roles.filter((role) => role !== 'root');
  const created = await app.container
    .resolve(userManagementServiceToken)
    .create({
      name: `QUALITY-${QUALITY_SEED}-${name}`,
      username: name,
      email: emailOf(name),
      password,
      roleScopes: { app: managed },
    });
  const id = String(created.id);
  if (roles.includes('root'))
    await app.container.resolve(authorizationToken).permissionSets.assign({
      subject: { type: 'user', id },
      permissionSet: 'root',
    });
  return id;
}

const inDays = (days: number) => addDays(today(), days);

/** One record of every kind for `owner`, created through ITAM's services as them. */
async function createRecords(
  app: Application,
  owner: string,
  ownerId: string,
  approverId: string,
  vendorId: string,
): Promise<Partial<Record<QualityEntity, string>>> {
  const { container } = app;
  const context: OperationContext = {
    actorId: ownerId,
    sourceType: 'qualitySeed',
  };
  const all = unrestricted;
  const marker = (entity: QualityEntity) => qualityMarker(entity, owner);
  const created: Partial<Record<QualityEntity, string>> = {};
  const step = async (entity: QualityEntity, create: () => Promise<Row>) => {
    try {
      created[entity] = String((await create()).id);
    } catch (cause) {
      throw new Error(
        `Quality test data could not create ${entity} for ${owner}.`,
        { cause },
      );
    }
  };

  await step('people', () =>
    container.resolve(masterDataServiceToken).create(
      'people',
      {
        name: marker('people'),
        email: emailOf(`${username(owner)}_employee`),
        departmentId: SEEDED.department,
      },
      ownerId,
      all('people', 'create'),
    ),
  );
  await step('devices', () =>
    container.resolve(deviceServiceToken).create(
      {
        modelId: SEEDED.laptopModel,
        locationId: SEEDED.location,
        name: marker('devices'),
        serialNo: `Q${QUALITY_SEED}${owner.toUpperCase()}`,
      },
      context,
      all('devices', 'create'),
    ),
  );
  await step('disposalDevices', () =>
    container.resolve(deviceServiceToken).create(
      {
        modelId: SEEDED.laptopModel,
        locationId: SEEDED.location,
        name: marker('disposalDevices'),
        serialNo: `Q${QUALITY_SEED}${owner.toUpperCase()}D`,
      },
      context,
      all('devices', 'create'),
    ),
  );
  await step('stockItems', () =>
    container.resolve(stockServiceToken).create(
      {
        kind: 'consumable',
        name: marker('stockItems'),
        categoryId: SEEDED.cableCategory,
        modelId: SEEDED.cableModel,
        locationId: SEEDED.location,
      },
      context,
      all('stockItems', 'create'),
    ),
  );
  await step('entitlements', () =>
    container.resolve(entitlementServiceToken).create(
      {
        kind: 'perpetual',
        licensingModel: 'perUser',
        seatCount: 5,
        softwareProductId: SEEDED.softwareProduct,
        name: marker('entitlements'),
      },
      context,
      all('entitlements', 'create'),
    ),
  );
  const procurement = container.resolve(procurementServiceToken);
  const order = async (entity: QualityEntity) => {
    const row = await procurement.create(
      {
        reason: 'stockReplenishment',
        description: marker(entity),
        ownerId,
        departmentId: SEEDED.department,
        vendorId,
        neededBy: inDays(30),
      },
      context,
      all('purchaseOrders', 'create'),
    );
    await procurement.setLines(
      String(row.id),
      [
        {
          itemType: 'consumable',
          modelId: SEEDED.cableModel,
          quantity: 2,
          unitPrice: 10,
        },
      ],
      context,
      all('purchaseOrders', 'update'),
    );
    return row;
  };
  await step('purchaseOrders', () => order('purchaseOrders'));
  await step('submittedPurchaseOrders', async () => {
    const row = await order('submittedPurchaseOrders');
    await procurement.submit(
      String(row.id),
      approverId,
      // Fixture submissions must not start an AI review.
      { ...context, sourceType: 'demo' },
      all('purchaseOrders', 'submit'),
    );
    return row;
  });
  await step('repairs', () =>
    container.resolve(repairServiceToken).create(
      {
        deviceId: created.devices!,
        method: 'internal',
        faultCategory: 'other',
        faultDescription: marker('repairs'),
        expectedReturnAt: inDays(14),
        ownerId,
      },
      context,
      all('repairs', 'create'),
    ),
  );
  await step('disposals', () =>
    container.resolve(disposalServiceToken).create(
      {
        method: 'scrap',
        reason: 'endOfLife',
        description: marker('disposals'),
        recipientVendorId: vendorId,
        deviceIds: [created.disposalDevices!],
        ownerId,
      },
      context,
      all('disposals', 'create'),
    ),
  );
  await step('auditTasks', () =>
    container.resolve(auditServiceToken).create(
      {
        name: marker('auditTasks'),
        scope: { deviceIds: [created.devices!] },
        plannedStart: today(),
        plannedEnd: inDays(7),
        executorIds: [ownerId],
        ownerId,
      },
      context,
      all('auditTasks', 'create'),
    ),
  );
  return created;
}

async function generate(
  app: Application,
  database: DatabaseManager,
  password: string,
  existing?: QualityState,
): Promise<QualityState> {
  await assertSeeded(database);
  const kit = await database
    .query()
    .selectFrom('onboardingKits')
    .select('position')
    .where('id', '=', KIT)
    .where('departmentId', '=', PRODUCT)
    .executeTakeFirst<{ position: string }>();
  if (!kit?.position)
    throw new Error('Quality test data needs the seeded designer kit.');
  await createReaderRole(app);
  const state: QualityState = existing ?? {
    version: 1,
    identities: {},
    disposable: [],
    vendorId: '',
    records: {},
  };
  for (const spec of QUALITY_IDENTITIES)
    if (!state.identities[spec.key])
      state.identities[spec.key] = await createPerson(
        app,
        username(spec.key),
        spec.roles,
        password,
      );
  if (!existing) {
    for (const [index, operation] of QUALITY_DISPOSABLE_OPERATIONS.entries()) {
      const onUser = operation.includes('/users/');
      state.disposable.push({
        operation,
        // Acting on another account needs the administrator; ending one's own
        // session needs nothing.
        id: await createPerson(
          app,
          `quality_disposable_${index}`,
          onUser ? ['root'] : ['member'],
          password,
        ),
        ...(onUser
          ? {
              targetId: await createPerson(
                app,
                `quality_target_${index}`,
                ['member'],
                password,
              ),
            }
          : {}),
      });
    }
    const manager = state.identities[QUALITY_APPROVER];
    state.vendorId = String(
      (
        await app.container
          .resolve(masterDataServiceToken)
          .create(
            'vendors',
            { name: `QUALITY-${QUALITY_SEED}-VENDOR`, types: ['equipment'] },
            manager,
            unrestricted('vendors', 'create'),
          )
      ).id,
    );
    for (const spec of QUALITY_IDENTITIES.filter((spec) => spec.owns))
      state.records[spec.key] = await createRecords(
        app,
        spec.key,
        state.identities[spec.key],
        manager,
        state.vendorId,
      );
  }
  const supplement = await createSupplement(
    app,
    state.identities,
    state.vendorId,
    state.records,
    kit.position,
  );
  const deliveries = await approvalDeliveries(
    app,
    [
      state.records.support.submittedPurchaseOrders!,
      state.records.otherSupport.submittedPurchaseOrders!,
      state.records.support.completedOrder!,
    ],
    existing ? 2 : 4,
  );
  state.supplement = { ...supplement, deliveries };
  if (existing) await saveState(database, state);
  else
    await database
      .query()
      .insertInto('itamSettings')
      .values({ key: QUALITY_MARKER, value: state, updatedAt: new Date() })
      .execute();
  return state;
}

/**
 * The component and the plugins' records (access.ts), made on the first
 * start and again after a test removed them. Says whether any was made.
 */
async function addPluginRecords(
  app: Application,
  database: DatabaseManager,
  state: QualityState,
): Promise<boolean> {
  const { support } = state.records;
  const before = JSON.stringify([support.component, state.access]);
  const component =
    support.component &&
    (await database
      .query()
      .selectFrom('stockItems')
      .select('id')
      .where('id', '=', support.component)
      .executeTakeFirst());
  if (!component)
    support.component = await createComponent(app, state.identities.support);
  state.access = await ensureAccess(
    app,
    state.identities,
    support.component!,
    state.access,
  );
  if (JSON.stringify([support.component, state.access]) === before)
    return false;
  await saveState(database, state);
  return true;
}

async function saveState(database: DatabaseManager, state: QualityState) {
  await database
    .query()
    .updateTable('itamSettings')
    .set({ value: state, updatedAt: new Date() })
    .where('key', '=', QUALITY_MARKER)
    .execute();
}

/**
 * The actions the API document declares (`x-cli.action`), by which Studio's
 * permission scan judges the framework's and plugins' operations.
 */
async function documentedActions(app: Application): Promise<string[]> {
  const document = await app.container.resolve(apiDocsToken).getDocument();
  const actions = new Set<string>();
  for (const item of Object.values(document.paths ?? {}))
    for (const operation of Object.values(item ?? {})) {
      const action = (operation as { 'x-cli'?: { action?: unknown } } | null)?.[
        'x-cli'
      ]?.action;
      if (typeof action === 'string') actions.add(action);
    }
  return [...actions];
}

/**
 * The business actions a person holds, read from the running permission
 * sets: every `itam.<collection>/<action>` the register decides on, with
 * `.related` where a record scope narrows it; the ITAM settings item; the
 * agent and command-line actions the gate gives them; and every action the
 * API document declares that they hold — `<type>:<id>/<action>` (pages,
 * settings items) as the authorization decides it, any other as the Agents
 * plugin's caller gate allows it (on the Agents routes that is all ITAM asks
 * of a signed-in person) or, failing that, as the resource of that id.
 */
async function grantsOf(
  app: Application,
  userId: string,
  documented: readonly string[],
): Promise<string[]> {
  const { container } = app;
  const authorization = container.resolve(authorizationToken);
  const principal = { type: 'user', id: userId };
  const access = authorization.for({
    principal,
    subjects: [
      { type: 'authenticated', id: '*' },
      ...(await authorization.subjects.resolveFor(principal)),
    ],
  });
  const authorize = access.authorize.bind(access) as unknown as Authorize;
  const grants = new Set<string>();
  for (const collection of ITAM_COLLECTIONS)
    for (const action of collection.actions) {
      const conditions = await decideWith(authorize, collection.name, action);
      if (!conditions) continue;
      const name = `itam.${collection.name}/${action}`;
      grants.add(conditions.scope === true ? name : `${name}.related`);
    }
  for (const action of ['read', 'update'])
    if (await access.can({ resource: ITAM_SETTINGS_RESOURCE, action }))
      grants.add(`${ITAM_SETTINGS_RESOURCE.id}/${action}`);
  for (const action of await itamActionGate(container).allowed({
    kind: 'user',
    userId,
  } as never))
    grants.add(action);
  const gate = await container
    .resolve(agentsToken)
    .gate.allowed({ kind: 'user', userId, displayName: userId } as never);
  for (const action of documented) {
    const typed = /^([^:/]+):(.+)\/([^/]+)$/.exec(action);
    const bare = /^([^:/]+)\/([^/]+)$/.exec(action);
    if (
      typed
        ? await access.can({
            resource: { type: typed[1], id: typed[2] },
            action: typed[3],
          })
        : gate.has(action) ||
          // A plugin documents a resource's action by the resource's bare
          // id (`config.application/read`).
          (!!bare &&
            (await access.can({
              resource: { type: 'resource', id: bare[1] },
              action: bare[2],
            })))
    )
      grants.add(action);
  }
  // Nobody is granted this one: whoever reads a main list reads its table
  // settings (`accessTo` in server/providers/itam/table-views.ts).
  if (
    Object.values(LIST_TABLES).some(
      ({ collection, settings }) =>
        settings &&
        ['', '.related'].some((reach) =>
          grants.has(`itam.${collection}/read${reach}`),
        ),
    )
  )
    grants.add('tableViews/read');
  return [...grants].sort();
}

/**
 * A record path as the API document writes it: master data's shared routes
 * take the collection as a parameter (`master/{collection}`).
 */
const templateOf = (path: string) =>
  path.startsWith('master/') ? 'master/{collection}' : path;

/** The extra lists a record's own operations carry, beyond update and delete. */
function operationLists(
  entity: QualityEntity,
  owner: string,
  path: string,
): { write: string[]; on: string[] }[] {
  const at = (operation: string) => `POST /api/itam/${path}/{id}/${operation}`;
  switch (entity) {
    case 'handedOverOrder':
    case 'purchaseOrders':
      // The owner and creator can edit the draft, change lines or submit it.
      return [
        {
          write: editorsOf(owner, entity),
          on: [
            `PATCH /api/itam/${path}/{id}`,
            `PUT /api/itam/${path}/{id}/lines`,
            at('submit'),
          ],
        },
      ];
    case 'completedOrder':
      return [
        {
          write: [],
          on: [
            `PATCH /api/itam/${path}/{id}`,
            `PUT /api/itam/${path}/{id}/lines`,
            at('submit'),
            at('withdraw'),
            at('decide'),
          ],
        },
      ];
    case 'submittedPurchaseOrders':
      return [
        // Nobody edits it while it waits for a decision.
        {
          write: editorsOf(owner, entity),
          on: [`PATCH /api/itam/${path}/{id}`],
        },
        // Only the approver it names decides it.
        { write: [QUALITY_APPROVER], on: [at('decide')] },
        // Only the owner takes it back.
        { write: [owner], on: [at('withdraw')] },
      ];
    case 'repairs':
      // Its owner, or whoever may delete repairs, which supervises them.
      return [
        {
          write: [...new Set([...deletersOf(entity), owner])],
          on: [at('complete')],
        },
      ];
    case 'disposals':
      // A draft: only its owner, here its creator too, submits it.
      return [{ write: [owner], on: [at('submit')] }];
    default:
      return [];
  }
}

/**
 * The plugins' records: who reads and changes each. Only the administrator
 * holds the default access, system key and invitation settings; a personal
 * key is its owner's, and the administrator reviews and revokes it as a
 * member's key.
 */
function addAccess(
  entities: QualityManifest['entities'],
  protectedRecords: ProtectedRecord[],
  access: QualityAccess,
  state: QualityState,
) {
  const administrator = ['administrator'];
  const administered = (
    entity: string,
    id: string,
    marker: string,
    readBack: string,
  ) =>
    protectedRecords.push({
      entity,
      id,
      markers: [marker],
      read: administrator,
      write: administrator,
      readBack,
      boundary: 'record-action',
    });
  const { support, manager } = state.identities;
  entities.defaultAccess = [
    {
      id: DEFAULT_ACCESS_KEY,
      kind: 'defaultAccessRule',
      resourceId: 'itam.stockItems',
      stockItemId: state.records.support.component!,
    },
  ];
  administered(
    'defaultAccess',
    DEFAULT_ACCESS_KEY,
    DEFAULT_ACCESS_KEY,
    '/api/authorization/defaultAccess',
  );
  entities.systemApiKeys = [
    {
      id: access.systemIdentityId,
      kind: 'systemApiKey',
      keyId: access.systemKeyId,
      ownerId: manager,
    },
  ];
  administered(
    'systemApiKeys',
    access.systemIdentityId,
    SYSTEM_KEY,
    `/api/systemApiKeys/${access.systemIdentityId}`,
  );
  entities.userInvitations = [
    {
      id: access.invitationId,
      kind: 'pendingInvitation',
      invitedById: state.identities.administrator,
      // No token is kept: this answers with a new link to `/invite/:token`.
      linkFrom: 'POST /api/users/invitations/{invitationId}/resend',
    },
  ];
  administered(
    'userInvitations',
    access.invitationId,
    INVITEE,
    '/api/users/invitations',
  );
  entities.personalApiKeys = [
    { id: access.personalKeyId, kind: 'personalApiKey', ownerId: support },
  ];
  const personal = {
    entity: 'personalApiKeys',
    id: access.personalKeyId,
    markers: [PERSONAL_KEY],
  };
  protectedRecords.push(
    {
      ...personal,
      read: ['support'],
      write: ['support'],
      readBack: `/api/apiKeys/${access.personalKeyId}`,
      boundary: 'personal',
    },
    {
      ...personal,
      read: administrator,
      write: administrator,
      boundary: 'record-action',
      on: ['GET /api/apiKeys/members', 'DELETE /api/apiKeys/members/{keyId}'],
    },
  );
}

async function manifestOf(
  app: Application,
  state: QualityState,
): Promise<QualityManifest> {
  const documented = await documentedActions(app);
  const identities: ManifestIdentity[] = [];
  for (const spec of QUALITY_IDENTITIES) {
    const name = username(spec.key);
    identities.push({
      id: state.identities[spec.key],
      key: spec.key,
      role: spec.key,
      ...(spec.key === 'basicReader'
        ? { permissionSet: BASIC_READER_ROLE }
        : {}),
      username: name,
      source: 'generated',
      purpose: spec.purpose,
      signIn: { email: emailOf(name) },
      grants: await grantsOf(app, state.identities[spec.key], documented),
    });
  }
  const entities: QualityManifest['entities'] = {};
  const protectedRecords: ProtectedRecord[] = [];
  const { deviceNo, categoryId, orderNumbers, receiptId, lineId, deliveries } =
    state.supplement!;
  function addRecord(
    owner: string,
    records: (typeof state.records)[string],
    entity: (typeof QUALITY_ENTITIES)[number],
  ) {
    const id = records[entity];
    if (!id) return;
    const { table, path } = ENTITY_ROUTES[entity];
    const ownerId = state.identities[owner];
    const read = readersOf(table);
    (entities[table] ??= []).push({
      id,
      kind: entity,
      ownerKey: owner,
      ownerId,
      createdById:
        entity === 'handedOverOrder' ? state.identities.leaver : ownerId,
      ...(entity === 'availableDevice'
        ? {
            deviceNo,
            categoryId,
            modelId: AIR,
            locationId: SEEDED.location,
            status: 'inStock',
          }
        : {}),
      ...(entity === 'subscription'
        ? { softwareProductId: SEEDED.softwareProduct }
        : {}),
      ...(entity === 'joiner'
        ? {
            departmentId: PRODUCT,
            locationId: SEEDED.location,
            kitId: KIT,
            employmentStatus: 'pending',
            onboardingOwnerId: ownerId,
          }
        : {}),
      ...(entity === 'leaver'
        ? {
            departmentId: PRODUCT,
            userId: ownerId,
            employmentStatus: 'active',
            onboardingOwnerId: ownerId,
            purchaseOrderId: records.purchaseOrders!,
          }
        : {}),
      ...(entity === 'accessory' || entity === 'receivedAccessory'
        ? {
            modelId: KEYBOARD,
            categoryId: 'cat-keyboard',
            locationId: SEEDED.location,
            totalQuantity: entity === 'accessory' ? 7 : 3,
            purchaseOrderIds:
              entity === 'accessory' ? [] : [records.completedOrder!],
          }
        : {}),
      ...(entity === 'component'
        ? {
            modelId: MEMORY,
            categoryId: 'cat-memory',
            locationId: SEEDED.location,
            totalQuantity: 4,
          }
        : {}),
      ...(orderNumbers[id]
        ? { orderNo: orderNumbers[id], status: 'draft' }
        : {}),
      ...(entity === 'completedOrder'
        ? {
            lineId,
            receiptId,
            stockItemId: records.receivedAccessory!,
            status: 'completed',
          }
        : {}),
      ...(entity === 'repairs' || entity === 'auditTasks'
        ? { deviceId: records.devices ?? null }
        : {}),
      ...(entity === 'disposals'
        ? { deviceId: records.disposalDevices ?? null }
        : {}),
      ...(table === 'purchaseOrders'
        ? {
            vendorId: state.vendorId,
            departmentId:
              owner === 'leaver' ||
              entity === 'handedOverOrder' ||
              entity === 'completedOrder'
                ? PRODUCT
                : SEEDED.department,
          }
        : {}),
      ...(entity === 'submittedPurchaseOrders' || entity === 'completedOrder'
        ? { approverId: state.identities[QUALITY_APPROVER] }
        : {}),
    });
    const markers = [qualityMarker(entity, owner)];
    protectedRecords.push(
      {
        entity: table,
        id,
        markers,
        read,
        // A purchase order's other operations go by their own grants;
        // draft edits are limited to its owner and creator (below).
        write:
          entity === 'completedOrder'
            ? []
            : table === 'purchaseOrders'
              ? readersOf()
              : editorsOf(owner, entity),
        readBack: `/api/itam/${path}/${id}`,
        boundary: 'record-action',
      },
      {
        entity: table,
        id,
        markers,
        read,
        write: deletersOf(entity),
        boundary: 'record-action',
        on: [`DELETE /api/itam/${templateOf(path)}/{id}`],
      },
      ...operationLists(entity, owner, path).map((lists): ProtectedRecord => ({
        entity: table,
        id,
        markers,
        read,
        boundary: 'record-action',
        ...lists,
      })),
    );
  }
  for (const [owner, records] of Object.entries(state.records))
    for (const entity of QUALITY_ENTITIES) addRecord(owner, records, entity);
  // The support person's records stand for every `{id}` a path takes.
  const support = state.records.support ?? {};
  const paths: Record<string, Record<string, string>> = {};
  for (const entity of QUALITY_ENTITIES) {
    const id = support[entity];
    const prefix = `/api/itam/${ENTITY_ROUTES[entity].path}/*`;
    if (id && !paths[prefix]) paths[prefix] = { id };
  }
  // Master data's shared routes take the collection as a parameter; the
  // collection is bound to people, so `{id}` is the support person's employee.
  if (support.people)
    paths['/api/itam/master/{collection}/*'] = { id: support.people };
  Object.assign(paths, {
    '/api/itam/master/people/{id}/onboarding*': { id: support.joiner! },
    '/api/itam/master/people/{id}/recovery': {
      id: state.records.leaver.leaver!,
    },
    '/api/itam/master/people/{id}/mark-left': {
      id: state.records.leaver.leaver!,
    },
    '/api/itam/devices/{id}/assign': { id: support.availableDevice! },
    '/api/itam/stock/{id}/issue': { id: support.accessory! },
    '/api/itam/entitlements/{id}/assign-seats': { id: support.subscription! },
    '/api/importExport/exports/{collection}': { collection: 'devices' },
    '/api/itam/stock/{id}/purchases': { id: support.receivedAccessory! },
    '/api/itam/entitlements/{id}/reveal-key': { id: support.subscription! },
    // `key` is otherwise the default access rule's.
    '/api/itam/settings/{key}': { key: 'general' },
  });
  for (const {
    id,
    notificationId,
    messageId,
    purchaseOrderId,
    recipientId,
    status,
  } of deliveries) {
    const recipient = identities.find((person) => person.id === recipientId)!;
    const links = { purchaseOrderId, recipientId };
    (entities.deliveries ??= []).push({
      id,
      kind: 'approvalDelivery',
      ...links,
      notificationId,
      messageId,
      status,
    });
    (entities.notifications ??= []).push({
      id: notificationId,
      kind: 'approvalNotification',
      ...links,
      deliveryId: id,
    });
    (entities.messages ??= []).push({
      id: messageId,
      kind: 'approvalMessage',
      ...links,
      deliveryId: id,
      notificationId,
    });
    // A bare id also occurs in the request URL and in foreign keys. The
    // scanner needs a marker for the returned record itself.
    const idMarker = (key: string) => `"id":"${key}"`;
    for (const [entity, key, path] of [
      ['deliveries', id, 'deliveries'],
      ['notifications', notificationId, 'logs'],
    ] as const) {
      protectedRecords.push({
        entity,
        id: key,
        markers: [idMarker(key)],
        read: ['administrator'],
        write: [],
        readBack: `/api/notifications/${path}/${key}`,
        boundary: 'record-action',
      });
    }
    protectedRecords.push({
      entity: 'messages',
      id: messageId,
      markers: [idMarker(messageId)],
      read: [recipient.key],
      write: [recipient.key],
      readBack: '/api/notificationInApp/messages',
      boundary: 'personal',
    });
  }
  const access = state.access!;
  addAccess(entities, protectedRecords, access, state);
  // Bind the decision sent back to the requester of the selected order.
  const decision = deliveries.find(
    (row) =>
      row.purchaseOrderId === support.completedOrder &&
      row.recipientId === state.identities.support,
  );
  if (!decision)
    throw new Error('Missing quality approval decision for the requester.');
  return {
    seed: QUALITY_SEED,
    identities,
    authentication: QUALITY_AUTHENTICATION,
    protected: protectedRecords,
    bindings: {
      values: {
        userId: state.identities.support,
        collection: 'people',
        personId: support.joiner!,
        deviceId: support.availableDevice!,
        entitlementId: support.subscription!,
        stockItemId: support.receivedAccessory!,
        purchaseOrderId: support.completedOrder!,
        lineId,
        deliveryId: decision.id,
        logId: decision.notificationId,
        messageId: decision.messageId,
        key: DEFAULT_ACCESS_KEY,
        keyId: access.personalKeyId,
        identityId: access.systemIdentityId,
        invitationId: access.invitationId,
      },
      paths,
    },
    declarations: qualityDeclarations(),
    projects: [],
    entities,
    disposableIdentities: state.disposable.map((person, index) => ({
      id: person.id,
      username: `quality_disposable_${index}`,
      source: 'generated',
      purpose: 'session-invalidation',
      operation: person.operation,
      ...(person.targetId
        ? {
            targetUserId: person.targetId,
            targetUsername: `quality_target_${index}`,
          }
        : {}),
      signIn: { email: emailOf(`quality_disposable_${index}`) },
    })),
  };
}

export async function seedQualityData(
  app: Application,
  password: string,
): Promise<QualitySeedResult> {
  const started = performance.now();
  const database = app.container.resolve(databaseManagerToken);
  const existing = await readState(database);
  await assertQualityIsolation(app, existing);
  let reused = Boolean(existing?.supplement);
  const state = existing?.supplement
    ? existing
    : await generate(app, database, password, existing);
  // Permission tests can remove the role and subscription. Restore only
  // these disposable fixtures and retain the other ids on the next start.
  if (reused) {
    const sets = app.container.resolve(authorizationToken).permissionSets;
    if (!(await sets.get(BASIC_READER_ROLE))) {
      await createReaderRole(app);
      await sets.assign({
        subject: { type: 'user', id: state.identities.basicReader },
        permissionSet: BASIC_READER_ROLE,
      });
      reused = false;
    }
    const subscription = await database
      .query()
      .selectFrom('entitlements')
      .select('id')
      .where('id', '=', state.records.support.subscription!)
      .executeTakeFirst();
    if (!subscription) {
      state.records.support.subscription = await createSubscription(
        app,
        state.identities.support,
      );
      await saveState(database, state);
      reused = false;
    }
  }
  // Added on 2026-12-24, so an earlier dataset gets them here too.
  if (await addPluginRecords(app, database, state)) reused = false;
  const manifest = await manifestOf(app, state);
  const counts: Record<string, number> = {
    identities: manifest.identities.length,
    disposableIdentities: manifest.disposableIdentities.length,
  };
  for (const [table, rows] of Object.entries(manifest.entities))
    counts[table] = rows.length;
  return {
    seed: QUALITY_SEED,
    digest: createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
    durationMs: Math.round(performance.now() - started),
    reused,
    counts,
    manifest,
  };
}
