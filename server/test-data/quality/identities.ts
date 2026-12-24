/**
 * The people of the quality dataset (APP_TEST_DATA=quality) and the
 * permission boundaries they stand on either side of.
 *
 * ITAM's model (.agents/rules/itam-authorization.md, itam-people.md): only IT
 * signs in. The IT Asset Manager set holds every business operation; IT
 * support is the same set minus approving and deleting
 * (`minusApprovalAndDeletion`); the administrator holds root, which also
 * alone deletes devices; a person with only Member holds no business access.
 * Every record scope is all records, so no grant reaches only related
 * records. What differs between two people of the same set are the rules
 * every role is bound by: only a request's owner or creator edits, submits or withdraws
 * it, only the approver it names decides it, and only a repair's owner or
 * someone who may delete repairs completes it. Each identity is the nearest
 * outsider of the next.
 */

export const QUALITY_SEED = 8301;
export const BASIC_READER_ROLE = 'quality-basic-reader';
export const qualityMarker = (entity: string, owner: string) =>
  `QUALITY-${QUALITY_SEED}-${entity.toUpperCase()}-${owner.toUpperCase()}`;

export interface QualityIdentitySpec {
  /** The name the manifest's read and write lists use. */
  readonly key: string;
  /** Its permission sets in the Users plugin's role scope (`member` only for no business role). */
  readonly roles: readonly string[];
  /** Whether to generate a full share of the original business records. */
  readonly owns: boolean;
  readonly purpose: string;
}

export const QUALITY_IDENTITIES: readonly QualityIdentitySpec[] = [
  {
    key: 'administrator',
    roles: ['root'],
    owns: false,
    purpose:
      'Administrator (root): every record, every settings page, and alone deletes devices.',
  },
  {
    key: 'manager',
    roles: ['itam-asset-manager'],
    owns: false,
    purpose:
      'IT Asset Manager: every operation, the approver every request in the dataset names.',
  },
  {
    key: 'otherManager',
    roles: ['itam-asset-manager'],
    owns: false,
    purpose:
      'A second IT Asset Manager: holds approve, but no request names them, the nearest outsider for deciding.',
  },
  {
    key: 'support',
    roles: ['itam-it-support'],
    owns: true,
    purpose:
      'IT support: the manager minus approving and deleting; owns requests, repairs, counts and disposals.',
  },
  {
    key: 'otherSupport',
    roles: ['itam-it-support'],
    owns: true,
    purpose:
      'A second IT support: holds the same grants, the nearest outsider for the first one’s requests.',
  },
  {
    key: 'member',
    roles: ['member'],
    owns: false,
    purpose: 'Member only: signs in but holds no ITAM business access.',
  },
  {
    key: 'basicReader',
    roles: [BASIC_READER_ROLE],
    owns: false,
    purpose:
      'Read and export basic device and entitlement fields without costs or keys.',
  },
  {
    key: 'leaver',
    roles: ['itam-it-support'],
    owns: false,
    purpose:
      'IT operator approaching departure with a draft order to hand over.',
  },
];

/**
 * The kinds of record each owner gets, in the order their relations need. A
 * device comes twice: one under repair and counted, and one on the disposal
 * (a disposal names at least one device). A purchase order comes twice too:
 * a draft, which only its owner edits, and one submitted to the manager,
 * which only that approver decides.
 */
export const QUALITY_ENTITIES = [
  'people',
  'devices',
  'disposalDevices',
  'stockItems',
  'entitlements',
  'purchaseOrders',
  'submittedPurchaseOrders',
  'repairs',
  'disposals',
  'auditTasks',
  'availableDevice',
  'subscription',
  'accessory',
  'component',
  'receivedAccessory',
  'completedOrder',
  'joiner',
  'leaver',
  'handedOverOrder',
] as const;

export type QualityEntity = (typeof QUALITY_ENTITIES)[number];

/** Where each kind lives: its table, its record path and the field a marker goes in. */
export const ENTITY_ROUTES: Readonly<
  Record<
    QualityEntity,
    {
      readonly table: string;
      readonly path: string;
      readonly markerField: string;
    }
  >
> = {
  joiner: { table: 'people', path: 'master/people', markerField: 'name' },
  leaver: { table: 'people', path: 'master/people', markerField: 'name' },
  availableDevice: { table: 'devices', path: 'devices', markerField: 'name' },
  subscription: {
    table: 'entitlements',
    path: 'entitlements',
    markerField: 'name',
  },
  accessory: { table: 'stockItems', path: 'stock', markerField: 'name' },
  component: { table: 'stockItems', path: 'stock', markerField: 'name' },
  receivedAccessory: {
    table: 'stockItems',
    path: 'stock',
    markerField: 'name',
  },
  completedOrder: {
    table: 'purchaseOrders',
    path: 'purchase-orders',
    markerField: 'description',
  },
  handedOverOrder: {
    table: 'purchaseOrders',
    path: 'purchase-orders',
    markerField: 'description',
  },
  people: { table: 'people', path: 'master/people', markerField: 'name' },
  devices: { table: 'devices', path: 'devices', markerField: 'name' },
  disposalDevices: { table: 'devices', path: 'devices', markerField: 'name' },
  stockItems: { table: 'stockItems', path: 'stock', markerField: 'name' },
  entitlements: {
    table: 'entitlements',
    path: 'entitlements',
    markerField: 'name',
  },
  purchaseOrders: {
    table: 'purchaseOrders',
    path: 'purchase-orders',
    markerField: 'description',
  },
  submittedPurchaseOrders: {
    table: 'purchaseOrders',
    path: 'purchase-orders',
    markerField: 'description',
  },
  repairs: {
    table: 'repairs',
    path: 'repairs',
    markerField: 'faultDescription',
  },
  disposals: {
    table: 'disposals',
    path: 'disposals',
    markerField: 'description',
  },
  auditTasks: { table: 'auditTasks', path: 'audits', markerField: 'name' },
};

/** The operations that end the acting session, each given its own person. */
export const QUALITY_DISPOSABLE_OPERATIONS = [
  'POST /api/auth/sign-out',
  'POST /api/auth/change-password',
  'POST /api/auth/revoke-sessions',
  'POST /api/auth/revoke-other-sessions',
  'POST /api/users/{userId}/resetPassword',
  'POST /api/users/{userId}/revokeSessions',
  'POST /api/users/{userId}/disable',
  'DELETE /api/users/{userId}',
] as const;

const keysWith = (set: string) =>
  QUALITY_IDENTITIES.filter((spec) => spec.roles.includes(set)).map(
    (spec) => spec.key,
  );
const managers = keysWith('itam-asset-manager');
const supports = keysWith('itam-it-support');

/** Who may read any record: the administrator and everyone in IT. */
export function readersOf(table?: string): string[] {
  const basic = table === 'devices' || table === 'entitlements';
  return [
    'administrator',
    ...managers,
    ...supports,
    ...(basic ? ['basicReader'] : []),
  ];
}

/**
 * Who may change a record `owner` owns with its update.
 *
 * A draft purchase order only its owner edits (`requireOwner` in
 * procurement.ts binds root too); a submitted one nobody edits until it is
 * decided or withdrawn. Everything else every holder of update edits.
 */
export function editorsOf(owner: string, entity: QualityEntity): string[] {
  if (entity === 'purchaseOrders') return [owner];
  if (entity === 'handedOverOrder') return [owner, 'leaver'];
  if (entity === 'submittedPurchaseOrders' || entity === 'completedOrder')
    return [];
  return readersOf();
}

/**
 * Who may delete a record: whoever holds delete on it (the managers, IT
 * support not), and root past the business rules. A submitted purchase
 * order its approval step still names only root deletes, taking the
 * approval with it. Devices only root deletes, and not while a repair, a
 * count or a disposal names them. The free device has no such reference.
 * A completed order is blocked even for root by the stock it received.
 */
export function deletersOf(entity: QualityEntity): string[] {
  if (entity === 'devices' || entity === 'disposalDevices') return [];
  if (entity === 'completedOrder') return [];
  if (entity === 'submittedPurchaseOrders' || entity === 'availableDevice')
    return ['administrator'];
  return ['administrator', ...managers];
}

/** The approver every request in the dataset names. */
export const QUALITY_APPROVER = 'manager';

export const QUALITY_AUTHENTICATION = {
  password: {
    method: 'POST',
    path: '/api/auth/sign-in/email',
    body: { email: '{email}', password: '{password}' },
    secretEnv: 'QUALITY_SEED_PASSWORD',
  },
  session: { path: '/api/auth/get-session' },
  document: { path: '/api/swagger', identity: 'administrator' },
  /**
   * Held by every signed-in person: ITAM's gate gives the first two
   * (itam-agents/gate.ts) and the Agents plugin's gate the third, which ITAM
   * narrows no further. They say only that a route needs a sign-in.
   */
  signedInActions: [
    'agents.agents/view',
    'itam.plans/create',
    'itam.records/view',
  ],
};

/**
 * The business action each `/api/itam` record write checks, which the API
 * document does not carry: its writes are closed to the command line
 * (`docs.write` in server/routes/itam/http.ts), so they name no `x-cli`
 * action. Each is the `itam.<collection>/<action>` the route decides on
 * (`createCrudRoutes` and each domain's `operation(path, action)`), the
 * same name the manifest's grants use.
 */
const DOMAIN_WRITES: Readonly<
  Record<
    string,
    {
      readonly collection: string;
      readonly operations: Readonly<Record<string, string>>;
    }
  >
> = {
  devices: {
    collection: 'devices',
    operations: {
      assign: 'assign',
      loan: 'loan',
      return: 'return',
      transfer: 'transfer',
      reserve: 'reserve',
      unreserve: 'reserve',
      'mark-lost': 'update',
      restore: 'update',
      retire: 'update',
      reactivate: 'update',
      'correct-status': 'correctStatus',
    },
  },
  stock: {
    collection: 'stockItems',
    operations: {
      'stock-in': 'stockIn',
      adjust: 'update',
      issue: 'issue',
      'take-back': 'issue',
    },
  },
  entitlements: {
    collection: 'entitlements',
    operations: {
      'adjust-seats': 'update',
      'assign-seats': 'assignSeat',
      'reclaim-seats': 'assignSeat',
      'reveal-key': 'viewKey',
      'seat-key': 'assignSeat',
    },
  },
  'purchase-orders': {
    collection: 'purchaseOrders',
    operations: {
      submit: 'submit',
      withdraw: 'submit',
      decide: 'approve',
      order: 'order',
      receive: 'receive',
      'receive-batch': 'receive',
      'receipt-check': 'receive',
      'document-text': 'update',
      'receipt-runs': 'receive',
      cancel: 'update',
    },
  },
  repairs: { collection: 'repairs', operations: { complete: 'complete' } },
  audits: {
    collection: 'auditTasks',
    operations: {
      start: 'start',
      count: 'count',
      'add-unregistered': 'count',
      finish: 'finish',
      resolve: 'resolve',
      cancel: 'cancel',
    },
  },
  disposals: {
    collection: 'disposals',
    operations: {
      devices: 'update',
      submit: 'submit',
      withdraw: 'submit',
      decide: 'approve',
      execute: 'execute',
    },
  },
};

export interface QualityDeclaration {
  readonly on: string[];
  readonly action: string;
}

/** The record writes of every ITAM domain with the action each checks. */
export function qualityDeclarations(): QualityDeclaration[] {
  const declarations: QualityDeclaration[] = [];
  const declare = (on: string, collection: string, action: string) =>
    declarations.push({ on: [on], action: `itam.${collection}/${action}` });
  for (const [path, { collection, operations }] of Object.entries(
    DOMAIN_WRITES,
  )) {
    declare(`POST /api/itam/${path}`, collection, 'create');
    declare(`PATCH /api/itam/${path}/{id}`, collection, 'update');
    declare(`DELETE /api/itam/${path}/{id}`, collection, 'delete');
    for (const [operation, action] of Object.entries(operations))
      declare(`POST /api/itam/${path}/{id}/${operation}`, collection, action);
  }
  declare('POST /api/itam/devices/batch', 'devices', 'create');
  declare(
    'PUT /api/itam/purchase-orders/{id}/lines',
    'purchaseOrders',
    'update',
  );
  declare('POST /api/itam/master/people/{id}/mark-left', 'people', 'markLeft');
  declarations.push({
    on: ['PUT /api/itam/settings/{key}'],
    action: 'itam.settings/update',
  });
  declarations.push({
    on: [
      'GET /api/notifications/logs',
      'GET /api/notifications/logs/{logId}',
      'GET /api/notifications/deliveries',
      'GET /api/notifications/deliveries/{deliveryId}',
    ],
    action: 'notification/read',
  });
  return declarations;
}
