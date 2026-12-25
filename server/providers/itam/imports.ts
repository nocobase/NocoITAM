import { inventoryTotal, price, lineQuantity } from './inventory-input.js';
import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import type {
  RecordImportDefinition,
  RecordImportField,
  RecordImportGroup,
  RecordImportGroupIssue,
  RecordImportIssue,
} from '@nocobase/app-plugin-import-export/server/tokens';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';

import type { DeviceService, OperationContext } from './devices.js';
import { asText, type Row } from './collection-query.js';
import { findItamCollection } from './collections.js';
import {
  ValidationError,
  BusinessRuleError,
  DuplicateValueError,
  UnauthorizedFieldsError,
  RecordNotFoundError,
} from './errors.js';
import type { EntitlementService } from './entitlements.js';
import type { MasterDataService } from './master-data.js';
import type { LineInput, ProcurementService } from './procurement.js';
import { matchRows, type ReadAccess } from './matching.js';
import { assertInputFields } from './authz-filter.js';
import type { StockService } from './stock.js';

/**
 * What ITAM imports through the import-export plugin
 * (`@nocobase/app-plugin-import-export`, 2026-12-10): each importable
 * collection's fields, header aliases and the collections its references
 * name, and the hooks that write a row through the domain services, so
 * every rule and history entry applies. The plugin reads, checks and
 * reports the file; `registerItamImportExport` in `import-export.ts` registers
 * these with it.
 */
type ImportField = RecordImportField;

export interface ImportSpec {
  readonly fields: readonly ImportField[];
  /** Fields whose value must be unique; also used to find an existing row for upsert. */
  readonly match?: readonly string[];
  readonly defaults?: Readonly<Record<string, unknown>>;
  /**
   * Set when one record is built from several rows (a purchase order, one
   * row per line); imports are then create-only.
   */
  readonly group?: RecordImportGroup;
}

const ref = (
  key: string,
  reference: string,
  required = false,
  aliases: string[] = [],
): ImportField => ({
  key,
  type: 'reference',
  reference,
  required,
  aliases,
});
const text = (
  key: string,
  required = false,
  aliases: string[] = [],
): ImportField => ({ key, type: 'text', required, aliases });
const date = (key: string, aliases: string[] = []): ImportField => ({
  key,
  type: 'date',
  aliases,
});
const num = (key: string, aliases: string[] = []): ImportField => ({
  key,
  type: 'number',
  aliases,
});
const bool = (key: string): ImportField => ({ key, type: 'boolean' });
const en = (
  key: string,
  options: readonly string[],
  required = false,
): ImportField => ({ key, type: 'enum', options, required });

export const IMPORT_SPECS: Readonly<Record<string, ImportSpec>> = {
  manufacturers: {
    fields: [
      text('name', true),
      text('website'),
      text('supportPhone'),
      text('supportEmail'),
      text('supportUrl'),
      text('notes'),
    ],
    match: ['name'],
  },
  vendors: {
    fields: [
      text('name', true),
      {
        key: 'types',
        required: true,
        type: 'list',
        options: [
          'equipment',
          'softwareReseller',
          'serviceProvider',
          'repairProvider',
          'lessor',
          'recycler',
          'other',
        ],
      },
      text('contactName'),
      text('phone'),
      text('email'),
      text('address'),
      text('website'),
      text('notes'),
    ],
    match: ['name'],
  },
  categories: {
    fields: [
      text('name', true),
      ref('parentId', 'categories', false, ['parent']),
      en(
        'appliesTo',
        ['device', 'accessory', 'consumable', 'component', 'entitlement'],
        true,
      ),
      bool('requiresSerial'),
      bool('assignableToPerson'),
      en('depreciationMethod', ['none', 'straightLine']),
      num('usefulLifeMonths'),
      num('residualRate'),
      num('warrantyMonths'),
      num('replacementMonths'),
      num('auditCycleDays'),
    ],
    match: ['name'],
    defaults: { requiresSerial: false, assignableToPerson: true, sort: 0 },
  },
  models: {
    fields: [
      text('name', true, ['model', 'model name']),
      ref('categoryId', 'categories', true, ['category']),
      ref('manufacturerId', 'manufacturers', true, ['manufacturer', 'brand']),
      text('code'),
      text('specification'),
      num('warrantyMonths'),
      date('releaseDate'),
      date('eolDate'),
      date('eosDate'),
    ],
    match: ['name'],
  },
  softwareProducts: {
    fields: [
      text('name', true),
      ref('categoryId', 'categories', true, ['category']),
      ref('manufacturerId', 'manufacturers', false, [
        'manufacturer',
        'publisher',
      ]),
      en('deliveryMethod', ['onPremise', 'saas', 'both'], true),
      text('notes'),
    ],
    match: ['name'],
  },
  locations: {
    fields: [
      text('name', true),
      ref('parentId', 'locations', false, ['parent']),
      en(
        'type',
        [
          'company',
          'campus',
          'building',
          'floor',
          'room',
          'rack',
          'warehouse',
          'other',
        ],
        true,
      ),
      text('address'),
      text('notes'),
    ],
    match: ['name'],
    defaults: { sort: 0 },
  },
  departments: {
    fields: [
      text('name', true),
      ref('parentId', 'departments', false, ['parent']),
      ref('managerId', 'people', false, ['manager']),
    ],
    match: ['name'],
    defaults: { sort: 0 },
  },
  people: {
    fields: [
      text('name', true, ['person', 'employee', 'full name']),
      text('employeeNo', false, ['employee no', 'staff no']),
      text('email'),
      text('phone'),
      ref('departmentId', 'departments', false, ['department']),
      text('position'),
      ref('locationId', 'locations', false, ['location']),
      date('hireDate'),
      date('leaveDate'),
      text('notes'),
    ],
    // No 在职状态 column: it follows the joining and leave dates, which are
    // imported, and creating or updating a person refuses it as an input —
    // the default of `active` this spec used to send failed every row.
    match: ['employeeNo', 'email'],
    defaults: {},
  },
  devices: {
    fields: [
      // Exports from other tools still say asset; both spellings match.
      text('deviceNo', false, [
        'device no',
        'device number',
        'asset no',
        'asset number',
        'asset tag',
        'tag',
      ]),
      text('serialNo', false, ['serial', 'serial number', 'sn']),
      text('name'),
      ref('modelId', 'models', true, ['model']),
      ref('locationId', 'locations', true, ['location']),
      ref('departmentId', 'departments', false, ['department']),
      en('ownership', ['owned', 'leased', 'borrowed', 'byod']),
      ref('vendorId', 'vendors', false, ['vendor', 'supplier']),
      // A leased or borrowed device needs its lender and return date, or
      // creating it is refused (2026-12-10).
      ref('lenderVendorId', 'vendors', false, ['lender', 'lessor']),
      date('returnDueDate', ['return due', 'return date']),
      date('purchaseDate'),
      num('purchasePrice', ['price', 'cost']),
      text('currency'),
      date('warrantyEndDate', ['warranty end', 'warranty']),
      date('plannedReplacementDate'),
      text('notes'),
    ],
    match: ['deviceNo', 'serialNo'],
  },
  stockItems: {
    fields: [
      text('name', true),
      en('kind', ['accessory', 'consumable', 'component'], true),
      ref('categoryId', 'categories', true, ['category']),
      ref('modelId', 'models', false, ['model']),
      ref('manufacturerId', 'manufacturers', false, ['manufacturer']),
      ref('locationId', 'locations', true, ['location']),
      num('totalQuantity', ['quantity', 'qty']),
      num('minimumQuantity', ['minimum']),
      text('notes'),
    ],
    match: ['name'],
  },
  // Both kinds in one file: the kind column says which of the remaining
  // columns apply (the licensing model for both; product key and
  // maintenance for perpetual; billing, console and auto-renew for
  // subscriptions).
  entitlements: {
    fields: [
      en('kind', ['perpetual', 'subscription'], true),
      text('name', true),
      ref('softwareProductId', 'softwareProducts', true, [
        'software',
        'product',
      ]),
      en('licensingModel', ['perUser', 'perDevice', 'site', 'free']),
      en('billingModel', ['perSeat', 'flat']),
      en('billingCycle', ['month', 'quarter', 'year']),
      num('seatCount', ['seats']),
      { ...text('productKey'), writeOnly: true },
      date('startDate', ['effectiveDate']),
      date('expiryDate'),
      date('maintenanceExpiryDate'),
      num('unitPrice'),
      text('currency'),
      bool('autoRenew'),
      text('consoleUrl'),
      text('notes'),
    ],
    match: ['name'],
  },
  // A purchase order is a document with lines, so one row is one line and
  // the rows sharing an order number make one order. The number in the file
  // only groups the rows — the application assigns the order its own number.
  purchaseOrders: {
    fields: [
      text('orderKey', true, ['orderno', 'order no', 'order', 'po', 'pono']),
      en(
        'reason',
        [
          'newHire',
          'batchReplacement',
          'stockReplenishment',
          'project',
          'faultReplacement',
          'other',
        ],
        true,
      ),
      text('description'),
      ref('vendorId', 'vendors', false, ['vendor']),
      ref('departmentId', 'departments', false, ['department']),
      date('neededBy'),
      date('expectedAt', ['expected']),
      text('currency'),
      en(
        'itemType',
        [
          'device',
          'accessory',
          'consumable',
          'component',
          'perpetual',
          'subscription',
        ],
        true,
      ),
      ref('modelId', 'models', false, ['model']),
      ref('softwareProductId', 'softwareProducts', false, [
        'software',
        'product',
      ]),
      { key: 'quantity', type: 'number', required: true, aliases: ['qty'] },
      num('unitPrice', ['price']),
    ],
    group: {
      by: 'orderKey',
      lines: {
        itemType: 'itemType',
        modelId: 'modelId',
        softwareProductId: 'softwareProductId',
        quantity: 'quantity',
        unitPrice: 'unitPrice',
      },
    },
  },
};

const numericFields = Object.entries({
  purchasePrice: price,
  unitPrice: price,
  seatCount: inventoryTotal,
  totalQuantity: inventoryTotal,
  minimumQuantity: inventoryTotal,
  quantity: lineQuantity,
});

// The plugin commits independently of preview, including matched updates.
function checkNumbers(values: Readonly<Row>) {
  for (const [field, schema] of numericFields) {
    const value = values[field];
    if (value === undefined || value === null) continue;
    const result = schema.safeParse(value);
    if (!result.success)
      throw new ValidationError(result.error.issues[0].message, field);
  }
}

/** A purchase order line's own fields, which a refusal may name. */
const LINE_FIELDS: ReadonlySet<string> = new Set(
  Object.values(IMPORT_SPECS.purchaseOrders?.group?.lines ?? {}),
);

/** What an import works under: the caller's operation and record scope. */
export interface ItamImportAccess {
  readonly context: OperationContext;
  readonly conditions: DatabaseAuthorizationConditions;
  readonly read: ReadAccess;
  readonly create?: DatabaseAuthorizationConditions;
  readonly update?: DatabaseAuthorizationConditions;
  readonly lines?: DatabaseAuthorizationConditions;
  updatable?: Set<string>;
}

export function createItamImports(dependencies: {
  database: DatabaseManager;
  masterData: MasterDataService;
  devices: DeviceService;
  stock: StockService;
  entitlements: EntitlementService;
  procurement: ProcurementService;
}): (collection: string) => RecordImportDefinition<ItamImportAccess> {
  const { database, masterData, devices, stock, entitlements, procurement } =
    dependencies;

  /** Every record a reference may name, by its name and its search fields (a number, a code). */
  const lookup = async (collection: string, { read }: ItamImportAccess) => {
    const definition = findItamCollection(collection);
    const columns = ['name', ...(definition?.searchFields ?? [])].filter(
      (column, index, all) =>
        column !== 'id' &&
        all.indexOf(column) === index &&
        (definition?.fields ?? []).includes(column),
    );
    const rows = await matchRows<Row>(database, read, collection, [], columns);
    return rows.map((row) => ({
      id: String(row.id),
      names: columns
        .map((column) => asText(row[column]))
        .filter((name): name is string => Boolean(name)),
    }));
  };

  /** A service's created row, as the plugin reports it. */
  const idOf = (row: Readonly<Record<string, unknown>>) => ({
    id: String(row.id),
  });

  /** A refusal, as the plugin reports it: the service's message and field. */
  const writeIssue = (error: unknown): RecordImportIssue | undefined => {
    if (!(
      error instanceof ValidationError ||
      error instanceof BusinessRuleError ||
      error instanceof DuplicateValueError ||
      error instanceof UnauthorizedFieldsError ||
      error instanceof RecordNotFoundError
    ))
      return undefined;
    const field = (error as { field?: unknown }).field;
    return {
      message: error.message,
      ...(typeof field === 'string' ? { field } : {}),
    };
  };
  const issuesOf = (error: unknown): RecordImportIssue[] => {
    const issue = writeIssue(error);
    if (issue) return [issue];
    console.error('Unexpected ITAM import validation failure', error);
    return [{ writeFailed: true, message: 'Could not save this row.' }];
  };

  /**
   * Writes a new row in a transaction that is then rolled back: the
   * service's own checks run as on the real write, and nothing stays. Only domain
   * refusals may contribute text to the row report.
   */
  class Rollback extends Error {}
  const trial = async (
    write: (connection: DatabaseConnection) => Promise<unknown>,
  ): Promise<RecordImportIssue[]> => {
    try {
      await database.transaction(async (connection) => {
        await write(connection);
        throw new Rollback();
      });
      return [];
    } catch (error) {
      if (error instanceof Rollback) return [];
      return issuesOf(error);
    }
  };

  /** A check that throws what the write would refuse. */
  const refusals = async (
    check: () => Promise<unknown>,
  ): Promise<RecordImportIssue[]> => {
    try {
      await check();
      return [];
    } catch (error) {
      return issuesOf(error);
    }
  };

  /**
   * How each collection writes a row, and checks a new one before writing
   * (2026-12-10): validation answers what the write would refuse, so a
   * file is put right before anything is written. A row that updates an
   * existing record is checked by its write.
   */
  const writer = (
    collection: string,
  ): Pick<
    RecordImportDefinition<ItamImportAccess>,
    'create' | 'update' | 'createGroup' | 'check' | 'checkGroup'
  > => {
    switch (collection) {
      case 'devices':
        return {
          check: async (values, { context, conditions }) =>
            trial(async (connection) => {
              assertInputFields(values, conditions.fieldAccess?.input ?? '*');
              await devices.createWithin(connection, values, context);
            }),
          create: (values, { context, conditions }) =>
            devices.create(values, context, conditions).then(idOf),
          update: (id, values, { context, conditions }) =>
            devices.update(id, values, context, conditions),
        };
      case 'stockItems':
        return {
          check: async (values, { context, conditions }) =>
            trial(async (connection) => {
              assertInputFields(values, conditions.fieldAccess?.input ?? '*');
              await stock.createWithin(connection, values, context);
            }),
          create: (values, { context, conditions }) =>
            stock.create(values, context, conditions).then(idOf),
          update: (id, values, { context, conditions }) =>
            stock.update(id, values, context, conditions),
        };
      case 'entitlements':
        return {
          check: async (values, { context, conditions }) =>
            trial(async (connection) => {
              assertInputFields(values, conditions.fieldAccess?.input ?? '*');
              await entitlements.createWithin(connection, values, context);
            }),
          create: (values, { context, conditions }) =>
            entitlements.create(values, context, conditions).then(idOf),
          update: (id, values, { context, conditions }) =>
            entitlements.update(id, values, context, conditions),
        };
      case 'purchaseOrders': {
        /**
         * The order and its lines are one document, written in one
         * transaction: a line the service refuses leaves no order behind
         * and spends no number. A dry run is the check.
         */
        const write = (
          header: Readonly<Record<string, unknown>>,
          lines: readonly Readonly<Record<string, unknown>>[],
          { context, conditions, lines: lineConditions }: ItamImportAccess,
          dryRun: boolean,
        ) => {
          if (!lineConditions)
            throw new ValidationError('You cannot import this row');
          lines.forEach(checkNumbers);
          return procurement.createWithLines(
            { ...header },
            lines as unknown as LineInput[],
            context,
            conditions,
            lineConditions,
            { dryRun },
          );
        };
        return {
          checkGroup: async (header, lines, access) => {
            const whole = await refusals(() =>
              write(header, lines, access, true),
            );
            if (!whole.some((issue) => LINE_FIELDS.has(issue.field ?? '')))
              return whole;
            // The service stops at the first line it refuses: each line on
            // its own says which ones are wrong, so all of them are fixed
            // in one go.
            const issues: RecordImportGroupIssue[] = [];
            for (const [index, line] of lines.entries())
              for (const issue of await refusals(() =>
                write(header, [line], access, true),
              ))
                issues.push({ ...issue, line: index });
            return issues.length > 0 ? issues : whole;
          },
          createGroup: async (header, lines, access) => {
            const order = await write(header, lines, access, false);
            return { id: String(order?.id) };
          },
        };
      }
      default:
        return {
          check: async (values, { conditions }) =>
            refusals(() =>
              masterData.checkCreate(collection, { ...values }, conditions),
            ),
          create: (values, { context, conditions }) =>
            masterData
              .create(collection, { ...values }, context.actorId, conditions)
              .then(idOf),
          update: (id, values, { context, conditions }) =>
            masterData.update(
              collection,
              id,
              { ...values },
              context.actorId,
              conditions,
            ),
        };
    }
  };

  return (collection) => {
    const spec = IMPORT_SPECS[collection];
    if (!spec)
      throw new ValidationError(
        `Import is not supported for ${collection}`,
        'collection',
      );
    const { match } = spec;
    const hooks = writer(collection);
    if (spec.group) return { ...spec, lookup, writeIssue, ...hooks };
    const { check, create, update } = hooks;
    if (!match?.length || !check || !create || !update)
      throw new Error('Incomplete row import definition');

    // Keep immutable match and creation fields out of both field checks and writes.
    const updateValues = (values: Readonly<Row>) => {
      const writable = { ...values };
      if (collection === 'devices') {
        delete writable.modelId;
        delete writable.deviceNo;
      }
      if (collection === 'stockItems') delete writable.totalQuantity;
      if (collection === 'stockItems' || collection === 'entitlements')
        delete writable.kind;
      return writable;
    };
    // Validation and commit are independent requests. Both choose the grant
    // from the server's match, never from a client-supplied row status.
    const forRow = (
      access: ItamImportAccess,
      values: Readonly<Row>,
      id?: string,
    ) => {
      const conditions = id ? access.update : access.create;
      if (!conditions || (id && access.updatable && !access.updatable.has(id)))
        throw new ValidationError('You cannot import this row');
      checkNumbers(values);
      return { ...access, conditions };
    };
    return {
      ...spec,
      lookup,
      writeIssue,
      existing: async (_, access) => {
        const rows = await matchRows<Row>(
          database,
          access.read,
          collection,
          [],
          match,
        );
        const scope = access.update?.scope;
        if (scope && scope !== true && rows.length) {
          const ids = await matchRows<{ id: string }>(
            database,
            access.read,
            collection,
            [],
            [],
            scope,
          );
          access.updatable = new Set(ids.map((row) => row.id));
        }
        return rows;
      },
      check: async (values, access, id) => {
        try {
          const row = forRow(access, values, id);
          if (id) {
            assertInputFields(
              updateValues(values),
              row.conditions.fieldAccess?.input ?? '*',
            );
            return [];
          }
          return await check(values, row);
        } catch (error) {
          return issuesOf(error);
        }
      },
      create: (values, access) => create(values, forRow(access, values)),
      update: (id, values, access) =>
        update(id, updateValues(values), forRow(access, values, id)),
    };
  };
}
