import {
  readSet,
  readableFields,
  canPrice,
  purchaseSources,
  type ReadDecision,
  type ReadSet,
} from './read-visibility.js';
import { pickFields } from './authz-filter.js';
import { projectHistory } from './history-visibility.js';
import type { HistoryEventRecord } from './history.js';
import { entitlementPurchaseCosts } from './entitlements.js';
import { stockUnitPrices } from './stock.js';
import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import type {
  ExpressionBuilder,
  DatabaseManager,
  SelectQuery,
} from '@nocobase/db';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import { DEVICE_STATUSES } from './device-status.js';
import { compileAuthzScope } from './authz-filter.js';
import { asText, decodeRow, type Row } from './collection-query.js';
import { ValidationError } from './errors.js';
import type { SettingsService } from './settings.js';
import { subtreeIds } from './tree-scope.js';
import { addDays, addMonths, dbDateTime, isoDate } from './dates.js';

/**
 * The preset reports and the workbench overview. Every report takes the same
 * filters (period, location, department and category subtree) and
 * returns named sections of rows, so the client renders and exports them the
 * same way. Device rows honour the caller's record filter; cost columns are
 * dropped when the caller may not read cost fields.
 */
export const REPORT_NAMES = [
  'overview',
  'ledger',
  'distribution',
  'costs',
  'perPersonCost',
  'expiry',
  'softwareCompliance',
  'repairs',
  'auditResults',
  'changes',
] as const;
type ReportName = (typeof REPORT_NAMES)[number];

interface ReportFilters {
  readonly from?: string;
  readonly to?: string;
  readonly locationId?: string;
  readonly departmentId?: string;
  readonly categoryId?: string;
}

interface ReportSection {
  readonly key: string;
  readonly columns: readonly string[];
  readonly rows: readonly Row[];
}

export interface ReportResult {
  readonly name: ReportName;
  readonly filters: ReportFilters;
  readonly generatedAt: string;
  readonly canSeeCost: boolean;
  readonly sections: readonly ReportSection[];
  readonly totals: Readonly<Record<string, number | string | null>>;
}

export interface ReportService {
  run(
    name: ReportName,
    filters: ReportFilters,
    conditions: DatabaseAuthorizationConditions,
    read: ReadDecision,
  ): Promise<ReportResult>;
}

export const reportServiceToken: ServiceToken<ReportService> =
  createServiceToken<ReportService>('itam/report-service');

const DAY = 86_400_000;
const monthOf = (value: unknown): string => (asText(value) ?? '').slice(0, 7);
const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const round = (value: number): number => Math.round(value * 100) / 100;
/** When an entitlement ends: a subscription's expiry, a perpetual one's maintenance end. */
const entitlementEnd = (row: Row): string | null =>
  asText(
    row.kind === 'subscription' ? row.expiryDate : row.maintenanceExpiryDate,
  ) ?? null;
const inPeriod = (
  date: unknown,
  scope: { readonly from: string; readonly to: string },
): boolean => {
  const value = asText(date);
  return Boolean(value && value >= scope.from && value <= scope.to);
};

interface Scope {
  readonly from: string;
  readonly to: string;
  readonly locationIds?: readonly string[];
  readonly departmentIds?: readonly string[];
  readonly categoryIds?: readonly string[];
}

export function createReportService(
  database: DatabaseManager,
  settings: SettingsService,
): ReportService {
  return {
    run: (name, filters, conditions, read) =>
      runReport(database, settings, name, filters, conditions, read),
  };
}
async function runReport(
  database: DatabaseManager,
  settings: SettingsService,
  name: ReportName,
  filters: ReportFilters,
  conditions: DatabaseAuthorizationConditions,
  read: ReadDecision,
): Promise<ReportResult> {
  const resolveScope = async (filters: ReportFilters): Promise<Scope> => {
    const today = new Date();
    const from =
      filters.from ??
      isoDate(new Date(today.getFullYear(), today.getMonth(), 1));
    const to = filters.to ?? isoDate(today);
    if (to < from) throw new ValidationError('to is before from', 'to');
    return {
      from,
      to,
      locationIds: filters.locationId
        ? await subtreeIds(
            database,
            'locations',
            [filters.locationId],
            access.get('locations'),
          )
        : undefined,
      departmentIds: filters.departmentId
        ? await subtreeIds(
            database,
            'departments',
            [filters.departmentId],
            access.get('departments'),
          )
        : undefined,
      categoryIds: filters.categoryId
        ? await subtreeIds(
            database,
            'categories',
            [filters.categoryId],
            access.get('categories'),
          )
        : undefined,
    };
  };

  function filterOrganization(query: SelectQuery, scope: Scope): SelectQuery {
    if (scope.locationIds)
      query = query.where(
        'locationId',
        'in',
        scope.locationIds.length ? [...scope.locationIds] : ['__none__'],
      );
    if (scope.departmentIds)
      query = query.where(
        'departmentId',
        'in',
        scope.departmentIds.length ? [...scope.departmentIds] : ['__none__'],
      );
    return query;
  }

  /** A device under the caller's record filter and the report's scope. */
  const inScope =
    (scope: Scope, conditions: DatabaseAuthorizationConditions) =>
    (eb: ExpressionBuilder) =>
      eb.and([
        compileAuthzScope(eb, conditions.scope),
        ...(scope.locationIds
          ? [eb('locationId', 'in', [...scope.locationIds])]
          : []),
        ...(scope.departmentIds
          ? [eb('departmentId', 'in', [...scope.departmentIds])]
          : []),
        ...(scope.categoryIds
          ? [eb('categoryId', 'in', [...scope.categoryIds])]
          : []),
      ]);

  /** Non-disposed devices under the caller's filter and the report scope. */
  const scopedDevices = (
    scope: Scope,
    conditions: DatabaseAuthorizationConditions,
    includeDisposed = false,
  ): SelectQuery => {
    const query = database
      .query()
      .selectFrom('devices')
      .where(inScope(scope, conditions));
    return includeDisposed ? query : query.where('status', '!=', 'disposed');
  };

  /** Records of a device in the report's scope, disposed ones included. */
  const ofScopedDevice =
    (scope: Scope, conditions: DatabaseAuthorizationConditions) =>
    (eb: ExpressionBuilder) =>
      eb(
        'deviceId',
        'in',
        eb.selectFrom('devices').select('id').where(inScope(scope, conditions)),
      );

  if (!REPORT_NAMES.includes(name))
    throw new ValidationError('Unknown report', 'name');
  const sources: Record<ReportName, string[]> = {
    overview: [
      'disposals',
      'repairs',
      'entitlements',
      'departments',
      'locations',
    ],
    distribution: ['departments', 'locations', 'categories'],
    ledger: [
      'models',
      'locations',
      'departments',
      'stockItems',
      'entitlements',
      ...purchaseSources,
    ],
    costs: ['entitlements'],
    perPersonCost: [
      'people',
      'departments',
      'stockHoldings',
      'stockItems',
      'entitlementSeats',
      'entitlements',
      ...purchaseSources,
    ],
    expiry: ['entitlements'],
    softwareCompliance: ['entitlements'],
    repairs: ['repairs', 'models', 'vendors'],
    auditResults: ['auditTasks', 'auditItems'],
    changes: ['historyEvents'],
  };
  const access = await readSet(
    (c) => (c === 'devices' ? Promise.resolve(conditions) : read(c)),
    [
      'devices',
      ...sources[name],
      ...(filters.locationId ? ['locations'] : []),
      ...(filters.departmentId ? ['departments'] : []),
      ...(filters.categoryId ? ['categories'] : []),
    ],
  );
  const { can, within } = access;
  const device = (...fields: string[]) => can('devices', 'id', ...fields);
  const price = canPrice(access);
  const depreciation = device(
    'purchasePrice',
    'depreciationMethod',
    'residualRate',
    'usefulLifeMonths',
  );
  const book = device('bookValue', 'status');
  const repairCost = can('repairs', 'cost');
  const annual = can('entitlements', 'annualCost');
  const license = price && can('entitlements', 'unitPrice');
  const warranty = device('warrantyEndDate', 'status');
  const expiry = can(
    'entitlements',
    'id',
    'kind',
    'expiryDate',
    'maintenanceExpiryDate',
  );
  const seats =
    can(
      'entitlementSeats',
      'id',
      'holderId',
      'holderType',
      'releasedAt',
      'entitlementId',
    ) && can('entitlements', 'id', 'kind', 'seatCount');
  const stockValue =
    price &&
    can('stockItems', 'id') &&
    can(
      'stockHoldings',
      'id',
      'quantity',
      'holderId',
      'holderType',
      'stockItemId',
    );
  const assigned = device('assigneeId', 'assigneeType', 'status');
  const costs = {
    annualDepreciation: assigned && depreciation,
    licenseCost: seats && license,
    subscriptionCost: seats && annual,
    stockCost: stockValue,
  };
  const from = (table: string) =>
    database.query().selectFrom(table).where(within(table));
  const names = async (table: string, ids: readonly string[]) => {
    const unique = [...new Set(ids.filter(Boolean))];
    if (!can(table, 'name') || unique.length === 0)
      return new Map<string, string>();
    const rows = await from(table)
      .select(['id', 'name'])
      .where('id', 'in', unique)
      .execute<{ id: string; name: string }>();
    return new Map(rows.map((row) => [row.id, row.name]));
  };

  const groupBy = (
    rows: readonly Row[],
    key: (row: Row) => string,
    value: (row: Row) => number = () => 1,
  ): Map<string, number> => {
    const result = new Map<string, number>();
    for (const row of rows) {
      const bucket = key(row);
      result.set(bucket, (result.get(bucket) ?? 0) + value(row));
    }
    return result;
  };

  const ageBucket = (purchaseDate: unknown, today: Date): string => {
    const purchased = asText(purchaseDate);
    if (!purchased) return 'unknown';
    const years =
      (today.getTime() - new Date(purchased).getTime()) / (365 * DAY);
    if (years < 1) return '<1';
    if (years < 2) return '1-2';
    if (years < 3) return '2-3';
    if (years < 4) return '3-4';
    return '>4';
  };

  const monthlyDepreciation = (device: Row): number => {
    if (device.depreciationMethod !== 'straightLine') return 0;
    const price = num(device.purchasePrice);
    const months = num(device.usefulLifeMonths);
    if (price <= 0 || months <= 0) return 0;
    const residual = price * num(device.residualRate);
    return (price - residual) / months;
  };

  const monthsBetween = (from: string, to: string): number =>
    Math.max(
      1,
      (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
        (Number(to.slice(5, 7)) - Number(from.slice(5, 7))) +
        1,
    );

  const builders: Record<
    ReportName,
    (
      scope: Scope,
      conditions: DatabaseAuthorizationConditions,
      canSeeCost: boolean,
    ) => Promise<{
      sections: ReportSection[];
      totals: Record<string, number | string | null>;
    }>
  > = {
    async overview(scope, conditions, canSeeCost) {
      const today = new Date();
      const devices = (includeDisposed = false) =>
        scopedDevices(scope, conditions, includeDisposed);
      // Under a filter (2026-12-25) a disposal counts for the devices of it
      // that match, and brings in their share of its proceeds: it is sold as
      // one lot, so each device of it stands for the same part.
      const disposedWithin = async (executed: () => SelectQuery) => {
        const lots = await executed()
          .select(['id', 'deviceCount', 'proceeds'])
          .execute<Row>();
        const matching = await database
          .query()
          .selectFrom('disposalDevices')
          .select('disposalId')
          .select((eb) => [eb.fn.countAll().as('count')])
          .where((eb) =>
            eb(
              'disposalId',
              'in',
              eb
                .selectFrom('disposals')
                .select('id')
                .where('status', '=', 'executed')
                .where('disposedAt', '>=', scope.from)
                .where('disposedAt', '<=', scope.to),
            ),
          )
          .where(ofScopedDevice(scope, conditions))
          .groupBy('disposalId')
          .execute<Row>();
        const counts = new Map(
          matching.map((row) => [String(row.disposalId), num(row.count)]),
        );
        let disposed = 0;
        let proceeds = 0;
        for (const lot of lots) {
          const count = counts.get(String(lot.id)) ?? 0;
          disposed += count;
          if (count > 0)
            proceeds +=
              (num(lot.proceeds) * count) /
              Math.max(num(lot.deviceCount), count);
        }
        return { devices: disposed, proceeds };
      };
      const statuses = await devices(true)
        .select('status')
        .select((eb) => [
          eb.fn.countAll().as('count'),
          ...(book ? [eb.fn.sum('bookValue').as('value')] : []),
        ])
        .groupBy('status')
        .execute<Row>();
      const live = statuses.filter((row) => row.status !== 'disposed');
      const total = live.reduce((sum, row) => sum + num(row.count), 0);
      const byStatus = DEVICE_STATUSES.map((status) => ({
        status,
        count: num(statuses.find((row) => row.status === status)?.count),
      }));
      const inUse = byStatus.reduce(
        (sum, row) =>
          sum + (['inUse', 'onLoan'].includes(row.status) ? row.count : 0),
        0,
      );
      // Creation counts include retired devices and both local calendar days.
      const created = await devices(true)
        .where(
          'createdAt',
          '>=',
          dbDateTime(new Date(`${scope.from}T00:00:00`)),
        )
        .where(
          'createdAt',
          '<',
          dbDateTime(new Date(`${addDays(scope.to, 1)}T00:00:00`)),
        )
        .select((eb) => [eb.fn.countAll().as('count')])
        .executeTakeFirst<Row>();
      const executed = () =>
        from('disposals')
          .where('status', '=', 'executed')
          .where('disposedAt', '>=', scope.from)
          .where('disposedAt', '<=', scope.to);
      const filtered = Boolean(
        scope.locationIds || scope.departmentIds || scope.categoryIds,
      );
      const disposals = filtered
        ? await disposedWithin(executed)
        : await executed()
            .select((eb) => [
              eb.fn.sum('deviceCount').as('devices'),
              eb.fn.sum('proceeds').as('proceeds'),
            ])
            .executeTakeFirst<{ devices: unknown; proceeds: unknown }>();
      // Aggregate equal dates first. The age buckets use elapsed 365-day
      // years, including the current time of day, on every SQL dialect.
      const purchases = await devices(true)
        .select(['purchaseDate', 'status'])
        .select((eb) => [
          eb.fn.countAll().as('count'),
          ...(canSeeCost ? [eb.fn.sum('purchasePrice').as('price')] : []),
        ])
        .groupBy(['purchaseDate', 'status'])
        .execute<Row>();
      // What was paid stays paid when the device goes (2026-12-25), as the
      // cost report counts it.
      const purchaseSpend = purchases
        .filter((row) => inPeriod(row.purchaseDate, scope))
        .reduce((sum, row) => sum + num(row.price), 0);
      // Repairs require a device and block its deletion. Only a restricted
      // reader needs the device ID subquery to narrow the repair total.
      let repairs = from('repairs');
      if (conditions.scope !== true || !device()) {
        repairs = repairs.where(within('devices', 'deviceId'));
      }
      if (filtered) repairs = repairs.where(ofScopedDevice(scope, conditions));
      const repairSpend = await repairs
        .select((eb) => [eb.fn.sum('cost').as('total')])
        .where('actualReturnAt', '>=', scope.from)
        .where('actualReturnAt', '<=', scope.to)
        .executeTakeFirst<{ total: unknown }>();
      const distribution = async (
        field: 'departmentId' | 'locationId',
        table: 'departments' | 'locations',
      ) => {
        const groups = await devices()
          .select(field)
          .select((eb) => [
            eb.fn.countAll().as('count'),
            ...(book ? [eb.fn.sum('bookValue').as('value')] : []),
          ])
          .groupBy(field)
          .execute<Row>();
        const labels = await names(
          table,
          groups.map((row) => asText(row[field]) ?? ''),
        );
        return groups
          .filter((row) => !row[field] || labels.has(asText(row[field]) ?? ''))
          .map((row) => {
            const id = asText(row[field]) ?? '';
            return {
              id,
              name: labels.get(id) ?? '—',
              count: num(row.count),
              bookValue: book ? round(num(row.value)) : null,
            };
          });
      };
      const byDepartment = await distribution('departmentId', 'departments');
      const byLocation = await distribution('locationId', 'locations');
      const ages = groupBy(
        purchases.filter((row) => row.status !== 'disposed'),
        (row) => ageBucket(row.purchaseDate, today),
        (row) => num(row.count),
      );
      const byAge = ['<1', '1-2', '2-3', '3-4', '>4', 'unknown'].map(
        (bucket) => ({ bucket, count: ages.get(bucket) ?? 0 }),
      );
      // One set of grouped counts feeds both compliance and expiry.
      const fields = [
        'complianceStatus',
        'kind',
        'expiryDate',
        'maintenanceExpiryDate',
      ];
      const entitlements = await from('entitlements')
        .select(fields)
        .select((eb) => [eb.fn.countAll().as('count')])
        .groupBy(fields)
        .execute<Row>();
      const compliance = [
        ...groupBy(
          entitlements,
          (row) => asText(row.complianceStatus) ?? 'unknown',
          (row) => num(row.count),
        ),
      ].map(([status, count]) => ({ status, count }));
      const horizon = isoDate(new Date(today.getTime() + 365 * DAY));
      const forecast = new Map<
        string,
        {
          warranty: number;
          entitlements: number;
          replacements: number;
        }
      >();
      const bump = (
        month: string,
        key: 'warranty' | 'entitlements' | 'replacements',
        count: number,
      ) => {
        if (month < isoDate(today).slice(0, 7) || month > horizon.slice(0, 7))
          return;
        const entry = forecast.get(month) ?? {
          warranty: 0,
          entitlements: 0,
          replacements: 0,
        };
        entry[key] += count;
        forecast.set(month, entry);
      };
      // The forecast includes the entire first and last months.
      const start = isoDate(today).slice(0, 7) + '-01';
      const end = addMonths(horizon.slice(0, 7) + '-01', 1);
      for (const [field, key] of [
        ['warrantyEndDate', 'warranty'],
        ['plannedReplacementDate', 'replacements'],
      ] as const) {
        const dates = await devices()
          .where(field, '>=', start)
          .where(field, '<', end)
          .select(field)
          .select((eb) => [eb.fn.countAll().as('count')])
          .groupBy(field)
          .execute<Row>();
        if (!device(field, 'status')) continue;
        for (const row of dates) bump(monthOf(row[field]), key, num(row.count));
      }
      for (const row of entitlements) {
        const ends = entitlementEnd(row);
        if (expiry && ends) bump(monthOf(ends), 'entitlements', num(row.count));
      }
      return {
        sections: [
          { key: 'byStatus', columns: ['status', 'count'], rows: byStatus },
          {
            key: 'byDepartment',
            columns: ['name', 'count', 'bookValue'],
            rows: byDepartment,
          },
          {
            key: 'byLocation',
            columns: ['name', 'count', 'bookValue'],
            rows: byLocation,
          },
          { key: 'byAge', columns: ['bucket', 'count'], rows: byAge },
          {
            key: 'licenseCompliance',
            columns: ['status', 'count'],
            rows: compliance,
          },
          {
            key: 'forecast',
            columns: ['month', 'warranty', 'entitlements', 'replacements'],
            rows: [...forecast]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([month, entry]) => ({ month, ...entry })),
          },
        ],
        totals: {
          devices: total,
          bookValue: book
            ? round(live.reduce((sum, row) => sum + num(row.value), 0))
            : null,
          utilization: total === 0 ? 0 : round(inUse / total),
          createdInPeriod: num(created?.count),
          disposedInPeriod: num(disposals?.devices),
          purchaseSpend: canSeeCost ? round(purchaseSpend) : null,
          repairSpend: repairCost ? round(num(repairSpend?.total)) : null,
          disposalProceeds: can('disposals', 'proceeds')
            ? round(num(disposals?.proceeds))
            : null,
        },
      };
    },

    async ledger(scope, conditions, canSeeCost) {
      const devices = (
        await scopedDevices(scope, conditions, true)
          .selectAll()
          .orderBy(device('deviceNo') ? 'deviceNo' : 'id', 'asc')
          .limit(5000)
          .execute<Row>()
      ).map((row) => decodeRow(row));
      const modelNames = await names(
        'models',
        devices.map((a) => String(a.modelId)),
      );
      const locationNames = await names(
        'locations',
        devices.map((a) => String(a.locationId)),
      );
      const departmentNames = await names(
        'departments',
        devices.map((a) => asText(a.departmentId) ?? ''),
      );
      const stock = (
        await from('stockItems')
          .selectAll()
          .orderBy(can('stockItems', 'name') ? 'name' : 'id')
          .limit(5000)
          .execute<Row>()
      ).map((r) => decodeRow(r));
      const entitlements = (
        await from('entitlements')
          .selectAll()
          .orderBy(can('entitlements', 'name') ? 'name' : 'id')
          .limit(5000)
          .execute<Row>()
      ).map((r) => decodeRow(r));
      const cost = (value: unknown) => (canSeeCost ? value : null);
      const stockPrices = price
        ? await stockUnitPrices(database, access)
        : new Map<string, number>();
      const entitlementCosts = license
        ? await entitlementPurchaseCosts(database, access)
        : new Map<string, number>();
      return {
        sections: [
          {
            key: 'devices',
            columns: [
              'deviceNo',
              'name',
              'model',
              'status',
              'location',
              'department',
              'purchaseDate',
              'purchasePrice',
              'bookValue',
            ],
            rows: devices.map((a) => ({
              id: a.id,
              deviceNo: a.deviceNo,
              name: a.name,
              model: modelNames.get(String(a.modelId)) ?? '',
              status: a.status,
              location: locationNames.get(String(a.locationId)) ?? '',
              department:
                departmentNames.get(asText(a.departmentId) ?? '') ?? '',
              purchaseDate: a.purchaseDate,
              purchasePrice: cost(a.purchasePrice),
              bookValue: a.bookValue,
            })),
          },
          {
            key: 'stock',
            columns: [
              'name',
              'kind',
              'totalQuantity',
              'usedQuantity',
              'unitPrice',
            ],
            rows: stock.map((s) => ({
              id: s.id,
              name: s.name,
              kind: s.kind,
              totalQuantity: s.totalQuantity,
              usedQuantity: s.usedQuantity,
              unitPrice: stockPrices.get(String(s.id)) ?? null,
            })),
          },
          {
            key: 'entitlements',
            columns: [
              'name',
              'entitlementKind',
              'seatCount',
              'assignedCount',
              'complianceStatus',
              'expiryDate',
              'purchasePrice',
              'annualCost',
            ],
            rows: entitlements.map((e) => ({
              id: e.id,
              name: e.name,
              entitlementKind: e.kind,
              seatCount: e.seatCount,
              assignedCount: e.assignedCount,
              complianceStatus: e.complianceStatus,
              expiryDate: e.expiryDate,
              purchasePrice: entitlementCosts.get(String(e.id)) ?? null,
              annualCost: e.annualCost,
            })),
          },
        ],
        totals: {
          devices: devices.length,
          stock: stock.length,
          entitlements: entitlements.length,
        },
      };
    },

    async distribution(scope, conditions, canSeeCost) {
      const overview = await builders.overview(scope, conditions, canSeeCost);
      const live = await scopedDevices(scope, conditions)
        .select(['categoryId'])
        .execute<Row>();
      const categoryNames = await names(
        'categories',
        live.map((a) => String(a.categoryId)),
      );
      const byCategory = [...groupBy(live, (a) => String(a.categoryId))]
        .filter(([id]) => categoryNames.has(id))
        .map(([id, count]) => ({
          id,
          name: categoryNames.get(id) ?? '—',
          count,
        }));
      return {
        sections: [
          ...overview.sections.filter((section) =>
            ['byStatus', 'byLocation', 'byDepartment', 'byAge'].includes(
              section.key,
            ),
          ),
          { key: 'byCategory', columns: ['name', 'count'], rows: byCategory },
        ],
        totals: { devices: overview.totals.devices },
      };
    },

    async costs(scope, conditions, canSeeCost) {
      const devices = (
        await scopedDevices(scope, conditions, true).selectAll().execute<Row>()
      ).map((r) => decodeRow(r));
      const spendByMonth = groupBy(
        devices.filter((a) => inPeriod(a.purchaseDate, scope)),
        (a) => monthOf(a.purchaseDate),
        (a) => num(a.purchasePrice),
      );
      const live = devices.filter((a) => a.status !== 'disposed');
      const months = monthsBetween(scope.from, scope.to);
      const periodDepreciation = live.reduce(
        (sum, a) => sum + monthlyDepreciation(a) * months,
        0,
      );
      const subscriptions = await from('entitlements')
        .select(['id', 'name', 'annualCost', 'billingCycle'])
        .where('kind', '=', 'subscription')
        .execute<Row>();
      const subscriptionAnnual = subscriptions.reduce(
        (sum, s) => sum + num(s.annualCost),
        0,
      );
      const hide = (rows: Row[]) => (canSeeCost ? rows : []);
      return {
        sections: [
          {
            key: 'spendByMonth',
            columns: ['month', 'amount'],
            rows: hide(
              [...spendByMonth]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([month, amount]) => ({ month, amount: round(amount) })),
            ),
          },
          {
            key: 'subscriptions',
            columns: ['name', 'billingCycle', 'annualCost'],
            rows: subscriptions.map((s) => ({
              id: s.id,
              name: s.name,
              billingCycle: s.billingCycle,
              annualCost: s.annualCost,
            })),
          },
        ],
        totals: {
          purchaseSpend: canSeeCost
            ? round([...spendByMonth.values()].reduce((a, b) => a + b, 0))
            : null,
          bookValue: book
            ? round(live.reduce((sum, a) => sum + num(a.bookValue), 0))
            : null,
          periodDepreciation: depreciation ? round(periodDepreciation) : null,
          subscriptionAnnualCost: annual ? round(subscriptionAnnual) : null,
        },
      };
    },

    async perPersonCost(scope, conditions) {
      const canSeeCost = Object.values(costs).some(Boolean);
      const devices = (
        await scopedDevices(scope, conditions).selectAll().execute<Row>()
      ).map((r) => decodeRow(r));
      const people = await filterOrganization(from('people'), scope)
        .select(['id', 'name', 'departmentId'])
        .where('employmentStatus', '!=', 'left')
        .execute<Row>();
      // One join for both kinds: a perpetual seat costs its share of the
      // purchase price spread over three years, a subscription seat its
      // share of the annualised cost.
      const seats = await from('entitlementSeats')
        .where(within('entitlements'))
        .innerJoin(
          'entitlements',
          'entitlements.id',
          'entitlementSeats.entitlementId',
        )
        .select([
          'entitlementSeats.holderId as holderId',
          'entitlements.id as entitlementId',
          'entitlements.kind as kind',
          'entitlements.annualCost as annualCost',
          'entitlements.seatCount as seatCount',
        ])
        .where('entitlementSeats.holderType', '=', 'person')
        .where('entitlementSeats.releasedAt', 'is', null)
        .execute<Row>();
      const stockPrices = price
        ? await stockUnitPrices(database, access)
        : new Map<string, number>();
      const entitlementCosts = license
        ? await entitlementPurchaseCosts(database, access)
        : new Map<string, number>();
      const stock = await from('stockHoldings')
        .where(within('stockItems'))
        .innerJoin('stockItems', 'stockItems.id', 'stockHoldings.stockItemId')
        .select([
          'stockHoldings.holderId as holderId',
          'stockHoldings.quantity as quantity',
          'stockItems.id as stockItemId',
        ])
        .where('stockHoldings.holderType', '=', 'person')
        .execute<Row>();
      const perSeat = (price: unknown, seatCount: unknown) =>
        num(seatCount) > 0 ? num(price) / num(seatCount) : 0;
      const perPerson = people.map((person) => {
        const id = String(person.id);
        const held = devices.filter(
          (a) => a.assigneeType === 'person' && a.assigneeId === id,
        );
        const depreciation = !costs.annualDepreciation
          ? 0
          : held.reduce((sum, a) => sum + monthlyDepreciation(a) * 12, 0);
        const heldSeats = seats.filter((s) => s.holderId === id);
        const licenseCost = !costs.licenseCost
          ? 0
          : heldSeats
              .filter((s) => s.kind === 'perpetual')
              .reduce(
                (sum, s) =>
                  sum +
                  perSeat(
                    entitlementCosts.get(String(s.entitlementId)) ?? 0,
                    s.seatCount,
                  ) /
                    3,
                0,
              );
        const subscriptionCost = !costs.subscriptionCost
          ? 0
          : heldSeats
              .filter((s) => s.kind === 'subscription')
              .reduce((sum, s) => sum + perSeat(s.annualCost, s.seatCount), 0);
        const stockCost = !costs.stockCost
          ? 0
          : stock
              .filter((s) => s.holderId === id)
              .reduce(
                (sum, s) =>
                  sum +
                  num(s.quantity) *
                    (stockPrices.get(String(s.stockItemId)) ?? 0),
                0,
              );
        return {
          id,
          name: person.name,
          departmentId: person.departmentId,
          devices: held.length,
          annualDepreciation: round(depreciation),
          licenseCost: round(licenseCost),
          subscriptionCost: round(subscriptionCost),
          stockCost: round(stockCost),
          total: round(
            depreciation + licenseCost + subscriptionCost + stockCost,
          ),
        };
      });
      const departmentNames = await names(
        'departments',
        people.map((p) => asText(p.departmentId) ?? ''),
      );
      const byDepartment = [
        ...groupBy(perPerson, (p) => asText(p.departmentId) ?? ''),
      ]
        .filter(([id]) => !id || departmentNames.has(id))
        .map(([id, headcount]) => {
          const members = perPerson.filter(
            (p) => (asText(p.departmentId) ?? '') === id,
          );
          const total = members.reduce((sum, p) => sum + p.total, 0);
          return {
            id,
            name: departmentNames.get(id) ?? '—',
            headcount,
            total: round(total),
            perHead: round(headcount ? total / headcount : 0),
          };
        });
      const hide = (rows: Row[]) => (canSeeCost ? rows : []);
      return {
        sections: [
          {
            key: 'byDepartment',
            columns: ['name', 'headcount', 'total', 'perHead'],
            rows: hide(byDepartment),
          },
          {
            key: 'byPerson',
            columns: [
              'name',
              'devices',
              'annualDepreciation',
              'licenseCost',
              'subscriptionCost',
              'stockCost',
              'total',
            ],
            rows: hide(
              perPerson
                .sort((a, b) => b.total - a.total)
                .map((person) => ({
                  ...person,
                  departmentId: departmentNames.has(String(person.departmentId))
                    ? person.departmentId
                    : null,
                })),
            ),
          },
        ],
        totals: {
          headcount: perPerson.length,
          annualTotal: canSeeCost
            ? round(perPerson.reduce((sum, p) => sum + p.total, 0))
            : null,
          perHead:
            canSeeCost && perPerson.length
              ? round(
                  perPerson.reduce((sum, p) => sum + p.total, 0) /
                    perPerson.length,
                )
              : null,
        },
      };
    },

    async expiry(scope, conditions) {
      const today = isoDate(new Date());
      const horizon = isoDate(new Date(Date.now() + 365 * DAY));
      const devices = await scopedDevices(scope, conditions)
        .select(['id', 'deviceNo', 'name', 'warrantyEndDate'])
        .where('warrantyEndDate', '>=', today)
        .where('warrantyEndDate', '<=', horizon)
        .orderBy('warrantyEndDate')
        .execute<Row>();
      // A subscription ends at its expiry, a perpetual entitlement at its
      // maintenance end; the report lists that date as `expiryDate`.
      const entitlements = (
        await from('entitlements')
          .select(['id', 'kind', 'name', 'expiryDate', 'maintenanceExpiryDate'])
          .execute<Row>()
      )
        .map((e) => ({
          id: e.id,
          kind: e.kind,
          name: e.name,
          expiryDate: entitlementEnd(e),
        }))
        .filter(
          (e) =>
            e.expiryDate && e.expiryDate >= today && e.expiryDate <= horizon,
        )
        .sort((a, b) =>
          String(a.expiryDate).localeCompare(String(b.expiryDate)),
        );
      const months = new Map<
        string,
        { warranty: number; entitlements: number }
      >();
      const bump = (month: string, key: 'warranty' | 'entitlements') => {
        const entry = months.get(month) ?? {
          warranty: 0,
          entitlements: 0,
        };
        entry[key] += 1;
        months.set(month, entry);
      };
      if (warranty)
        devices.forEach((a) => bump(monthOf(a.warrantyEndDate), 'warranty'));
      if (expiry)
        entitlements.forEach((e) =>
          bump(monthOf(e.expiryDate), 'entitlements'),
        );
      return {
        sections: [
          {
            key: 'byMonth',
            columns: ['month', 'warranty', 'entitlements'],
            rows: [...months]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([month, entry]) => ({ month, ...entry })),
          },
          {
            key: 'warranty',
            columns: ['deviceNo', 'name', 'warrantyEndDate'],
            rows: devices,
          },
          {
            key: 'entitlements',
            columns: ['name', 'entitlementKind', 'expiryDate'],
            rows: entitlements.map((e) => ({ ...e, entitlementKind: e.kind })),
          },
        ],
        totals: {
          warranty: devices.length,
          entitlements: entitlements.length,
        },
      };
    },

    async softwareCompliance() {
      const entitlements = await from('entitlements')
        .selectAll()
        .orderBy(can('entitlements', 'name') ? 'name' : 'id')
        .execute<Row>();
      const rows = entitlements.map((l) => {
        // A null seat count means unlimited seats (site, free and flat-priced
        // licences): such an entitlement is never over-allocated nor idle.
        const seatCount = l.seatCount == null ? null : num(l.seatCount);
        const assignedCount = num(l.assignedCount);
        return {
          id: l.id,
          name: l.name,
          entitlementKind: l.kind,
          seatCount,
          assignedCount,
          complianceStatus: l.complianceStatus,
          overBy:
            seatCount === null ? 0 : Math.max(0, assignedCount - seatCount),
          idle: seatCount === null ? 0 : Math.max(0, seatCount - assignedCount),
        };
      });
      return {
        sections: [
          {
            key: 'entitlements',
            columns: [
              'name',
              'entitlementKind',
              'seatCount',
              'assignedCount',
              'complianceStatus',
            ],
            rows,
          },
          {
            key: 'overAllocated',
            columns: ['name', 'seatCount', 'assignedCount', 'overBy'],
            rows: rows.filter((r) => r.overBy > 0),
          },
          {
            key: 'idle',
            columns: ['name', 'seatCount', 'assignedCount', 'idle'],
            rows: rows.filter((r) => r.idle > 0),
          },
        ],
        totals: {
          entitlements: rows.length,
          seats: rows.reduce((sum, r) => sum + (r.seatCount ?? 0), 0),
          assigned: rows.reduce((sum, r) => sum + r.assignedCount, 0),
          overAllocated: rows.filter((r) => r.overBy > 0).length,
        },
      };
    },

    async repairs(scope, conditions) {
      const canSeeCost = repairCost;
      const candidates = (
        await from('repairs')
          .where(within('devices', 'deviceId'))
          .selectAll()
          .where('sentAt', '>=', scope.from)
          .where('sentAt', '<=', scope.to)
          .execute<Row>()
      ).map((r) => decodeRow(r));
      const deviceModels = await scopedDevices(scope, conditions, true)
        .select(['id', 'modelId'])
        .where(
          'id',
          'in',
          candidates.map((r) => String(r.deviceId)),
        )
        .execute<Row>();
      const modelOf = new Map(
        deviceModels.map((a) => [String(a.id), String(a.modelId)]),
      );
      const repairs = candidates.filter((row) =>
        modelOf.has(String(row.deviceId)),
      );
      const modelNames = await names('models', [...modelOf.values()]);
      const modelTotals = groupBy(
        await scopedDevices(scope, conditions)
          .select(['modelId'])
          .execute<Row>(),
        (a) => String(a.modelId),
      );
      const byModel = [
        ...groupBy(repairs, (r) => modelOf.get(String(r.deviceId)) ?? ''),
      ]
        .filter(([id]) => modelNames.has(id))
        .map(([modelId, count]) => ({
          id: modelId,
          name: modelNames.get(modelId) ?? '—',
          repairs: count,
          devices: modelTotals.get(modelId) ?? 0,
          failureRate: modelTotals.get(modelId)
            ? round(count / (modelTotals.get(modelId) ?? 1))
            : null,
        }));
      const vendorNames = await names(
        'vendors',
        repairs.map((r) => asText(r.vendorId) ?? ''),
      );
      const byVendor = [
        ...groupBy(
          repairs.filter((r) => r.vendorId),
          (r) => String(r.vendorId),
        ),
      ]
        .filter(([id]) => vendorNames.has(id))
        .map(([vendorId, count]) => {
          const rows = repairs.filter((r) => String(r.vendorId) === vendorId);
          const finished = rows.filter((r) => r.actualReturnAt);
          const days = finished.reduce(
            (sum, r) =>
              sum +
              (new Date(String(r.actualReturnAt)).getTime() -
                new Date(String(r.sentAt)).getTime()) /
                DAY,
            0,
          );
          return {
            id: vendorId,
            name: vendorNames.get(vendorId) ?? '—',
            repairs: count,
            cost: canSeeCost
              ? round(rows.reduce((sum, r) => sum + num(r.cost), 0))
              : null,
            averageDays: finished.length ? round(days / finished.length) : null,
            repaired: rows.filter((r) => r.result === 'repaired').length,
          };
        });
      return {
        sections: [
          {
            key: 'byModel',
            columns: ['name', 'devices', 'repairs', 'failureRate'],
            rows: byModel,
          },
          {
            key: 'byVendor',
            columns: ['name', 'repairs', 'repaired', 'averageDays', 'cost'],
            rows: byVendor,
          },
        ],
        totals: {
          repairs: repairs.length,
          repairCost: canSeeCost
            ? round(repairs.reduce((sum, r) => sum + num(r.cost), 0))
            : null,
        },
      };
    },

    async auditResults(scope) {
      const tasks = (
        await from('auditTasks')
          .selectAll()
          .where('plannedStart', '<=', scope.to)
          .where('plannedEnd', '>=', scope.from)
          .orderBy('plannedStart', 'desc')
          .execute<Row>()
      ).map((r) => decodeRow(r, { jsonFields: ['scope', 'executorIds'] }));
      const items = await from('auditItems')
        .where((eb) =>
          conditions.scope === true
            ? eb.and([])
            : within('devices', 'deviceId')(eb),
        )
        .select(['auditTaskId', 'result', 'resolution'])
        .where(
          'auditTaskId',
          'in',
          tasks.map((t) => String(t.id)),
        )
        .execute<Row>();
      const rows = tasks.map((task) => {
        const mine = items.filter((i) => i.auditTaskId === task.id);
        const counted = mine.filter(
          (i) => i.result !== 'notCounted' && i.result !== 'unregistered',
        ).length;
        return {
          id: task.id,
          name: task.name,
          status: task.status,
          plannedStart: task.plannedStart,
          plannedEnd: task.plannedEnd,
          expected: num(task.expectedCount),
          counted,
          coverage: num(task.expectedCount)
            ? round(counted / num(task.expectedCount))
            : null,
          differences: mine.filter((i) =>
            ['mismatch', 'notFound', 'unregistered'].includes(String(i.result)),
          ).length,
        };
      });
      const byResult = [...groupBy(items, (i) => String(i.result))].map(
        ([result, count]) => ({ result, count }),
      );
      const byResolution = [
        ...groupBy(
          items.filter((i) => i.resolution !== 'unresolved'),
          (i) => String(i.resolution),
        ),
      ].map(([resolution, count]) => ({ resolution, count }));
      return {
        sections: [
          {
            key: 'tasks',
            columns: [
              'name',
              'status',
              'plannedStart',
              'plannedEnd',
              'expected',
              'counted',
              'coverage',
              'differences',
            ],
            rows,
          },
          { key: 'byResult', columns: ['result', 'count'], rows: byResult },
          {
            key: 'byResolution',
            columns: ['resolution', 'count'],
            rows: byResolution,
          },
        ],
        totals: {
          tasks: rows.length,
          differences: rows.reduce((sum, r) => sum + r.differences, 0),
        },
      };
    },

    async changes(scope, conditions) {
      const fromDate = dbDateTime(new Date(`${scope.from}T00:00:00`));
      const toDate = dbDateTime(new Date(`${scope.to}T23:59:59.999`));
      const deviceIds = (
        await scopedDevices(scope, conditions, true)
          .select('id')
          .execute<{ id: string }>()
      ).map((a) => a.id);
      const rawEvents = (
        await from('historyEvents')
          .selectAll()
          .where('subjectType', '=', 'devices')
          .where('subjectId', 'in', deviceIds)
          .where('createdAt', '>=', fromDate)
          .where('createdAt', '<=', toDate)
          .orderBy('createdAt', 'desc')
          .limit(2000)
          .execute<Row>()
      ).map(
        (r) =>
          decodeRow(r, {
            jsonFields: ['payload'],
          }) as unknown as HistoryEventRecord,
      );
      const { events } = await projectHistory(
        database,
        'devices',
        { fields: readableFields('devices', conditions), read },
        rawEvents,
        [],
      );
      const deviceLabels = await from('devices')
        .select(['id', 'deviceNo', 'name'])
        .where('id', 'in', deviceIds)
        .execute<Row>();
      const labelOf = new Map(
        deviceLabels.map((a) => [
          String(a.id),
          `${String(a.deviceNo)} ${String(a.name)}`,
        ]),
      );
      const disposed = events.filter(
        (e) => e.type === 'statusChange' && e.payload?.to === 'disposed',
      ).length;
      return {
        sections: [
          {
            key: 'summary',
            columns: ['type', 'count'],
            rows: [
              ...groupBy(
                events.map((e) => ({ ...e })),
                (e) => String(e.type),
              ),
            ].map(([type, count]) => ({ type, count })),
          },
          {
            key: 'events',
            columns: ['createdAt', 'device', 'type', 'summary'],
            rows: events.map((e) => ({
              id: e.id,
              deviceId: e.subjectId,
              createdAt: e.createdAt,
              device: labelOf.get(String(e.subjectId)) ?? '',
              type: e.type,
              summary: e.summary,
            })),
          },
        ],
        totals: {
          events: events.length,
          created: events.filter((e) => e.type === 'created').length,
          disposed,
          transfers: events.filter((e) => e.type === 'transfer').length,
          statusChanges: events.filter((e) => e.type === 'statusChange').length,
        },
      };
    },
  };

  const general = await settings.get('general');

  for (const [table, field, id] of [
    ['locations', 'locationId', filters.locationId],
    ['departments', 'departmentId', filters.departmentId],
    ['categories', 'categoryId', filters.categoryId],
  ] as const) {
    if (
      id &&
      (!device(field) ||
        (name === 'perPersonCost' &&
          table !== 'categories' &&
          !can('people', field)) ||
        (table !== 'categories' && !can(table, 'path')) ||
        !(await from(table)
          .select('id')
          .where('id', '=', id)
          .executeTakeFirst()))
    )
      throw new ValidationError('Invalid report filter', field);
  }
  const resolved = await resolveScope(filters);
  const { sections, totals } = await builders[name](
    resolved,
    conditions,
    device('purchasePrice'),
  );
  const visible = visibleReport(name, access, sections, totals, costs);
  return {
    name,
    filters: { ...filters, from: resolved.from, to: resolved.to },
    generatedAt: new Date().toISOString(),
    canSeeCost:
      name === 'repairs'
        ? repairCost && can('repairs', 'id', 'sentAt', 'deviceId')
        : name === 'perPersonCost'
          ? visible.sections.length > 0
          : device('purchasePrice') || book || annual || price,
    sections: visible.sections,
    totals: { ...visible.totals, currency: general.currency },
  };
}

// Apply the same projection to JSON rows (including link ids), CSV columns
// and derived totals. A hidden input also hides any statistic based on it.
function visibleReport(
  name: ReportName,
  access: ReadSet,
  sections: ReportSection[],
  totals: Record<string, number | string | null>,
  costs: Record<string, boolean>,
) {
  const { can, get } = access;
  const d = (...keys: string[]) => can('devices', 'id', ...keys);
  const e = (...keys: string[]) => can('entitlements', 'id', ...keys);
  const r = (...keys: string[]) => can('repairs', 'id', 'deviceId', ...keys);
  const decisions: Record<string, boolean> = {};
  const columns: Record<string, Record<string, boolean>> = {};
  const aliases: Record<string, string> = {
    entitlementKind: 'kind',
    model: 'modelId',
    department: 'departmentId',
    location: 'locationId',
  };
  const direct = (
    key: string,
    table: string,
    extra: Record<string, boolean> = {},
  ) => {
    decisions[key] = can(table, 'id');
    const fields = sections.find((s) => s.key === key)?.columns ?? [];
    columns[key] = {
      ...Object.fromEntries(
        fields.map((field) => [field, can(table, aliases[field] ?? field)]),
      ),
      ...extra,
    };
  };
  const keep = (rules: Record<string, boolean>) => {
    for (const key of Object.keys(totals)) if (!rules[key]) delete totals[key];
  };
  const label = (table: string) => can(table, 'id', 'name');
  const book = d('bookValue', 'status');
  const expiry = e('kind', 'expiryDate', 'maintenanceExpiryDate');
  const warranty = d('status', 'warrantyEndDate');
  const compliance = e('complianceStatus');
  const purchase = d('purchaseDate', 'purchasePrice');
  switch (name) {
    case 'overview':
    case 'distribution': {
      const live = d('status');
      const disposal = can('disposals', 'id', 'status', 'disposedAt');
      Object.assign(decisions, {
        byStatus: live,
        byDepartment: live && d('departmentId') && label('departments'),
        byLocation: live && d('locationId') && label('locations'),
        byCategory: live && d('categoryId') && label('categories'),
        byAge: live && d('purchaseDate'),
        licenseCompliance: compliance,
        forecast: warranty || expiry || d('status', 'plannedReplacementDate'),
      });
      columns.byDepartment = columns.byLocation = { bookValue: book };
      columns.forecast = {
        warranty,
        entitlements: expiry,
        replacements: d('status', 'plannedReplacementDate'),
      };
      keep({
        devices: live,
        utilization: live,
        bookValue: book,
        createdInPeriod: d('createdAt'),
        disposedInPeriod: disposal && can('disposals', 'deviceCount'),
        purchaseSpend: live && purchase,
        repairSpend: r('actualReturnAt', 'cost'),
        disposalProceeds: disposal && can('disposals', 'proceeds'),
      });
      break;
    }
    case 'ledger':
      direct('devices', 'devices', {
        model: d('modelId') && label('models'),
        location: d('locationId') && label('locations'),
        department: d('departmentId') && label('departments'),
      });
      direct('stock', 'stockItems', { unitPrice: canPrice(access) });
      direct('entitlements', 'entitlements', {
        purchasePrice: e('unitPrice') && canPrice(access),
      });
      keep(decisions);
      break;
    case 'costs':
      decisions.spendByMonth = purchase;
      direct('subscriptions', 'entitlements');
      decisions.subscriptions = e('kind', 'annualCost');
      keep({
        purchaseSpend: purchase,
        bookValue: book,
        periodDepreciation: d(
          'status',
          'depreciationMethod',
          'purchasePrice',
          'usefulLifeMonths',
          'residualRate',
        ),
        subscriptionAnnualCost: decisions.subscriptions,
      });
      break;
    case 'perPersonCost': {
      const people = can('people', 'id', 'employmentStatus');
      const any = people && Object.values(costs).some(Boolean);
      decisions.byPerson = any;
      decisions.byDepartment =
        any && can('people', 'departmentId') && label('departments');
      columns.byPerson = {
        ...costs,
        name: can('people', 'name'),
        departmentId: decisions.byDepartment,
        devices: d('status', 'assigneeType', 'assigneeId'),
      };
      keep({ headcount: people, annualTotal: any, perHead: any });
      break;
    }
    case 'expiry':
      direct('warranty', 'devices');
      direct('entitlements', 'entitlements');
      Object.assign(decisions, {
        warranty: warranty && d('id'),
        entitlements: expiry,
        byMonth: warranty || expiry,
      });
      columns.byMonth = { warranty, entitlements: expiry };
      keep(decisions);
      break;
    case 'softwareCompliance': {
      const counts = e('seatCount', 'assignedCount');
      direct('entitlements', 'entitlements', { overBy: counts, idle: counts });
      columns.overAllocated = columns.idle = columns.entitlements!;
      decisions.overAllocated = decisions.idle = counts;
      keep({
        entitlements: e(),
        seats: e('seatCount'),
        assigned: e('assignedCount'),
        overAllocated: counts,
      });
      break;
    }
    case 'repairs': {
      const repairs = r('sentAt');
      decisions.byModel = repairs && d('modelId', 'status') && label('models');
      decisions.byVendor = repairs && r('vendorId') && label('vendors');
      columns.byVendor = {
        cost: r('cost'),
        averageDays: r('actualReturnAt'),
        repaired: r('result'),
      };
      keep({ repairs, repairCost: repairs && r('cost') });
      break;
    }
    case 'auditResults': {
      const tasks = can('auditTasks', 'id', 'plannedStart', 'plannedEnd');
      const items =
        tasks && can('auditItems', 'id', 'auditTaskId', 'result', 'deviceId');
      const expected =
        can('auditTasks', 'expectedCount') &&
        get('auditItems')?.scope === true &&
        get('devices')?.scope === true;
      direct('tasks', 'auditTasks', {
        expected: items && expected,
        counted: items,
        coverage: items && expected,
        differences: items,
      });
      Object.assign(decisions, {
        tasks,
        byResult: items,
        byResolution: items && can('auditItems', 'resolution'),
      });
      keep({ tasks, differences: items });
      break;
    }
    case 'changes': {
      const events =
        can(
          'historyEvents',
          'id',
          'subjectType',
          'subjectId',
          'createdAt',
          'type',
        ) && d('id');
      decisions.events = decisions.summary = events;
      columns.events = {
        device: d('name', 'deviceNo'),
        summary: can(
          'historyEvents',
          'summary',
          'payload',
          'sourceType',
          'sourceId',
        ),
      };
      keep({
        events,
        created: events,
        transfers: events,
        statusChanges: events,
        disposed: events && d('status') && can('historyEvents', 'payload'),
      });
    }
  }
  return {
    totals,
    sections: sections
      .filter((s) => decisions[s.key])
      .map((s) => {
        const allowed = (key: string) => columns[s.key]?.[key] !== false;
        const fields = new Set([
          ...s.columns,
          'id',
          ...Object.keys(columns[s.key] ?? {}),
        ]);
        if (s.key === 'events') fields.add('deviceId');
        if (name === 'expiry' && s.key === 'entitlements') fields.add('kind');
        const permitted = [...fields].filter(allowed);
        return {
          ...s,
          columns: s.columns.filter(allowed),
          rows: s.rows.map((row) => pickFields(row, permitted)),
        };
      }),
  };
}
