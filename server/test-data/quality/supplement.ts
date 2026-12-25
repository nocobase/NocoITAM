import type { Application } from '@nocobase/app-server/application';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import type {
  NotificationDeliveryStatus,
  NotificationErrorRecord,
} from '@nocobase/app-plugin-notification/server';
import { databaseManagerToken } from '@nocobase/db';

import { unrestricted } from '../../providers/itam/authz-filter.js';
import { addDays, today } from '../../providers/itam/dates.js';
import {
  deviceServiceToken,
  entitlementServiceToken,
  masterDataServiceToken,
  procurementServiceToken,
  stockServiceToken,
} from '../../providers/itam/index.js';
import {
  BASIC_READER_ROLE,
  QUALITY_SEED,
  qualityMarker,
  type QualityEntity,
} from './identities.js';

export const PRODUCT = 'dept-product';
export const KIT = 'kit-product-designer';
export const AIR = 'model-macbook-air-13-m3';
export const KEYBOARD = 'model-mx-keys';
export const MEMORY = 'model-ddr5-32gb-sodimm';

export async function createReaderRole(app: Application) {
  const fields = {
    devices: [
      'id',
      'name',
      'deviceNo',
      'modelId',
      'categoryId',
      'status',
      'locationId',
    ],
    entitlements: [
      'id',
      'name',
      'kind',
      'softwareProductId',
      'licensingModel',
      'startDate',
      'expiryDate',
      'seatCount',
      'assignedCount',
    ],
  };
  await app.container.resolve(authorizationToken).permissionSets.create({
    key: BASIC_READER_ROLE,
    title: 'Quality basic reader',
    grants: Object.entries(fields).flatMap(([collection, readable]) => [
      {
        resource: { type: 'page', id: collection },
        actions: [{ action: 'access' }],
      },
      {
        resource: { type: 'database.collection', id: 'main.' + collection },
        actions: [
          {
            action: 'read',
            policy: {
              type: 'database',
              fields: readable,
              recordAccess: ['allRecords'],
            },
          },
        ],
      },
      {
        resource: { type: 'resource', id: 'itam.' + collection },
        actions: [
          {
            action: 'export',
            policy: {
              type: 'composite',
              scopes: { [collection]: 'allRecords' },
            },
          },
        ],
      },
    ]),
  });
}

export async function createSubscription(app: Application, ownerId: string) {
  const subscription = await app.container
    .resolve(entitlementServiceToken)
    .create(
      {
        name: qualityMarker('subscription', 'support'),
        softwareProductId: 'sp-figma',
        kind: 'subscription',
        licensingModel: 'perUser',
        billingModel: 'perSeat',
        billingCycle: 'year',
        unitPrice: 120,
        seatCount: 2,
        startDate: addDays(today(), -335),
        expiryDate: addDays(today(), 30),
        autoRenew: false,
        productKey: qualityMarker('test-only', 'subscription'),
      },
      { actorId: ownerId, sourceType: 'qualitySeed' },
      unrestricted('entitlements', 'create'),
    );
  return String(subscription.id);
}

export async function createComponent(app: Application, ownerId: string) {
  const component = await app.container.resolve(stockServiceToken).create(
    {
      name: qualityMarker('component', 'support'),
      kind: 'component',
      modelId: MEMORY,
      locationId: 'loc-hq',
      totalQuantity: 4,
    },
    { actorId: ownerId, sourceType: 'qualitySeed' },
    unrestricted('stockItems', 'create'),
  );
  return String(component.id);
}

export interface Delivery {
  id: string;
  notificationId: string;
  messageId: string;
  purchaseOrderId: string;
  recipientId: string;
  status: string;
}

export async function createSupplement(
  app: Application,
  identities: Record<string, string>,
  vendorId: string,
  records: Record<string, Partial<Record<QualityEntity, string>>>,
  position: string,
) {
  const { container } = app;
  const { support, manager, leaver } = identities;
  const context = { actorId: support, sourceType: 'qualitySeed' };
  const marker = (kind: QualityEntity) => qualityMarker(kind, 'support');
  const extra = records.support;
  const locationId = 'loc-hq';
  const device = await container.resolve(deviceServiceToken).create(
    {
      name: marker('availableDevice'),
      serialNo: `Q${QUALITY_SEED}AIR`,
      modelId: AIR,
      locationId,
      purchasePrice: 1800,
      purchaseDate: addDays(today(), -180),
      depreciationMethod: 'straightLine',
      usefulLifeMonths: 36,
      residualRate: 0,
    },
    context,
    unrestricted('devices', 'create'),
  );
  extra.availableDevice = String(device.id);
  extra.subscription = await createSubscription(app, support);
  extra.accessory = String(
    (
      await container.resolve(stockServiceToken).create(
        {
          name: marker('accessory'),
          kind: 'accessory',
          modelId: KEYBOARD,
          locationId,
          totalQuantity: 7,
        },
        context,
        unrestricted('stockItems', 'create'),
      )
    ).id,
  );

  const procurement = container.resolve(procurementServiceToken);
  const orderNumbers: Record<string, string> = {};
  const draft = async (
    description: string,
    actorId: string,
    ownerId: string,
    quantity: number,
  ) => {
    const row = await procurement.createWithLines(
      {
        reason: 'stockReplenishment',
        description,
        ownerId,
        departmentId: PRODUCT,
        vendorId,
        neededBy: addDays(today(), 14),
      },
      [{ itemType: 'accessory', modelId: KEYBOARD, quantity, unitPrice: 90 }],
      { ...context, actorId },
      unrestricted('purchaseOrders', 'create'),
      unrestricted('purchaseOrderLines', 'read'),
    );
    if (!row) throw new Error('Quality purchase order was not created.');
    orderNumbers[String(row.id)] = String(row.orderNo);
    return String(row.id);
  };
  const id = await draft(marker('completedOrder'), support, support, 3);
  extra.completedOrder = id;
  // Use the fixture submission path that skips model-driven approval reviews.
  await procurement.submit(
    id,
    manager,
    { ...context, sourceType: 'demo' },
    unrestricted('purchaseOrders', 'submit'),
  );
  await approvalDeliveries(app, [id], 1);
  await procurement.decide(
    id,
    'approved',
    marker('completedOrder'),
    { ...context, actorId: manager },
    unrestricted('purchaseOrders', 'approve'),
  );
  await approvalDeliveries(app, [id], 2);
  await procurement.markOrdered(
    id,
    {},
    context,
    unrestricted('purchaseOrders', 'order'),
  );
  const [line] = await procurement.lines(id);
  await procurement.receive(
    id,
    {
      lineId: String(line.id),
      quantity: 3,
      locationId,
      extra: { name: marker('receivedAccessory') },
    },
    context,
    unrestricted('purchaseOrders', 'receive'),
  );
  const [receipt] = await procurement.receipts(id);
  extra.receivedAccessory = String(receipt.generatedId);

  const master = container.resolve(masterDataServiceToken);
  extra.joiner = String(
    (
      await master.create(
        'people',
        {
          name: marker('joiner'),
          departmentId: PRODUCT,
          position,
          locationId,
          hireDate: addDays(today(), 7),
        },
        support,
        unrestricted('people', 'create'),
      )
    ).id,
  );
  // Start before departure so the operator can sign in and the test can
  // observe revocation and compare an open assignment with a transferred one.
  records.leaver = {
    leaver: String(
      (
        await master.create(
          'people',
          {
            name: qualityMarker('leaver', 'leaver'),
            departmentId: PRODUCT,
            userId: leaver,
            leaveDate: addDays(today(), 5),
          },
          leaver,
          unrestricted('people', 'create'),
        )
      ).id,
    ),
    purchaseOrders: await draft(
      qualityMarker('purchaseOrders', 'leaver'),
      leaver,
      leaver,
      1,
    ),
  };
  extra.handedOverOrder = await draft(
    marker('handedOverOrder'),
    leaver,
    support,
    1,
  );
  return {
    deviceNo: String(device.deviceNo),
    categoryId: String(device.categoryId),
    orderNumbers,
    receiptId: String(receipt.id),
    lineId: String(line.id),
  };
}

type DeliveryRow = Omit<Delivery, 'messageId' | 'recipientId' | 'status'> & {
  messageId: string | null;
  recipientId: string | null;
  status: NotificationDeliveryStatus;
  lastError: NotificationErrorRecord | string | null;
};

export async function approvalDeliveries(
  app: Application,
  orders: string[],
  expected: number,
) {
  const database = app.container.resolve(databaseManagerToken);
  // A failed delivery has no inbox item. Keep it visible to the waiter.
  return waitForApprovalDeliveries(
    () =>
      database
        .query()
        .selectFrom('notificationDeliveries as d')
        .innerJoin('notificationDispatches as n', 'n.id', 'd.notificationId')
        .leftJoin('notificationInAppItems as i', 'i.deliveryId', 'd.id')
        .select([
          'd.id as id',
          'd.notificationId as notificationId',
          'i.id as messageId',
          'i.userId as recipientId',
          'n.sourceReferenceId as purchaseOrderId',
          'd.status as status',
          'd.lastError as lastError',
        ])
        .where('n.sourceType', '=', 'purchaseOrder')
        .where('n.sourceReferenceId', 'in', orders)
        .where('d.channelName', '=', 'in-app')
        .orderBy('d.id', 'asc')
        .execute<DeliveryRow>(),
    expected,
  );
}

// Lifecycle effects and in-app delivery share the local job queue. Back off
// while jobs are pending or retrying, without imposing a deadline on startup.
export async function waitForApprovalDeliveries(
  read: () => Promise<DeliveryRow[]>,
  expected: number,
): Promise<Delivery[]> {
  let interval = 50;
  for (;;) {
    const accepted: Delivery[] = [];
    for (const { messageId, recipientId, lastError, ...row } of await read()) {
      // A zero-count read only discovers existing inbox items for isolation.
      if (
        expected > 0 &&
        (row.status === 'failed' || row.status === 'unknown')
      ) {
        const error =
          typeof lastError === 'string'
            ? (JSON.parse(lastError) as NotificationErrorRecord | null)
            : lastError;
        // Provider messages may contain SQL or message content. Report the
        // diagnostic code and category without logging the raw payload.
        const reason = [error?.category, error?.code]
          .filter(Boolean)
          .join(' / ');
        throw new Error(
          `In-app approval delivery ${row.id} for purchase order ${row.purchaseOrderId} is ${row.status}: ${reason || `see notification log ${row.notificationId} for details`}.`,
        );
      }
      if (row.status === 'accepted' && messageId && recipientId)
        accepted.push({ ...row, messageId, recipientId });
    }
    if (accepted.length >= expected) return accepted;
    await new Promise((resolve) => setTimeout(resolve, interval));
    interval = Math.min(interval * 2, 1000);
  }
}
