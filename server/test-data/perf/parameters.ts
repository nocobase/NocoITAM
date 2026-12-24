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
  paths: Record<string, { get?: unknown } | undefined>,
) {
  const id = data.devices[0].id;
  const personId = data.people[0].id;
  const params = {
    id,
    ...refs,
    identityId: SERVICE,
    keyId: 'perf-personal-key',
    key: RULE,
    agent: 'approvals',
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
    group: 'The API key scope catalogue exposes no groups.',
    business:
      'No record picker is registered for API keys. ITAM resource IDs contain dots, which the API collector rejects.',
    kindId:
      'All registered notification kind IDs contain dots, which the API collector rejects.',
    scopeKind: 'No agent variable or skill attachment scope is configured.',
    scopeId: 'There is no agent scope to attach skills or variables to.',
    product: 'The offline baseline does not install runner distributions.',
    target: 'No runner distribution target is installed.',
    file: 'No runner distribution file is installed.',
    attachmentId: 'No chat or mail attachments are sent.',
    jobId: 'The baseline starts no runner jobs.',
    requestId: 'No agent run or diagnostic request is submitted.',
    syncRunId: 'No mailbox sync runs are started.',
    '/api/me/agents/runAgents':
      'The baseline registers no agent subject to run an agent on.',
    '/api/settings/agents/runAgents':
      'The baseline registers no agent subject to run an agent on.',
    '@nocobase/app-plugin-approvals:approvals-document':
      'The baseline writes its requests as history, with no approval document.',
    '@nocobase/app-plugin-approvals:approvals-admin-item':
      'The baseline writes its requests as history, with no approval document.',
    '/api/apiKeys/scopeRecords':
      'The ITAM device scope references main.devices, which the API key record picker cannot resolve.',
    '/api/agents/skills/{skillId}/versions/{version}/file':
      'The installed onboarding skill contains only its instructions and no additional files.',
    serviceName: 'No model service credentials are installed.',
  };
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
  // The API collector takes pathParams and query per OpenAPI operation.
  // Keep these separate from page route IDs, even for identical field names.
  const ids: Record<string, string> = {
    devices: id,
    stock: data.stockItems[0].id,
    entitlements: data.entitlements[0].id,
    'purchase-orders': data.purchaseOrders[0].id,
    repairs: data.repairs[0].id,
    disposals: data.disposals[0].id,
    audits: data.auditTasks[0].id,
    users: refs.userId,
    master: personId,
  };
  const queries: Record<string, Record<string, string>> = {
    '/api/itam/devices/counts': { by: 'status' },
    '/api/itam/settings/permissions': {
      collection: 'devices',
      actions: 'read',
    },
    '/api/agents/runAgents': { subjectKind: 'user', subjectId: refs.userId },
    '/api/assistant/models/match': { text: 'MacBook' },
    '/api/authorization/inspector/configuredAccess': {
      subjectType: 'user',
      subjectId: refs.userId,
    },
    '/api/globalSearch/records': { q: 'PERF' },
    '/api/tableViewSettings': { table: 'itam.devices' },
  };
  const apiBindings: Record<
    string,
    {
      pathParams: Record<string, string>;
      query: Record<string, string>;
    }
  > = {};
  for (const [path, operation] of Object.entries(paths)) {
    const names = Array.from(path.matchAll(/\{(\w+)\}/g), (match) => match[1]);
    for (const name of names)
      if (!(name in params) && !(name in missing))
        missing[name] =
          'No ' +
          name +
          ' fixture for ' +
          path +
          ' in the offline ITAM baseline.';
    if (!operation?.get || missing[path] || (!names.length && !queries[path]))
      continue;
    if (
      path.startsWith('/api/authorization/') &&
      path.endsWith('/records/{collection}')
    ) {
      missing[path] =
        'ITAM exposes operation resources but no selectable collection in the rule record picker.';
      continue;
    }
    if (path === '/api/agents/skills/{skillId}/shippedUpdate') {
      missing[path] =
        'ITAM keeps its method skills up to date itself, so the Agents plugin knows none of them as shipped.';
      continue;
    }
    if (path.startsWith('/api/approvalFlows')) {
      missing[path] =
        'The baseline writes its requests as history, with no approval document, and measures none of the approval editor.';
      continue;
    }
    const values: Record<string, string> = { ...params };
    if (path.startsWith('/api/itam/')) {
      const domain = path.split('/')[3];
      values.agent = 'approvalReview';
      values.collection = 'people';
      values.id = path.startsWith('/api/itam/master/departments/')
        ? 'dept-rd'
        : ids[domain];
    }
    if (names.some((name) => !values[name])) continue;
    apiBindings[path] = {
      pathParams: Object.fromEntries(names.map((name) => [name, values[name]])),
      query: queries[path] ?? {},
    };
  }
  return { params, missing, routeBindings, apiBindings };
}
