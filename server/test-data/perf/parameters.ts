import { type baseline, RULE, SERVICE } from './baseline.js';

export function parameters(
  data: ReturnType<typeof baseline>,
  refs: {
    userId: string;
    assignmentId: string;
    skillId: string;
    version: string;
    scheduleId?: string;
  },
  paths: string[],
) {
  const id = data.devices[0].id;
  const personId = data.people[0].id;
  const params = {
    id,
    ...refs,
    identityId: SERVICE,
    keyId: 'perf-personal-key',
    key: RULE,
    agent: 'guidance',
    tab: 'history',
    personId,
    deviceId: id,
    holderType: 'person',
    holderId: personId,
    ownerType: 'devices',
    ownerId: id,
    collection: 'devices',
    name: 'overview',
    kind: 'lowAccessories',
    work: 'approvalReview',
    disk: 'local',
    connection: 'main',
    type: 'user',
    skill: 'onboarding',
    slug: 'onboarding',
    source: 'intune',
  };
  const missing: Record<string, string> = {
    entryId:
      'The retired capability page redirects to Plugins and has no entries.',
    token: 'Invitation tokens are private and no invitation is sent.',
    conversationId: 'No model or runner is configured for a conversation.',
    agentId: 'No external agent is configured.',
    runnerId: 'No runner is connected.',
    runId: 'Fixtures do not start live runs.',
    username: 'Demo Mode is disabled.',
    invitationId: 'No invitation is sent by the baseline.',
    planId: 'A plan requires an agent conversation.',
    deliveryId: 'The generator dispatches no notifications.',
    logId: 'The generator dispatches no notifications.',
    messageId: 'No inbox, mail or conversation messages are sent.',
    accountId: 'No mailbox is connected to this installation.',
    serviceName: 'No model service credentials are installed.',
  };
  for (const path of paths)
    for (const [, name] of path.matchAll(/\{(\w+)\}/g)) {
      if (name && !(name in params) && !(name in missing))
        missing[name] =
          'No ' +
          name +
          ' fixture for ' +
          path +
          ' in the offline ITAM baseline.';
    }
  // The inventory accepts per-route overrides for overloaded names. Copy
  // routeBindings into its configuration alongside paramsFile.
  const routeBindings: Record<string, { id: string }> = {};
  function bind(page: string, value: string, tabs: string[]) {
    for (const suffix of ['detail', 'landing', 'history', ...tabs])
      routeBindings['itam:' + page + '-' + suffix] = { id: value };
  }
  bind('devices', id, ['related', 'attachments', 'documents']);
  for (const [index, page] of [
    'accessories',
    'consumables',
    'components',
  ].entries())
    bind(page, data.stockItems[index].id, [
      'holders',
      'purchases',
      'attachments',
    ]);
  bind('entitlements', data.entitlements[0].id, [
    'seats',
    'purchases',
    'attachments',
  ]);
  bind('procurement', data.purchaseOrders[0].id, ['generated', 'attachments']);
  for (const suffix of ['record', 'tab'])
    routeBindings['itam:procurement-moved-' + suffix] = {
      id: data.purchaseOrders[0].id,
    };
  bind('repairs', data.repairs[0].id, ['attachments']);
  bind('disposals', data.disposals[0].id, ['attachments']);
  bind('audits', data.auditTasks[0].id, ['items', 'attachments']);
  bind('categories', 'cat-laptop', ['models', 'softwareProducts', 'children']);
  bind('models', data.devices[0].modelId, ['devices', 'stock']);
  bind('software-products', 'sp-figma', ['entitlements']);
  bind('manufacturers', 'mfr-apple', ['models', 'softwareProducts']);
  bind('vendors', data.vendors[0].id, [
    'purchaseOrders',
    'repairs',
    'disposals',
  ]);
  bind('locations', 'loc-hq-floor-3', [
    'stock',
    'people',
    'devices',
    'children',
  ]);
  bind('departments', 'dept-rd', [
    'people',
    'devices',
    'children',
    'onboarding',
  ]);
  bind('people', personId, ['holdings']);
  return { params, missing, routeBindings };
}
