import { protectReferences } from './references.js';
import { lockRows } from './locks.js';
import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { JsonObject, LifecycleRuntime } from '@nocobase/lifecycle';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import {
  PURCHASE_ORDER_LIFECYCLE,
  type PurchaseOrderState,
} from '../../lifecycles/purchase-orders.js';
import type { ApprovalEnginePort, ApprovalMove } from './approval-engine.js';
import {
  requestTitle,
  requireReason,
  type ApprovalService,
} from './approvals.js';
import type { DeviceService, OperationContext } from './devices.js';
import {
  assertInputFields,
  compileAuthzScope,
  outputFields,
  pickFields,
  unrestricted,
} from './authz-filter.js';
import {
  asText,
  decodeRow,
  listCollection,
  type ListOptions,
  type ListResult,
  type Row,
} from './collection-query.js';
import { PURCHASE_ORDERS_COLLECTION } from './collections.js';
import {
  BusinessRuleError,
  DeleteBlockedError,
  RecordNotFoundError,
  UnauthorizedFieldsError,
  ValidationError,
  type DeleteImpact,
  type DeleteOptions,
} from './errors.js';
import type { HistoryService } from './history.js';
import { countRows, reference, unrestrictedImpact } from './delete-parts.js';
import type { ApproverDirectory } from './approvers.js';
import { lifecycleRefusal, boundLifecycleIn } from './lifecycles.js';
import type { EntitlementService } from './entitlements.js';
import type { NumberingService } from './numbering.js';
import type { SettingsService } from './settings.js';
import type { ReceiptRunService } from './receipt-runs.js';
import type { StockService } from './stock.js';
import { addMonths, dbMonthStart, today } from './dates.js';
import { OPEN_PURCHASE_ORDER_STATUSES } from './recovery.js';

/** Rolls back a dry run's transaction once every check has passed. */
class DryRun extends Error {}

/**
 * Purchase orders: request → approval → order → receipt → stock-in. Receiving
 * a line generates the records its item type calls for — devices (pending
 * receipt), stock quantity, or an entitlement of either kind — inside one
 * transaction with the receipt row, so the ledger and the order agree.
 */
export const PO_REASONS = [
  'newHire',
  'batchReplacement',
  'stockReplenishment',
  'project',
  'faultReplacement',
  'other',
] as const;
export const LINE_ITEM_TYPES = [
  'device',
  'accessory',
  'consumable',
  'component',
  'perpetual',
  'subscription',
] as const;
export type LineItemType = (typeof LINE_ITEM_TYPES)[number];

export interface LineInput {
  readonly id?: string;
  readonly itemType: LineItemType;
  readonly modelId?: string | null;
  readonly softwareProductId?: string | null;
  readonly quantity: number;
  readonly unitPrice?: number | null;
}

interface ReceiveInput {
  readonly lineId: string;
  readonly quantity: number;
  readonly notes?: string | null;
  /** Devices: one serial per unit; stock: the item to add to (or created); entitlements: extra fields. */
  readonly serialNos?: readonly string[];
  readonly locationId?: string;
  readonly stockItemId?: string | null;
  /** Entitlements: the record to add the seats to (or created). */
  readonly entitlementId?: string | null;
  readonly extra?: Row;
}

interface ReceiveBatchInput {
  readonly runId?: string | null;
  readonly receipts: readonly ReceiveInput[];
}

export interface ProcurementService {
  list(
    options: ListOptions,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<ListResult>;
  get(
    id: string,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row | undefined>;
  create(
    input: Row,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row>;
  /** Only the sample generator restores drafts owned by disabled or departed staff. */
  createDemoDraft(input: Row, actorId: string): Promise<{ id: string }>;
  /**
   * An order the demo shows as received long ago (2026-11-23): created
   * through the lifecycle, so it is bound to its definition and keeps its
   * parameter snapshot, then closed as `completed` in the same transaction
   * without the steps between, which a historical order never went through
   * here. `values` are the order's own fields; its state is not among them.
   */
  recordCompleted(values: Row, actorId: string, at: Date): Promise<void>;
  update(
    id: string,
    input: Row,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row>;
  deleteImpact(
    id: string,
    options?: DeleteOptions,
    connection?: DatabaseConnection,
  ): Promise<DeleteImpact>;
  delete(
    id: string,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
    options?: DeleteOptions,
  ): Promise<void>;
  lines(id: string): Promise<readonly Row[]>;
  /**
   * Replaces the order's lines. `lineConditions` is the caller's decision on
   * `purchaseOrderLines`: a field they may not read (a price, for a role
   * without cost access) is neither written from the input nor cleared by
   * the null the client sends in its place.
   */
  setLines(
    id: string,
    lines: readonly LineInput[],
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
    lineConditions?: DatabaseAuthorizationConditions,
  ): Promise<readonly Row[]>;
  /**
   * Creates a draft order with its lines in one transaction: a line the
   * service refuses leaves no order behind and spends no order number. With
   * `dryRun` it runs every check and writes nothing — an import validates
   * its orders so (2026-12-10). Answers the order, or nothing on a dry run.
   */
  createWithLines(
    input: Row,
    lines: readonly LineInput[],
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
    lineConditions: DatabaseAuthorizationConditions,
    options?: { readonly dryRun?: boolean },
  ): Promise<Row | undefined>;
  /** Sends the order for approval; `approverId` is who is being asked. */
  submit(
    id: string,
    approverId: string | undefined,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row>;
  withdraw(
    id: string,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row>;
  decide(
    id: string,
    decision: 'approved' | 'rejected',
    comment: string | undefined,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row>;
  markOrdered(
    id: string,
    input: { orderedAt?: string; expectedAt?: string | null },
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row>;
  receive(
    id: string,
    input: ReceiveInput,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row>;
  /**
   * Receives several lines at once, in one transaction: the batch receiving
   * form, filled by hand or prepared by the assistant from a delivery
   * document (`runId`, whose run it closes).
   */
  receiveBatch(
    id: string,
    input: ReceiveBatchInput,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row>;
  /**
   * An administrator ended the approval in the approvals plugin: the order
   * is a draft again, in the approval's transaction (2026-12-22).
   */
  terminateApproval(
    connection: DatabaseConnection,
    id: string,
    context: OperationContext,
  ): Promise<void>;
  cancel(
    id: string,
    reason: string,
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
  ): Promise<Row>;
  receipts(id: string): Promise<readonly Row[]>;
  /** Records this order generated (devices, stock items, entitlements). */
  generated(
    id: string,
    connection?: DatabaseConnection,
  ): Promise<readonly Row[]>;
}

export const procurementServiceToken: ServiceToken<ProcurementService> =
  createServiceToken<ProcurementService>('itam/procurement-service');

/** Reads a string-ish value from loosely typed input. */
const str = (value: unknown, fallback = ''): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : fallback;

const LIFECYCLE_FIELDS = new Set([
  'status',
  'statusChangedAt',
  'lifecycleVersion',
  // The definition the record is bound to: runtime.create() alone writes it.
  'lifecycleDefinition',
  'orderNo',
  'estimatedTotal',
  'orderedAt',
  'receivedAt',
  'cancelReason',
]);
/**
 * A rejected order is editable like a draft: it may be submitted again
 * (`submit` accepts `draft` and `rejected`), and asking the same approver
 * for the same thing they just refused is the one thing that cannot help.
 * `pendingApproval` is missing on purpose — an order under review does not
 * change under the approver's feet; withdraw it first.
 */
const EDITABLE_STATUSES = new Set([
  'draft',
  'rejected',
  'approved',
  'ordered',
  'partiallyReceived',
]);
/** Where an order is still its 负责人's to shape: nothing decided yet. */
const UNDECIDED_STATUSES = new Set(['draft', 'rejected']);
/**
 * Whether a write only hands the record over — changes who answers for it
 * and nothing else. Anyone who may update the record may do that while it is
 * open (2026-10-05), whoever they are and whatever else the status would
 * refuse: handing a request over is not editing what it asks for, and a
 * request whose 负责人 had left was stuck, since only its owner or its
 * creator could touch it and in the ordinary case both were the person who
 * had gone.
 */
const onlyHandsOver = (input: object): boolean => {
  const keys = Object.keys(input);
  return keys.length === 1 && keys[0] === 'ownerId';
};

/**
 * Where the request itself is settled: the approval was given for what the
 * order said then, so what it asks for stops changing. What still moves is
 * the delivery — `expectedAt` by hand, `orderedAt` and `receivedAt` through
 * the operations. The lines are fixed too: `setLines` refuses past
 * `UNDECIDED_STATUSES`.
 */
const SETTLED_STATUSES = new Set(['approved', 'ordered', 'partiallyReceived']);
const SETTLED_EDITABLE = new Set(['expectedAt']);

/** What the receipt dialog asks for each kind of line (`extra`). */
const RECEIVE_EXTRA: Readonly<Record<LineItemType, readonly string[]>> = {
  device: ['name', 'departmentId', 'warrantyEndDate', 'ownerId'],
  accessory: ['name', 'minimumQuantity', 'ownerId'],
  consumable: ['name', 'minimumQuantity', 'ownerId'],
  component: ['name', 'minimumQuantity', 'ownerId'],
  perpetual: [
    'name',
    'licensingModel',
    'maintenanceExpiryDate',
    'productKey',
    'ownerId',
  ],
  subscription: [
    'name',
    'licensingModel',
    'billingModel',
    'billingCycle',
    'unitPrice',
    'expiryDate',
    'autoRenew',
    'ownerId',
  ],
};

export function createProcurementService(deps: {
  database: DatabaseManager;
  history: HistoryService;
  numbering: NumberingService;
  settings: SettingsService;
  approvals: ApprovalService;
  engine: ApprovalEnginePort;
  lifecycles: LifecycleRuntime;
  devices: DeviceService;
  stock: StockService;
  entitlements: EntitlementService;
  receiptRuns: ReceiptRunService;
  approvers: ApproverDirectory;
}): ProcurementService {
  const {
    database,
    history,
    lifecycles,
    numbering,
    settings,
    approvals,
    engine,
    devices,
    stock,
    entitlements,
    receiptRuns,
    approvers,
  } = deps;
  const definition = PURCHASE_ORDERS_COLLECTION;

  const load = async (
    id: string,
    conditions: DatabaseAuthorizationConditions,
    connection?: DatabaseConnection,
  ): Promise<Row> => {
    if (connection) await lockRows(connection, 'purchaseOrders', [id]);
    const row = await (connection ? connection.query : database.query())
      .selectFrom('purchaseOrders')
      .selectAll()
      .where('id', '=', id)
      .where((eb) => compileAuthzScope(eb, conditions.scope))
      .executeTakeFirst<Row>();
    if (!row) throw new RecordNotFoundError('purchaseOrders', id);
    return decodeRow(row);
  };
  const findRaw = async (
    id: string,
    connection?: DatabaseConnection,
  ): Promise<Row | undefined> => {
    const row = await (connection ? connection.query : database.query())
      .selectFrom('purchaseOrders')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst<Row>();
    return row ? decodeRow(row) : undefined;
  };
  const shape = (row: Row, conditions: DatabaseAuthorizationConditions): Row =>
    pickFields(row, outputFields(definition.fields, conditions));

  // Resolve permission sets before opening the SQLite write transaction.
  const eligibleOwner = async (input: Row) =>
    !('ownerId' in input) ||
    (typeof input.ownerId === 'string' &&
      !!input.ownerId &&
      (await approvers.canOwnPurchaseOrder(input.ownerId)));
  const invalidOwner = () =>
    new BusinessRuleError(
      'Choose an owner who can update purchase orders',
      'INVALID_PURCHASE_OWNER',
    );

  /** Creates a draft order in `connection`'s transaction; answers its id. */
  const createIn = async (
    connection: DatabaseConnection,
    input: Row,
    context: OperationContext,
  ): Promise<string> => {
    const id = crypto.randomUUID();
    await protectReferences(connection, 'purchaseOrders', input);
    const orderNo = await numbering.next('purchaseOrder', { connection });
    const ownerId =
      typeof input.ownerId === 'string' ? input.ownerId : context.actorId;
    const now = new Date();
    // Created through the lifecycle, which starts it as a draft and
    // opens its log.
    await lifecycles
      .create(
        PURCHASE_ORDER_LIFECYCLE,
        {
          ...input,
          id,
          orderNo,
          ownerId,
          estimatedTotal: 0,
          currency:
            input.currency ??
            (await settings.get('general', connection)).currency,
          createdById: context.actorId,
          createdAt: now,
          updatedAt: now,
        },
        { actor: { id: context.actorId }, transaction: connection },
      )
      .catch((error: unknown) => {
        throw lifecycleRefusal(error);
      });
    // The event alone: a change-log "create" would repeat it.
    await history.record(
      {
        subjectType: 'purchaseOrders',
        subjectId: id,
        type: 'created',
        summary: 'Created as draft',
        payload: { to: 'draft' },
        ...context,
      },
      connection,
    );
    return id;
  };

  /**
   * Replaces an order's lines in `connection`'s transaction; see
   * `setLines`.
   */
  const setLinesIn = async (
    connection: DatabaseConnection,
    id: string,
    lines: readonly LineInput[],
    context: OperationContext,
    conditions: DatabaseAuthorizationConditions,
    lineConditions?: DatabaseAuthorizationConditions,
  ): Promise<void> => {
    const lineOutput = lineConditions?.fieldAccess?.output ?? '*';
    const readableLineField = (field: string) =>
      lineOutput === '*' || lineOutput.includes(field);
    const order = await load(id, conditions, connection);
    // What was approved is what arrives: once an order has been decided,
    // its lines are fixed. Wrong lines mean cancelling it and asking
    // again, so nobody can read an approval and find it no longer
    // describes the order (decided 2026-09-26).
    if (!UNDECIDED_STATUSES.has(String(order.status)))
      throw new BusinessRuleError(
        'Lines change only before the order is approved',
        'INVALID_STATUS',
      );
    requireOwner(order, context);
    const existing = await connection.query
      .selectFrom('purchaseOrderLines')
      .selectAll()
      .where('purchaseOrderId', '=', id)
      .execute<Row>();
    const byId = new Map(existing.map((row) => [String(row.id), row]));
    const keep = new Set(
      lines
        .map((line) => line.id)
        .filter((value): value is string => Boolean(value)),
    );
    for (const lineId of keep)
      if (!byId.has(lineId))
        throw new RecordNotFoundError('purchaseOrderLines', lineId);
    for (const line of existing) {
      if (!keep.has(String(line.id))) {
        if (Number(line.receivedQuantity) > 0)
          throw new BusinessRuleError(
            'A line with receipts cannot be removed',
            'LINE_RECEIVED',
          );
        await connection.query
          .deleteFrom('purchaseOrderLines')
          .where('id', '=', String(line.id))
          .execute();
      }
    }
    let sort = 0;
    for (const line of lines) {
      if (!Number.isInteger(line.quantity) || line.quantity < 1)
        throw new ValidationError(
          'quantity must be a positive integer',
          'quantity',
        );
      if (
        ['device', 'accessory', 'consumable', 'component'].includes(
          line.itemType,
        ) &&
        !line.modelId
      )
        throw new ValidationError(
          'modelId is required for hardware lines',
          'modelId',
        );
      // A line's type is its model's kind: a dock ordered as a device
      // would be approved and then refused when it arrives.
      if (line.modelId) {
        const model = await connection.query
          .selectFrom('models')
          .innerJoin('categories', 'categories.id', 'models.categoryId')
          .select('categories.appliesTo as appliesTo')
          .where('models.id', '=', line.modelId)
          .executeTakeFirst<{ appliesTo: unknown }>();
        if (!model) throw new ValidationError('Model not found', 'modelId');
        if (model.appliesTo !== line.itemType)
          throw new ValidationError(
            "The line type does not match the model's category",
            'itemType',
          );
      }
      if (
        ['perpetual', 'subscription'].includes(line.itemType) &&
        !line.softwareProductId
      )
        throw new ValidationError(
          'softwareProductId is required for software lines',
          'softwareProductId',
        );
      const stated = {
        itemType: line.itemType,
        modelId: line.modelId ?? null,
        softwareProductId: line.softwareProductId ?? null,
        quantity: line.quantity,
        unitPrice: line.unitPrice ?? null,
      };
      // A field the caller cannot read is not theirs to write: stating a
      // value for it is refused, and the null their client sends in place
      // of the value it never received leaves the stored one alone.
      const hidden = Object.keys(stated).filter(
        (field) => !readableLineField(field),
      );
      const attempted = hidden.filter(
        (field) => stated[field as keyof typeof stated] !== null,
      );
      if (attempted.length > 0) throw new UnauthorizedFieldsError(attempted);
      await protectReferences(connection, 'purchaseOrderLines', line);
      const values = {
        ...Object.fromEntries(
          Object.entries(stated).filter(([field]) => !hidden.includes(field)),
        ),
        sort: sort++,
        updatedAt: new Date(),
      };
      if (line.id) {
        if (Number(byId.get(line.id)?.receivedQuantity) > line.quantity)
          throw new BusinessRuleError(
            'Quantity is below what was received',
            'LINE_RECEIVED',
          );
        const changed = await connection.query
          .updateTable('purchaseOrderLines')
          .set(values)
          .where('id', '=', line.id)
          .where('purchaseOrderId', '=', id)
          .execute();
        if (
          Number(
            (changed as { updatedCount?: unknown } | undefined)?.updatedCount,
          ) !== 1
        )
          throw new RecordNotFoundError('purchaseOrderLines', line.id);
      } else {
        await connection.query
          .insertInto('purchaseOrderLines')
          .values({
            ...values,
            id: crypto.randomUUID(),
            purchaseOrderId: id,
            receivedQuantity: 0,
            createdAt: new Date(),
          })
          .execute();
      }
    }
    await recomputeTotals(connection, id);
    await history.record(
      {
        subjectType: 'purchaseOrders',
        subjectId: id,
        type: 'linesChanged',
        summary: 'Lines changed',
        payload: { count: lines.length },
        ...context,
      },
      connection,
    );
  };

  /**
   * Fires a transition in the operation's transaction (2026-10-19,
   * server/lifecycles/purchase-orders.ts): the runtime checks the state, the
   * guard and the version, and writes the state, the fields the transition
   * accepts and its log entry. The change log keeps its status line, and a
   * move no other event tells (`summary`) writes its timeline line, as
   * before.
   */
  const move = async (
    connection: DatabaseConnection,
    order: Row,
    transition: string,
    context: OperationContext,
    input: JsonObject = {},
    summary: string | null = null,
    payload: Record<string, unknown> = {},
    guardedAs: string = context.actorId,
  ): Promise<PurchaseOrderState> => {
    const id = String(order.id);
    let next: PurchaseOrderState;
    try {
      // On the definition the record is bound to (2026-11-23).
      const bound = await boundLifecycleIn(
        lifecycles,
        connection,
        PURCHASE_ORDER_LIFECYCLE,
        id,
      );
      const result = await lifecycles.fire(bound, id, transition, {
        actor: { id: guardedAs },
        input,
        transaction: connection,
      });
      next = result.record.status as PurchaseOrderState;
    } catch (error) {
      throw lifecycleRefusal(error);
    }
    await history.log(
      {
        subjectType: 'purchaseOrders',
        subjectId: id,
        action: 'statusChange',
        field: 'status',
        oldValue: order.status,
        newValue: next,
        ...context,
      },
      connection,
    );
    if (summary !== null)
      await history.record(
        {
          subjectType: 'purchaseOrders',
          subjectId: id,
          type: 'statusChange',
          summary,
          payload: { from: order.status, to: next, ...payload },
          ...context,
        },
        connection,
      );
    return next;
  };

  const recomputeTotals = async (
    connection: DatabaseConnection,
    id: string,
  ) => {
    const lines = await connection.query
      .selectFrom('purchaseOrderLines')
      .select(['quantity', 'unitPrice', 'receivedQuantity'])
      .where('purchaseOrderId', '=', id)
      .execute<{
        quantity: number;
        unitPrice: unknown;
        receivedQuantity: number;
      }>();
    const estimated = lines.reduce(
      (sum, line) => sum + Number(line.quantity) * Number(line.unitPrice ?? 0),
      0,
    );
    await connection.query
      .updateTable('purchaseOrders')
      .set({
        estimatedTotal: Math.round(estimated * 100) / 100,
        updatedAt: new Date(),
      })
      .where('id', '=', id)
      .execute();
    return lines;
  };

  /**
   * The order belongs to its 负责人, or to whoever wrote it before handing it
   * over. Editing it, asking for approval and taking the request back are
   * all theirs. Holding the grant
   * is not enough — the permission set that grants `update` and `submit`
   * also grants `approve`, so without this an approver could rewrite or
   * file a request instead of deciding it. The page hides these actions
   * from everyone else; this is what makes that true. Receiving, ordering
   * and cancelling stay with the grant: they are the buyer's steps, not the
   * 负责人's.
   */
  const raisedTheOrder = (order: Row, context: OperationContext) =>
    context.actorId === asText(order.ownerId) ||
    context.actorId === asText(order.createdById);

  const requireOwner = (order: Row, context: OperationContext) => {
    if (!raisedTheOrder(order, context))
      throw new BusinessRuleError(
        'Only the owner can edit, submit or withdraw this request',
        'NOT_OWNER',
      );
  };

  const requireStatus = (
    order: Row,
    allowed: readonly string[],
    operation: string,
  ) => {
    if (!allowed.includes(String(order.status))) {
      throw new BusinessRuleError(
        `Operation "${operation}" is not allowed from status "${String(order.status)}"`,
        'INVALID_STATUS',
      );
    }
  };

  const mutate = async (
    id: string,
    conditions: DatabaseAuthorizationConditions,
    fn: (connection: DatabaseConnection, order: Row) => Promise<void>,
  ): Promise<Row> => {
    await database.transaction(async (connection) => {
      const order = await load(id, conditions, connection);
      await fn(connection, order);
    });
    return shape((await findRaw(id)) ?? {}, conditions);
  };

  /** An operation the approval makes: `write` runs once it has taken it. */
  const through = async (
    id: string,
    conditions: DatabaseAuthorizationConditions,
    asked: Pick<ApprovalMove, 'action' | 'request' | 'comment'>,
    context: OperationContext,
    write: (connection: DatabaseConnection, order: Row) => Promise<void>,
  ): Promise<Row> => {
    // Out of the caller's reach is not found before the approval hears of it.
    const initial = await load(id, conditions);
    requireReason(asked);
    await engine.run({
      ...asked,
      actorId: context.actorId,
      past: context.sourceType === 'demo',
      subjectType: 'purchaseOrder',
      subjectId: id,
      apply: async (connection) => {
        const order = await load(id, conditions, connection);
        // Cancellation enters through() only after seeing a pending order.
        // Leave requests already invalid at entry to the lifecycle.
        if (
          asked.action !== 'submit' &&
          (asked.action === 'cancelled' ||
            initial.status === 'pendingApproval') &&
          order.status !== 'pendingApproval'
        )
          throw new BusinessRuleError('No pending approval', 'NOT_PENDING');
        await write(connection, order);
      },
    });
    return shape((await findRaw(id)) ?? {}, conditions);
  };

  /**
   * Receives one line inside the caller's transaction: the devices, stock or
   * seats it brings, its receipts, its count and its timeline line. The
   * order's status is settled once afterwards (`settleWithin`), so a batch
   * of several lines moves it once.
   */
  const receiveWithin = async (
    connection: DatabaseConnection,
    id: string,
    order: Row,
    input: ReceiveInput,
    context: OperationContext,
    document?: { readonly runId: string; readonly name: string },
  ): Promise<void> => {
    const line = await connection.query
      .selectFrom('purchaseOrderLines')
      .selectAll()
      .where('id', '=', input.lineId)
      .where('purchaseOrderId', '=', id)
      .executeTakeFirst<Row>();
    if (!line)
      throw new RecordNotFoundError('purchaseOrderLines', input.lineId);
    if (!Number.isInteger(input.quantity) || input.quantity < 1)
      throw new ValidationError(
        'quantity must be a positive integer',
        'quantity',
      );
    const remaining = Number(line.quantity) - Number(line.receivedQuantity);
    if (input.quantity > remaining)
      throw new BusinessRuleError(
        `Only ${remaining} left to receive on this line`,
        'OVER_RECEIPT',
      );
    const source: OperationContext = {
      ...context,
      sourceType: 'purchaseOrder',
      sourceId: id,
    };
    const generated: { type: string; id: string }[] = [];
    const itemType = String(line.itemType) as LineItemType;
    // `extra` answers the receipt dialog's own questions and nothing
    // else: it is spread over what the order settled, so a key beyond
    // them would rewrite the status, price, vendor or seat count.
    const allowed = RECEIVE_EXTRA[itemType];
    const stray = Object.keys(input.extra ?? {}).filter(
      (key) => !allowed.includes(key),
    );
    if (stray.length > 0)
      throw new ValidationError(
        `Not a receipt field: ${stray.join(', ')}`,
        'extra',
      );

    if (itemType === 'device') {
      const serials = (input.serialNos ?? []).map((serial) => serial.trim());
      if (!input.locationId)
        throw new ValidationError(
          'locationId is required to receive devices',
          'locationId',
        );
      for (let index = 0; index < input.quantity; index += 1) {
        const device = await devices.createWithin(
          connection,
          {
            modelId: String(line.modelId),
            locationId: input.locationId,
            serialNo: serials[index] ?? null,
            // Receiving is the check: what arrived and was accepted is
            // in stock. There is no second confirmation step (the
            // 待入库 status went with it on 2026-09-26).
            status: 'inStock',
            purchaseOrderId: id,
            vendorId: order.vendorId ?? null,
            purchaseDate: order.orderedAt ?? today(),
            purchasePrice: line.unitPrice ?? null,
            currency: order.currency ?? null,
            // The order says which department asked for it; a line no
            // longer carries a target of its own.
            departmentId: order.departmentId ?? null,
            ...(input.extra ?? {}),
          },
          source,
        );
        generated.push({ type: 'device', id: String(device.id) });
      }
    } else if (
      itemType === 'accessory' ||
      itemType === 'consumable' ||
      itemType === 'component'
    ) {
      let stockItemId = input.stockItemId ?? null;
      if (stockItemId) {
        await stock.stockInWithin(
          connection,
          stockItemId,
          {
            quantity: input.quantity,
            purchaseOrderId: id,
            notes: input.notes,
          },
          source,
        );
      } else {
        if (!input.locationId)
          throw new ValidationError(
            'locationId is required to create a stock item',
            'locationId',
          );
        const model = await connection.query
          .selectFrom('models')
          .selectAll()
          .where('id', '=', String(line.modelId))
          .executeTakeFirst<Row>();
        if (!model) throw new ValidationError('Model not found', 'modelId');
        const item = await stock.createWithin(
          connection,
          {
            kind: itemType,
            name: String(input.extra?.name ?? model.name),
            categoryId: String(input.extra?.categoryId ?? model.categoryId),
            modelId: model.id,
            manufacturerId: model.manufacturerId,
            locationId: input.locationId,
            totalQuantity: input.quantity,
            // What the receiving form states about a new item: its
            // water level, a note, and who answers for it. Each is left
            // to the service's own default when it says nothing.
            ...(input.extra?.minimumQuantity !== undefined
              ? { minimumQuantity: Number(input.extra.minimumQuantity) }
              : {}),
            ...(input.extra?.notes === undefined
              ? {}
              : { notes: str(input.extra.notes) || null }),
            ...(str(input.extra?.ownerId)
              ? { ownerId: str(input.extra?.ownerId) }
              : {}),
          },
          source,
        );
        stockItemId = String(item.id);
      }
      generated.push({ type: 'stockItem', id: stockItemId });
    } else if (
      (itemType === 'perpetual' || itemType === 'subscription') &&
      input.entitlementId
    ) {
      // A further batch of an entitlement already on the books: seats
      // are added (a renewal may also move the expiry) and the receipt
      // is the purchase record.
      const existing = await connection.query
        .selectFrom('entitlements')
        .select(['id', 'kind', 'softwareProductId'])
        .where('id', '=', input.entitlementId)
        .executeTakeFirst<Row>();
      if (!existing)
        throw new ValidationError('Entitlement not found', 'entitlementId');
      if (
        existing.kind !== itemType ||
        existing.softwareProductId !== line.softwareProductId
      )
        throw new ValidationError(
          'The entitlement does not match the line',
          'entitlementId',
        );
      await entitlements.receiveWithin(
        connection,
        String(existing.id),
        {
          quantity: input.quantity,
          expiryDate: str(input.extra?.expiryDate) || null,
          order: { id, orderNo: String(order.orderNo) },
        },
        source,
      );
      generated.push({ type: 'entitlement', id: String(existing.id) });
    } else if (itemType === 'perpetual') {
      const entitlement = await entitlements.createWithin(
        connection,
        {
          kind: 'perpetual',
          softwareProductId: String(line.softwareProductId),
          name: str(input.extra?.name) || 'Entitlement',
          licensingModel: str(input.extra?.licensingModel) || 'perUser',
          seatCount: input.quantity,
          maintenanceExpiryDate: input.extra?.maintenanceExpiryDate ?? null,
          // When it was bought and in what money are the order's to
          // answer, not the receiver's: asking again only invites a
          // different answer.
          startDate: order.orderedAt ?? null,
          currency: order.currency ?? null,
          ...(input.extra ?? {}),
        },
        source,
      );
      generated.push({ type: 'entitlement', id: String(entitlement.id) });
    } else if (itemType === 'subscription') {
      const entitlement = await entitlements.createWithin(
        connection,
        {
          kind: 'subscription',
          softwareProductId: String(line.softwareProductId),
          name: str(input.extra?.name) || 'Subscription',
          licensingModel: str(input.extra?.licensingModel) || 'perUser',
          billingModel: str(input.extra?.billingModel) || 'perSeat',
          seatCount: input.quantity,
          billingCycle: str(input.extra?.billingCycle) || 'year',
          unitPrice: line.unitPrice ?? null,
          currency: order.currency ?? null,
          // The first term starts when it arrives.
          startDate: str(input.extra?.startDate) || today(),
          expiryDate: str(input.extra?.expiryDate) || addMonths(today(), 12),
          ...(input.extra ?? {}),
        },
        source,
      );
      generated.push({ type: 'entitlement', id: String(entitlement.id) });
    }

    for (const record of generated.length > 0
      ? generated
      : [{ type: null, id: null }]) {
      await connection.query
        .insertInto('purchaseReceipts')
        .values({
          id: crypto.randomUUID(),
          purchaseOrderId: id,
          lineId: input.lineId,
          quantity: generated.length > 1 ? 1 : input.quantity,
          generatedType: record.type,
          generatedId: record.id,
          notes: input.notes ?? null,
          actorId: context.actorId,
          createdAt: new Date(),
        })
        .execute();
    }
    await connection.query
      .updateTable('purchaseOrderLines')
      .set({
        receivedQuantity: Number(line.receivedQuantity) + input.quantity,
        updatedAt: new Date(),
      })
      .where('id', '=', input.lineId)
      .execute();
    // What arrived, by the name a reader knows it by: its model or
    // software product.
    const itemName =
      (line.modelId
        ? asText(
            (
              await connection.query
                .selectFrom('models')
                .select('name')
                .where('id', '=', asText(line.modelId) ?? '')
                .executeTakeFirst<{ name: string }>()
            )?.name,
          )
        : line.softwareProductId
          ? asText(
              (
                await connection.query
                  .selectFrom('softwareProducts')
                  .select('name')
                  .where('id', '=', asText(line.softwareProductId) ?? '')
                  .executeTakeFirst<{ name: string }>()
              )?.name,
            )
          : undefined) ||
      // A stock line names the item it went into.
      asText(
        (
          await connection.query
            .selectFrom('stockItems')
            .select('name')
            .where(
              'id',
              '=',
              String(
                generated.find((entry) => entry.type === 'stockItem')?.id ?? '',
              ),
            )
            .executeTakeFirst<{ name: string }>()
        )?.name,
      ) ||
      String(line.itemType);
    await history.record(
      {
        subjectType: 'purchaseOrders',
        subjectId: id,
        type: 'received',
        summary: `Received ${input.quantity} × ${itemName}`,
        payload: {
          lineId: input.lineId,
          quantity: input.quantity,
          targetLabel: itemName,
          generated,
          // A batch prepared from a delivery document names it, so the
          // timeline says where the serials and quantities came from.
          ...(document
            ? { runId: document.runId, document: document.name }
            : {}),
        },
        ...context,
      },
      connection,
    );
  };

  /** Moves the order on by what its lines have now received. */
  const settleWithin = async (
    connection: DatabaseConnection,
    id: string,
    order: Row,
    context: OperationContext,
  ): Promise<void> => {
    const lines = await connection.query
      .selectFrom('purchaseOrderLines')
      .select(['quantity', 'receivedQuantity', 'unitPrice'])
      .where('purchaseOrderId', '=', id)
      .execute<{
        quantity: number;
        receivedQuantity: number;
        unitPrice: unknown;
      }>();
    const complete = lines.every(
      (row) => Number(row.receivedQuantity) >= Number(row.quantity),
    );
    const current = (await findRaw(id, connection)) ?? order;
    // More of an order already partly received changes nothing about where
    // it stands, so nothing is fired for it.
    if (complete)
      await move(
        connection,
        current,
        'complete',
        context,
        { receivedAt: today() },
        'All lines received',
      );
    else if (current.status !== 'partiallyReceived')
      await move(
        connection,
        current,
        'receivePartly',
        context,
        {},
        'Partially received',
      );
  };

  return {
    async list(options, conditions) {
      const { view, ...rest } = options.filter ?? {};
      const filter: Record<string, string | readonly string[] | Date> = {
        ...options.serverFilter,
      };
      if (view === 'pendingApproval') filter.status = 'pendingApproval';
      else if (view === 'awaitingReceipt')
        filter.status = ['ordered', 'partiallyReceived'];
      else if (view === 'overdue') {
        filter.status = ['ordered', 'partiallyReceived'];
        filter['expectedAt:lt'] = today();
      } else if (view === 'approvedThisMonth') {
        filter.status = [
          'approved',
          'ordered',
          'partiallyReceived',
          'completed',
        ];
        filter['updatedAt:gte'] = dbMonthStart();
      } else if (view !== undefined)
        throw new ValidationError(`Unknown view: ${String(view)}`, 'view');
      return listCollection(
        database,
        definition,
        { ...options, filter: rest, serverFilter: filter },
        conditions,
      );
    },

    async get(id, conditions) {
      const row = await database
        .query()
        .selectFrom('purchaseOrders')
        .selectAll()
        .where('id', '=', id)
        .where((eb) => compileAuthzScope(eb, conditions.scope))
        .executeTakeFirst<Row>();
      return row ? shape(decodeRow(row), conditions) : undefined;
    },

    async create(input, context, conditions) {
      assertInputFields(input, conditions.fieldAccess?.input ?? '*');
      if (!(await eligibleOwner(input))) throw invalidOwner();
      const id = await database.transaction((connection) =>
        createIn(connection, input, context),
      );
      return shape((await findRaw(id)) ?? {}, conditions);
    },

    async createDemoDraft(input, actorId) {
      const id = await database.transaction((connection) =>
        createIn(connection, input, { actorId, sourceType: 'demo' }),
      );
      return { id };
    },

    async createWithLines(
      input,
      lines,
      context,
      conditions,
      lineConditions,
      options,
    ) {
      assertInputFields(input, conditions.fieldAccess?.input ?? '*');
      if (!(await eligibleOwner(input))) throw invalidOwner();
      try {
        const id = await database.transaction(async (connection) => {
          const created = await createIn(connection, input, context);
          // The draft this call just created, so the caller's own scope on
          // orders does not stand between them and its lines.
          await setLinesIn(
            connection,
            created,
            lines,
            context,
            unrestricted('purchaseOrders', 'update'),
            lineConditions,
          );
          if (options?.dryRun) throw new DryRun();
          return created;
        });
        return shape((await findRaw(id)) ?? {}, conditions);
      } catch (error) {
        if (error instanceof DryRun) return undefined;
        throw error;
      }
    },

    async recordCompleted(values, actorId, at) {
      const id = str(values.id);
      await database.transaction(async (connection) => {
        await lifecycles
          .create(PURCHASE_ORDER_LIFECYCLE, values as JsonObject, {
            actor: { id: actorId },
            transaction: connection,
          })
          .catch((error: unknown) => {
            throw lifecycleRefusal(error);
          });
        await connection.query
          .updateTable('purchaseOrders')
          .set({ status: 'completed', statusChangedAt: at })
          .where('id', '=', id)
          .execute();
      });
    },

    async update(id, input, context, conditions) {
      const blocked = Object.keys(input).filter((field) =>
        LIFECYCLE_FIELDS.has(field),
      );
      if (blocked.length > 0)
        throw new ValidationError(
          `Fields change only through operations: ${blocked.join(', ')}`,
          blocked[0],
        );
      assertInputFields(input, conditions.fieldAccess?.input ?? '*');
      const eligible = await eligibleOwner(input);
      return mutate(id, conditions, async (connection, order) => {
        if (onlyHandsOver(input)) {
          if (!OPEN_PURCHASE_ORDER_STATUSES.includes(String(order.status)))
            throw new BusinessRuleError(
              'A closed order keeps the owner it had',
              'INVALID_STATUS',
            );
        } else {
          if (!EDITABLE_STATUSES.has(String(order.status)))
            throw new BusinessRuleError(
              'Order cannot be edited in this status',
              'INVALID_STATUS',
            );
          requireOwner(order, context);
        }
        if (!eligible && input.ownerId !== order.ownerId) throw invalidOwner();
        const settled =
          SETTLED_STATUSES.has(String(order.status)) && !onlyHandsOver(input)
            ? Object.keys(input).filter((field) => !SETTLED_EDITABLE.has(field))
            : [];
        if (settled.length > 0)
          throw new ValidationError(
            `An approved order states what it asks for: ${settled.join(', ')}`,
            settled[0],
          );
        await protectReferences(connection, 'purchaseOrders', input);
        await connection.query
          .updateTable('purchaseOrders')
          .set({ ...input, updatedAt: new Date() })
          .where('id', '=', id)
          .execute();
        await history.logChanges(
          { subjectType: 'purchaseOrders', subjectId: id },
          order,
          input,
          context,
          connection,
        );
      });
    },

    async deleteImpact(id, options = {}, connection) {
      const querySource = connection?.query ?? database.query();
      const order = await findRaw(id, connection);
      if (!order) return { level: 'plain', references: [] };
      // Root, whatever the order's state (2026-10-30): only what it brought
      // in that is still on the books stops it; its lines, approvals and
      // receipts go with it.
      if (options.unrestricted) {
        const received = await querySource
          .selectFrom('purchaseReceipts')
          .select(['generatedType', 'generatedId'])
          .where('purchaseOrderId', '=', id)
          .where('generatedId', 'is not', null)
          .execute<{ generatedType: string; generatedId: string }>();
        const idsOf = (type: string) =>
          received
            .filter((row) => row.generatedType === type)
            .map((row) => row.generatedId);
        const devices = await querySource
          .selectFrom('devices')
          .select('id')
          .where((eb) =>
            eb.or([
              eb('purchaseOrderId', '=', id),
              ...(idsOf('device').length
                ? [eb('id', 'in', idsOf('device'))]
                : []),
            ]),
          )
          .execute<{ id: string }>();
        return unrestrictedImpact(
          [
            ...reference('devices', 'purchaseOrderId', devices.length),
            ...reference(
              'stockItems',
              'purchaseOrderId',
              await countRows(querySource, 'stockItems', {
                id: idsOf('stockItem'),
              }),
            ),
            ...reference(
              'entitlements',
              'purchaseOrderId',
              await countRows(querySource, 'entitlements', {
                id: idsOf('entitlement'),
              }),
            ),
          ],
          [
            ...reference(
              'purchaseOrderLines',
              'purchaseOrderId',
              await countRows(querySource, 'purchaseOrderLines', {
                purchaseOrderId: id,
              }),
            ),
            ...reference(
              'purchaseReceipts',
              'purchaseOrderId',
              await countRows(querySource, 'purchaseReceipts', {
                purchaseOrderId: id,
              }),
            ),
            ...reference(
              'approvals',
              'subjectId',
              await countRows(querySource, 'approvals', {
                subjectType: 'purchaseOrder',
                subjectId: id,
              }),
            ),
          ],
        );
      }
      const generated = await this.generated(id, connection);
      if (generated.length > 0) {
        return {
          level: 'blocked',
          references: [
            {
              collection: 'purchaseReceipts',
              field: 'purchaseOrderId',
              count: generated.length,
            },
          ],
        };
      }
      if (order.status !== 'draft' && order.status !== 'cancelled') {
        return {
          level: 'blocked',
          references: [
            { collection: 'approvals', field: 'subjectId', count: 1 },
          ],
        };
      }
      return { level: 'plain', references: [] };
    },

    async delete(id, context, conditions, options = {}) {
      await database.transaction(async (connection) => {
        await engine.loadForDelete(connection, 'purchaseOrder', id, () =>
          load(id, conditions, connection),
        );
        const impact = await this.deleteImpact(id, options, connection);
        if (impact.level === 'blocked') throw new DeleteBlockedError(impact);
        await connection.query
          .deleteFrom('purchaseOrderLines')
          .where('purchaseOrderId', '=', id)
          .execute();
        // What only a received order has, gone with it when root deletes
        // one (2026-10-30): the receipts, whose records are gone already,
        // and the assistant's receiving runs. Its attachments' links too.
        for (const table of ['purchaseReceipts', 'receiptRuns'])
          await connection.query
            .deleteFrom(table)
            .where('purchaseOrderId', '=', id)
            .execute();
        await connection.query
          .deleteFrom('attachmentLinks')
          .where('ownerType', '=', 'purchaseOrders')
          .where('ownerId', '=', id)
          .execute();
        // Its AI reviews in 收件箱 (2026-10-30): nothing is left to decide.
        await connection.query
          .deleteFrom('itamAgentRuns')
          .where('subjectType', '=', 'purchaseOrders')
          .where('subjectId', '=', id)
          .execute();
        await engine.forget(connection, [id]);
        await connection.query
          .deleteFrom('approvals')
          .where('subjectType', '=', 'purchaseOrder')
          .where('subjectId', '=', id)
          .execute();
        await connection.query
          .deleteFrom('purchaseOrders')
          .where('id', '=', id)
          .where((eb) => compileAuthzScope(eb, conditions.scope))
          .execute();
        // Its lifecycle log goes with it: the tables name records by id and
        // hold no key to remove them by.
        for (const table of ['lifecycleEffectRuns', 'lifecycleTransitions'])
          await connection.query
            .deleteFrom(table)
            .where('lifecycle', '=', PURCHASE_ORDER_LIFECYCLE)
            .where('recordId', '=', id)
            .execute();
        await history.log(
          {
            subjectType: 'purchaseOrders',
            subjectId: id,
            action: 'delete',
            ...context,
          },
          connection,
        );
      });
    },

    async lines(id) {
      return (
        await database
          .query()
          .selectFrom('purchaseOrderLines')
          .selectAll()
          .where('purchaseOrderId', '=', id)
          .orderBy('sort', 'asc')
          .execute<Row>()
      ).map((row) => decodeRow(row));
    },

    async setLines(id, lines, context, conditions, lineConditions) {
      await database.transaction((connection) =>
        setLinesIn(connection, id, lines, context, conditions, lineConditions),
      );
      return this.lines(id);
    },

    // The approver hears of it, and the owner of the decision, through the
    // lifecycle's effects once the transaction commits.
    async submit(id, approverId, context, conditions) {
      // Asked before the transaction opens: who holds which permission set
      // is read outside SQLite's one connection (设置 → 基本设置,
      // 2026-10-19).
      if (
        approverId &&
        // Against the range the order was created under (2026-11-23).
        !(await approvers.mayApprove('purchaseOrder', approverId, id))
      )
        throw new BusinessRuleError(
          'Choose an approver from the range set for purchase orders',
          'APPROVER_NOT_IN_RANGE',
        );
      if (
        approverId === context.actorId &&
        (await approvers.othersMayApprove('purchaseOrder', approverId, id))
      )
        throw new BusinessRuleError(
          'Ask someone else to approve your own request',
          'SELF_APPROVAL',
        );
      const asked = await load(id, conditions);
      const title = requestTitle(asked.orderNo, asked.description);
      const approvalId = crypto.randomUUID();
      return through(
        id,
        conditions,
        {
          action: 'submit',
          request: {
            approvalId,
            title,
            amount: Number(asked.estimatedTotal ?? 0),
            approverId: approverId ?? '',
          },
        },
        context,
        async (connection, order) => {
          // The approval asks for the amount the lines make now.
          await recomputeTotals(connection, id);
          // Who it asks, and who asks: what the approver is told. The guard
          // checks the owner and that there are lines.
          await move(connection, order, 'submit', context, {
            approverIds: approverId ? [approverId] : [],
            requestedById: context.actorId,
          });
          const refreshed = (await findRaw(id, connection)) ?? order;
          // Every purchase order is approved by the person its submitter
          // names; there is no switch to skip it (removed 2026-09-27). It
          // writes the event for this act.
          await approvals.request(
            {
              id: approvalId,
              subjectType: 'purchaseOrder',
              subjectId: id,
              title,
              amount: Number(refreshed.estimatedTotal ?? 0),
              approverId,
            },
            context,
            connection,
          );
        },
      );
    },

    withdraw: (id, context, conditions) =>
      through(
        id,
        conditions,
        { action: 'withdrawn' },
        context,
        async (connection, order) => {
          await move(connection, order, 'withdraw', context);
          await approvals.withdraw('purchaseOrder', id, context, connection);
        },
      ),

    async terminateApproval(connection, id, context) {
      await lockRows(connection, 'purchaseOrders', [id]);
      const order = await findRaw(id, connection);
      if (!order) throw new RecordNotFoundError('purchaseOrders', id);
      // The transition is its owner's; the log says who ended the approval.
      await move(
        connection,
        order,
        'withdraw',
        context,
        {},
        null,
        {},
        asText(order.ownerId) ?? asText(order.createdById),
      );
      await approvals.terminate('purchaseOrder', id, context, connection);
    },

    decide: (id, decision, comment, context, conditions) =>
      through(
        id,
        conditions,
        {
          action: decision,
          ...(comment ? { comment } : {}),
        },
        context,
        async (connection, order) => {
          const pending = (
            await approvals.forSubject('purchaseOrder', id, connection)
          ).find((approval) => approval.status === 'pending');
          await move(
            connection,
            order,
            decision === 'approved' ? 'approve' : 'reject',
            context,
            // The owner hears the decision, in the approver's own words.
            {
              comment: comment ?? '',
              ownerId: asText(order.ownerId) ?? null,
              decidedById: context.actorId,
            },
          );
          // The guard refuses an order with no request open.
          if (!pending)
            throw new BusinessRuleError('No pending approval', 'NOT_PENDING');
          await approvals.decide(
            String(pending.id),
            decision,
            comment,
            context,
            connection,
          );
        },
      ),

    markOrdered: (id, input, context, conditions) =>
      mutate(id, conditions, async (connection, order) => {
        await move(
          connection,
          order,
          'order',
          context,
          {
            orderedAt: input.orderedAt ?? today(),
            expectedAt: input.expectedAt ?? null,
          },
          'Order placed',
        );
      }),

    receive: (id, input, context, conditions) =>
      mutate(id, conditions, async (connection, order) => {
        requireStatus(order, ['ordered', 'partiallyReceived'], 'receive');
        await receiveWithin(connection, id, order, input, context);
        await settleWithin(connection, id, order, context);
      }),

    receiveBatch: (id, input, context, conditions) =>
      mutate(id, conditions, async (connection, order) => {
        requireStatus(order, ['ordered', 'partiallyReceived'], 'receive');
        if (input.receipts.length === 0)
          throw new ValidationError('Nothing to receive', 'receipts');
        // Match disposal's order across assets, independent of document order.
        await lockRows(
          connection,
          'entitlements',
          input.receipts.flatMap((r) =>
            r.entitlementId ? [r.entitlementId] : [],
          ),
        );
        await lockRows(
          connection,
          'stockItems',
          input.receipts.flatMap((r) => (r.stockItemId ? [r.stockItemId] : [])),
        );
        const batch = input.receipts.map((receipt) => ({
          lineId: receipt.lineId,
          quantity: receipt.quantity,
          serialNos: receipt.serialNos,
        }));
        // The rules decide before anything is written: a batch that would
        // receive more than is left, or a serial twice, is refused whole —
        // half a delivery on the books is wrong in a way nobody sees.
        const blocking = (
          await receiptRuns.check(id, batch, connection)
        ).filter((entry) => entry.blocking);
        if (blocking.length > 0)
          throw new BusinessRuleError(
            'Some lines of this batch cannot be received',
            'RECEIPT_ISSUES',
          );
        // A batch the assistant prepared closes its run in the same
        // transaction, so the run says saved exactly when the goods are in.
        const plan = input.runId
          ? await receiptRuns.finishWithin(
              connection,
              id,
              input.runId,
              batch,
              context,
            )
          : undefined;
        const run = input.runId
          ? await connection.query
              .selectFrom('receiptRuns')
              .select(['id', 'documentName'])
              .where('id', '=', input.runId)
              .executeTakeFirst<{ id: string; documentName: string }>()
          : undefined;
        const planned = new Set(plan?.lines.map((line) => line.lineId));
        for (const receipt of input.receipts)
          await receiveWithin(
            connection,
            id,
            order,
            receipt,
            // What the assistant proposed and a person confirmed reads as
            // the assistant's, under that person's name; a line the
            // receiver added by hand is theirs.
            planned.has(receipt.lineId)
              ? { ...context, origin: 'agent' }
              : context,
            run ? { runId: run.id, name: run.documentName } : undefined,
          );
        await settleWithin(connection, id, order, context);
      }),

    async cancel(id, reason, context, conditions) {
      if (!reason.trim())
        throw new ValidationError('A reason is required', 'reason');
      // From which steps, and who — the people the order went through —
      // is the transition's (server/lifecycles/purchase-orders.ts).
      const cancelIn = (connection: DatabaseConnection, order: Row) =>
        move(
          connection,
          order,
          'cancel',
          context,
          { cancelReason: reason },
          `Cancelled: ${reason}`,
          { reason },
        );
      // Waiting for a decision, the approval ends with the order.
      if ((await load(id, conditions)).status === 'pendingApproval')
        return through(
          id,
          conditions,
          { action: 'cancelled', comment: reason },
          context,
          async (connection, order) => {
            if (!raisedTheOrder(order, context)) {
              const pending = (
                await approvals.forSubject('purchaseOrder', id, connection)
              ).find((entry) => entry.status === 'pending');
              if (
                !Array.isArray(pending?.approverIds) ||
                !pending.approverIds.includes(context.actorId)
              )
                throw new BusinessRuleError(
                  'Only the owner or the approver can cancel this order',
                  'NOT_INVOLVED',
                );
            }
            await cancelIn(connection, order);
            await approvals.cancelForPurchaseOrder(id, context, connection);
          },
        );
      return mutate(id, conditions, async (connection, order) => {
        // Submitted since it was read: that approval would be left open.
        if (order.status === 'pendingApproval')
          throw new BusinessRuleError(
            'The order was submitted meanwhile; reload it and try again',
            'CONFLICT',
          );
        await cancelIn(connection, order);
      });
    },

    async receipts(id) {
      return (
        await database
          .query()
          .selectFrom('purchaseReceipts')
          .selectAll()
          .where('purchaseOrderId', '=', id)
          .orderBy('createdAt', 'desc')
          .execute<Row>()
      ).map((row) => decodeRow(row));
    },

    async generated(id, connection) {
      const query = connection?.query ?? database.query();
      const receipts = await query
        .selectFrom('purchaseReceipts')
        .select(['generatedType', 'generatedId'])
        .where('purchaseOrderId', '=', id)
        .where('generatedId', 'is not', null)
        .execute<{ generatedType: string; generatedId: string }>();
      const unique = new Map(
        receipts.map((row) => [`${row.generatedType}:${row.generatedId}`, row]),
      );
      const rows = [...unique.values()];
      // What each record is, beyond its id: stock is three kinds with three
      // pages of their own (a reader sent to the accessory page for a
      // consumable is told the wrong thing), and every record names the
      // model or software product it is of.
      const idsOf = (type: string) =>
        rows
          .filter((row) => row.generatedType === type)
          .map((row) => row.generatedId);
      const kinds = new Map<string, string>();
      const models = new Map<string, string>();
      const products = new Map<string, string>();
      const stockIds = idsOf('stockItem');
      if (stockIds.length > 0)
        for (const item of await query
          .selectFrom('stockItems')
          .select(['id', 'kind', 'modelId'])
          .where('id', 'in', stockIds)
          .execute<{ id: string; kind: string; modelId: string | null }>()) {
          kinds.set(item.id, item.kind);
          if (item.modelId) models.set(item.id, item.modelId);
        }
      const deviceIds = idsOf('device');
      if (deviceIds.length > 0)
        for (const device of await query
          .selectFrom('devices')
          .select(['id', 'modelId'])
          .where('id', 'in', deviceIds)
          .execute<{ id: string; modelId: string | null }>())
          if (device.modelId) models.set(device.id, device.modelId);
      const entitlementIds = idsOf('entitlement');
      if (entitlementIds.length > 0)
        for (const entitlement of await query
          .selectFrom('entitlements')
          .select(['id', 'kind', 'softwareProductId'])
          .where('id', 'in', entitlementIds)
          .execute<{
            id: string;
            kind: string;
            softwareProductId: string | null;
          }>()) {
          // Its kind too (2026-10-30), for the 订阅 / 永久 tag beside 授权.
          kinds.set(entitlement.id, entitlement.kind);
          if (entitlement.softwareProductId)
            products.set(entitlement.id, entitlement.softwareProductId);
        }
      return rows.map((row) => ({
        type: row.generatedType,
        id: row.generatedId,
        ...(kinds.has(row.generatedId)
          ? { kind: kinds.get(row.generatedId) }
          : {}),
        ...(models.has(row.generatedId)
          ? { modelId: models.get(row.generatedId) }
          : {}),
        ...(products.has(row.generatedId)
          ? { softwareProductId: products.get(row.generatedId) }
          : {}),
      }));
    },
  };
}
