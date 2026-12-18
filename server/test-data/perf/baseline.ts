// Keep the volumes and ID ranges stable across runs. Only the native
// administrator and installed skills get their IDs from the installation.
export const SEED = 8301;
export const OPERATOR = 'perf-operator';
export const SERVICE = 'perf-service';
export const RULE = 'itam-asset-manager';
export const stamp = new Date('2026-12-01T12:00:00Z');
export const timestamps = { createdAt: stamp, updatedAt: stamp };

const id = (kind: string, index: number) =>
  'perf-' + kind + '-' + String(index + 1).padStart(6, '0');
const rows = <T>(count: number, make: (i: number) => T) =>
  Array.from({ length: count }, (_, i) => make(i));
const person = (i: number) => id('person', i % 4999);
const device = (i: number) => id('device', i);
const vendor = (i: number) => id('vendor', i % 50);
const departments = ['dept-rd', 'dept-product', 'dept-it', 'dept-sales'];
const locationId = 'loc-hq-floor-3';
const common = { ...timestamps, createdById: OPERATOR };
const owned = { ...common, ownerId: OPERATOR };
const lifeFields = { ...owned, statusChangedAt: stamp, lifecycleVersion: 1 };

const stockModels = [
  ['accessory', 'model-mx-master-3s', 'cat-mouse', 'mfr-logitech', 'issue'],
  ['consumable', 'model-usb-c-cable-1m', 'cat-cable', 'mfr-dell', 'consume'],
  [
    'component',
    'model-ddr5-32gb-sodimm',
    'cat-memory',
    'mfr-crucial',
    'install',
  ],
] as const;

export function baseline(admin: string) {
  let state = SEED;
  const random = (n: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * n);
  };
  const people = rows(4999, (i) => ({
    ...common,
    id: person(i),
    name: 'Employee ' + (i + 1),
    employeeNo: 'PERF-' + (i + 1),
    employmentStatus: 'active',
    departmentId: departments[random(departments.length)],
    locationId,
  }));
  const vendors = rows(50, (i) => ({
    ...common,
    id: vendor(i),
    name: 'Vendor ' + (i + 1),
    types: ['equipment'],
  }));
  // Separate the active assignments, repairs and disposal candidates.
  const devices = rows(20000, (i) => {
    const holder = i < 14000 ? people[i % people.length] : undefined;
    return {
      ...lifeFields,
      lifecycleDefinition: 'devices',
      id: device(i),
      deviceNo: 'PERF-DE-' + (i + 1),
      serialNo: 'PERF-SN-' + (i + 1),
      name: 'Laptop ' + (i + 1),
      modelId: i % 2 ? 'model-macbook-air-13-m3' : 'model-macbook-pro-14-m3',
      categoryId: 'cat-laptop',
      manufacturerId: 'mfr-apple',
      ownership: 'owned',
      vendorId: vendor(i),
      purchasePrice: 900 + random(1200),
      currency: 'USD',
      purchaseDate: '2025-01-01',
      depreciationMethod: 'straightLine',
      usefulLifeMonths: 36,
      residualRate: 0.05,
      status: holder ? 'inUse' : i < 14500 ? 'inRepair' : 'inStock',
      assigneeType: holder ? 'person' : null,
      assigneeId: holder?.id ?? null,
      assignedAt: holder ? stamp : null,
      departmentId: holder?.departmentId ?? null,
      locationId: holder ? locationId : 'loc-hq-warehouse',
    };
  });
  const allocations = rows(14000, (i) => ({
    id: id('allocation', i),
    subjectType: 'device',
    subjectId: device(i),
    action: 'assign',
    targetType: 'person',
    targetId: person(i),
    quantity: 1,
    actorId: OPERATOR,
    createdAt: stamp,
  }));
  const stockItems = rows(3000, (i) => {
    const [kind, modelId, categoryId, manufacturerId] = stockModels[i % 3];
    return {
      ...owned,
      id: id('stock', i),
      kind,
      name: kind + ' ' + (i + 1),
      categoryId,
      modelId,
      manufacturerId,
      locationId,
      totalQuantity: 2 + random(48),
      usedQuantity: 1,
      minimumQuantity: 5,
    };
  });
  const stockHoldings = stockItems.flatMap((item, i) =>
    item.kind === 'consumable'
      ? []
      : [
          {
            ...timestamps,
            id: id('holding', i),
            stockItemId: item.id,
            quantity: 1,
            holderType: item.kind === 'component' ? 'device' : 'person',
            holderId: item.kind === 'component' ? device(i) : person(i),
          },
        ],
  );
  const stockMovements = stockItems.flatMap((item, i) => {
    const movement = { stockItemId: item.id, actorId: OPERATOR };
    return [
      {
        ...movement,
        id: id('in', i),
        type: 'in',
        quantity: item.totalQuantity,
        sourceType: 'created',
        holderType: null,
        holderId: null,
        createdAt: new Date('2026-11-01T00:00:00Z'),
      },
      {
        ...movement,
        id: id('out', i),
        type: stockModels[i % 3][4],
        quantity: 1,
        sourceType: null,
        holderType: item.kind === 'component' ? 'device' : 'person',
        holderId: item.kind === 'component' ? device(i) : person(i),
        createdAt: stamp,
      },
    ];
  });
  const entitlements = rows(2000, (i) => ({
    ...owned,
    id: id('entitlement', i),
    name: 'Figma ' + (i + 1),
    kind: i % 2 ? 'subscription' : 'perpetual',
    billingModel: i % 2 ? 'perSeat' : null,
    billingCycle: i % 2 ? 'year' : null,
    unitPrice: i % 2 ? 120 : null,
    annualCost: i % 2 ? 480 : null,
    currency: 'USD',
    softwareProductId: 'sp-figma',
    categoryId: 'cat-sw-design',
    manufacturerId: 'mfr-figma',
    licensingModel: 'perUser',
    seatCount: 4,
    assignedCount: 4,
    complianceStatus: 'compliant',
    startDate: '2026-01-01',
    expiryDate: i % 2 ? '2027-01-01' : null,
  }));
  const entitlementSeats = rows(8000, (i) => ({
    id: id('seat', i),
    entitlementId: id('entitlement', Math.floor(i / 4)),
    holderType: 'person',
    holderId: person(i),
    assignedAt: stamp,
    actorId: OPERATOR,
  }));
  const purchaseOrders = rows(2000, (i) => ({
    ...lifeFields,
    lifecycleDefinition: 'purchaseOrders',
    id: id('order', i),
    orderNo: 'PERF-PO-' + (i + 1),
    reason: 'stockReplenishment',
    description: 'Restock ' + (i + 1),
    vendorId: vendor(i),
    departmentId: departments[i % 4],
    estimatedTotal: 200,
    currency: 'USD',
    status: ['pendingApproval', 'draft', 'approved', 'ordered'][i % 4],
    orderedAt: i % 4 === 3 ? '2026-12-01' : null,
  }));
  const purchaseOrderLines = purchaseOrders.map((order, i) => ({
    ...timestamps,
    id: id('line', i),
    purchaseOrderId: order.id,
    itemType: 'consumable',
    modelId: 'model-usb-c-cable-1m',
    quantity: 20,
    unitPrice: 10,
    receivedQuantity: 0,
    sort: 0,
  }));
  const repairs = rows(1500, (i) => ({
    ...lifeFields,
    lifecycleDefinition: 'repairs',
    id: id('repair', i),
    repairNo: 'PERF-RP-' + (i + 1),
    deviceId: device(14000 + i),
    method: 'internal',
    faultCategory: 'other',
    faultDescription: 'Display issue ' + (i + 1),
    sentAt: '2026-11-30',
    result: i < 500 ? 'inProgress' : 'repaired',
    actualReturnAt: i < 500 ? null : '2026-12-01',
    currency: 'USD',
  }));
  const disposals = rows(1000, (i) => ({
    ...lifeFields,
    lifecycleDefinition: 'disposals',
    id: id('disposal', i),
    disposalNo: 'PERF-DP-' + (i + 1),
    method: 'scrap',
    reason: 'endOfLife',
    requestedAt: '2026-12-01',
    status: i % 2 ? 'draft' : 'pendingApproval',
    deviceCount: 1,
    currency: 'USD',
  }));
  const disposalDevices = disposals.map((entry, i) => ({
    id: id('disposal-device', i),
    disposalId: entry.id,
    deviceId: device(16000 + i),
    statusBefore: 'inStock',
    createdAt: stamp,
  }));
  const approvals = [...purchaseOrders, ...disposals]
    .filter((row) => row.status !== 'draft')
    .map((row, i) => {
      const pending = row.status === 'pendingApproval';
      return {
        id: id('approval', i),
        subjectType: 'orderNo' in row ? 'purchaseOrder' : 'disposal',
        subjectId: row.id,
        title: 'orderNo' in row ? row.orderNo : row.disposalNo,
        amount: 'estimatedTotal' in row ? row.estimatedTotal : null,
        status: pending ? 'pending' : 'approved',
        requestedById: OPERATOR,
        requestedAt: stamp,
        approverIds: [admin],
        decidedById: pending ? null : admin,
        decidedAt: pending ? null : stamp,
      };
    });
  const auditTasks = rows(750, (i) => ({
    ...lifeFields,
    lifecycleDefinition: 'auditTasks',
    id: id('audit', i),
    name: 'Inventory ' + (i + 1),
    scope: { deviceIds: rows(10, (j) => device(i * 10 + j)) },
    plannedStart: '2026-12-01',
    plannedEnd: '2026-12-31',
    executorIds: [admin],
    status: i % 2 ? 'notStarted' : 'inProgress',
    startedAt: i % 2 ? null : stamp,
    expectedCount: 10,
    countedCount: 0,
    differenceCount: 0,
  }));
  const auditItems = auditTasks.flatMap((task, i) =>
    i % 2
      ? []
      : task.scope.deviceIds.map((deviceId, j) => ({
          ...timestamps,
          id: id('audit-item', i * 10 + j),
          auditTaskId: task.id,
          deviceId,
          bookLocationId: locationId,
          bookAssigneeType: 'person',
          bookAssigneeId: person(i * 10 + j),
          bookStatus: 'inUse',
          result: 'notCounted',
          resolution: 'unresolved',
        })),
  );
  const historyEvents = rows(100000, (i) => {
    const round = Math.floor(i / devices.length);
    const type = round === 0 ? 'created' : 'updated';
    return {
      id: id('event', i),
      subjectType: 'devices',
      subjectId: device(i % devices.length),
      type,
      summary: type,
      actorId: OPERATOR,
      origin: 'human',
      createdAt: new Date(Date.UTC(2025, round * 4, 1, 0, 0, random(86400))),
    };
  });
  return {
    people,
    vendors,
    devices,
    allocations,
    stockItems,
    stockHoldings,
    stockMovements,
    entitlements,
    entitlementSeats,
    purchaseOrders,
    purchaseOrderLines,
    repairs,
    disposals,
    disposalDevices,
    approvals,
    auditTasks,
    auditItems,
    historyEvents,
  };
}
