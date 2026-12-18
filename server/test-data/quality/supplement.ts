import type { Application } from '@nocobase/app-server/application';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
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
        resource: { type: 'composite', id: 'itam.' + collection },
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

// Both lifecycle effects and in-app delivery run on the local job queue.
// Only record a delivery after the inbox item and its accepted status agree.
export async function approvalDeliveries(
  app: Application,
  orders: string[],
  expected: number,
) {
  const database = app.container.resolve(databaseManagerToken);
  const started = performance.now();
  for (;;) {
    const rows = await database
      .query()
      .selectFrom('notificationInAppItems as i')
      .innerJoin('notificationDeliveries as d', 'd.id', 'i.deliveryId')
      .innerJoin('notificationDispatches as n', 'n.id', 'd.notificationId')
      .select([
        'd.id as id',
        'd.notificationId as notificationId',
        'i.id as messageId',
        'i.userId as recipientId',
        'n.sourceReferenceId as purchaseOrderId',
        'd.status as status',
      ])
      .where('n.sourceType', '=', 'purchaseOrder')
      .where('n.sourceReferenceId', 'in', orders)
      .where('d.channelName', '=', 'in-app')
      .where('d.status', '=', 'accepted')
      .orderBy('d.id', 'asc')
      .execute<Delivery>();
    if (rows.length >= expected) return rows;
    if (performance.now() - started > 10000)
      throw new Error(
        `Expected ${expected} accepted in-app approval deliveries, found ${rows.length}.`,
      );
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
