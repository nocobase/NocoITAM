import {
  defineTableSource,
  type TableSource,
  type TableSourceField,
} from '@nocobase/app-plugin-table-views/shared';

/**
 * The main lists that take table settings (the table-views plugin,
 * 2026-12-21), and the fields their settings may sort and filter by. Shared
 * by the pages and the list routes, so both apply one allow list; it holds
 * data only, since the browser loads it.
 *
 * A field is named here only when it is a column of the list and stored on
 * the Collection: a calculated column (a stock item's available quantity)
 * can be arranged but not sorted by. References are sorted and filtered by
 * neither — their value is an id, and the list's own Filters menu picks them
 * by name. `tests/logic/itam-list-tables.test.ts` holds this to the pages'
 * fields and the Collections.
 */
const text: TableSourceField = { type: 'string', sort: true };
const number: TableSourceField = {
  type: 'number',
  filter: ['eq', 'ne', 'gte', 'lte'],
  sort: true,
};
const date: TableSourceField = {
  type: 'date',
  filter: ['eq', 'gte', 'lte'],
  sort: true,
};
/** ITAM's moments are `datetime` columns: wall-clock text without a zone. */
const moment: TableSourceField = {
  type: 'datetime',
  filter: ['gte', 'lte'],
  sort: true,
};
const choice = (...values: readonly string[]): TableSourceField => ({
  type: 'enum',
  filter: ['eq', 'ne'],
  sort: true,
  values,
});

type Fields = Readonly<Record<string, TableSourceField>>;

/** The fields by Collection, which is what a list route knows. */
const FIELDS: Readonly<Record<string, Fields>> = {
  devices: {
    deviceNo: text,
    name: text,
    serialNo: text,
    status: choice(
      'inStock',
      'inUse',
      'onLoan',
      'inRepair',
      'retired',
      'pendingDisposal',
      'disposed',
      'lost',
    ),
    updatedAt: moment,
  },
  stockItems: {
    name: text,
    totalQuantity: number,
    minimumQuantity: number,
    updatedAt: moment,
  },
  entitlements: {
    name: text,
    kind: choice('perpetual', 'subscription'),
    seatCount: number,
    assignedCount: number,
    complianceStatus: choice('compliant', 'overAllocated', 'idle'),
    expiryDate: date,
    updatedAt: moment,
  },
  purchaseOrders: {
    orderNo: text,
    reason: choice(
      'newHire',
      'batchReplacement',
      'stockReplenishment',
      'project',
      'faultReplacement',
      'other',
    ),
    status: choice(
      'draft',
      'pendingApproval',
      'approved',
      'rejected',
      'ordered',
      'partiallyReceived',
      'completed',
      'cancelled',
    ),
    neededBy: date,
    estimatedTotal: number,
    updatedAt: moment,
  },
  repairs: {
    repairNo: text,
    result: choice(
      'inProgress',
      'repaired',
      'unrepairable',
      'replaced',
      'cancelled',
      'scrapped',
    ),
    faultCategory: choice(
      'screen',
      'keyboard',
      'battery',
      'power',
      'storage',
      'network',
      'system',
      'peripheral',
      'physical',
      'other',
    ),
    method: choice('vendorWarranty', 'sendOut', 'internal'),
    sentAt: date,
    cost: number,
    updatedAt: moment,
  },
  disposals: {
    disposalNo: text,
    method: choice(
      'scrap',
      'sale',
      'donation',
      'returnToLessor',
      'lossWriteOff',
      'other',
    ),
    reason: choice(
      'endOfLife',
      'damaged',
      'uneconomicalRepair',
      'insufficientPerformance',
      'lost',
      'leaseEnded',
      'other',
    ),
    status: choice(
      'draft',
      'pendingApproval',
      'approved',
      'rejected',
      'executed',
    ),
    deviceCount: number,
    bookValueTotal: number,
    disposedAt: date,
    updatedAt: moment,
  },
  auditTasks: {
    name: text,
    status: choice(
      'notStarted',
      'inProgress',
      'pendingDifferences',
      'completed',
      'cancelled',
    ),
    plannedStart: date,
    plannedEnd: date,
    expectedCount: number,
    countedCount: number,
    differenceCount: number,
    updatedAt: moment,
  },
  people: {
    name: text,
    employeeNo: text,
    position: text,
    employmentStatus: choice('pending', 'active', 'left'),
  },
  // A model and a software product are listed as "maker / name", a column
  // sorted by the maker's name (`sortByReference`).
  models: { manufacturerName: text, code: text, updatedAt: moment },
  softwareProducts: {
    manufacturerName: text,
    deliveryMethod: choice('onPremise', 'saas', 'both'),
    updatedAt: moment,
  },
  manufacturers: { name: text, website: text, updatedAt: moment },
  vendors: { name: text, contactName: text, updatedAt: moment },
  // Trees: a table only for the records Asset Steward found, so they sort
  // but have no settings (`settings: false` below).
  categories: { name: text, appliesTo: text, updatedAt: moment },
  locations: { name: text, type: text, address: text, updatedAt: moment },
  departments: { name: text, updatedAt: moment },
};

export interface ListTable {
  /** The Collection the list reads. */
  readonly collection: string;
  readonly source: TableSource;
  /** Whether people may arrange it; a tree page's found records may not. */
  readonly settings: boolean;
}

const table = (
  name: string,
  collection = name,
  settings = true,
): readonly [string, ListTable] => [
  name,
  {
    collection,
    settings,
    source: defineTableSource({
      key: `itam.${name}`,
      fields: FIELDS[collection] ?? {},
    }),
  },
];

/**
 * The lists by name: the Collection's, or the page's for stock items, whose
 * three pages are arranged separately.
 */
export const LIST_TABLES: Readonly<Record<string, ListTable>> =
  Object.fromEntries([
    table('devices'),
    table('accessories', 'stockItems'),
    table('consumables', 'stockItems'),
    table('components', 'stockItems'),
    table('entitlements'),
    table('purchaseOrders'),
    table('repairs'),
    table('disposals'),
    table('auditTasks'),
    table('people'),
    table('models'),
    table('softwareProducts'),
    table('manufacturers'),
    table('vendors'),
    table('categories', 'categories', false),
    table('locations', 'locations', false),
    table('departments', 'departments', false),
  ]);

/** The declaration a Collection's list route checks a request against. */
export const listSourceOf = (collection: string): TableSource | undefined =>
  Object.values(LIST_TABLES).find((entry) => entry.collection === collection)
    ?.source;
