import type {
  PermissionGrant,
  PermissionGrantAction,
} from '@nocobase/authorization/core';
import type { PermissionSetsApi } from '@nocobase/authorization/permission-sets';

import { operationsOf, resourceIdOf } from './authz-resources.js';
import { ITAM_COLLECTIONS, ITAM_SETTINGS_RESOURCE } from './collections.js';

/**
 * Collections and pages the application no longer has: tickets (removed
 * 2026-09-19), the separate licenses / subscriptions tables merged into
 * `entitlements`, the never-used tags and the software install records
 * nothing fed (all 2026-09-20), the subscription bills and contracts
 * (both 2026-09-25).
 * Permission sets are data an administrator edits, so seeds only add grants and never take them away; this startup
 * step drops the grants that point at nothing after every seed run. A set
 * that had a license or subscription grant receives the entitlements grant
 * from the seeds, which add what is missing.
 */
const STALE_COLLECTIONS = new Set([
  'main.tickets',
  'main.licenses',
  'main.licenseSeats',
  'main.subscriptions',
  'main.subscriptionSeats',
  'main.subscriptionBills',
  'main.tags',
  'main.softwareInstalls',
  'main.entitlementBills',
  'main.contracts',
  'main.contractCoverages',
]);
/**
 * The operations each `itam.*` resource declares today. A stored grant on
 * anything else — an operation removed with its feature (the seat usage
 * import, subscription bills) or a resource removed with its collection
 * (`itam.tickets`, which an older seed still produces from the tickets grant) —
 * makes the authorization plugin skip it with a warning, and throw at a
 * development start, so it is dropped here rather than listed by hand.
 */
const DECLARED_OPERATIONS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ...ITAM_COLLECTIONS.map(
    (collection) =>
      [
        resourceIdOf(collection.name),
        new Set(operationsOf(collection)),
      ] as const,
  ),
  // The settings item shares the operations' resource type since
  // authorization 3.0, so it is listed here or it would be dropped.
  [ITAM_SETTINGS_RESOURCE.id, new Set(['read', 'update'])] as const,
]);
const STALE_PAGES = new Set([
  'tickets',
  'my-tickets',
  'request-asset',
  'report-fault',
  'licenses',
  'subscriptions',
  'contracts',
  // The AI action center, replaced by the AI employee plugin's write tools.
  'ai-actions',
  // 我的资产, which went with the employee role (2026-10-05).
  'my-assets',
  // 待办 became the workbench's board and 通知 moved to the header, with no
  // menu entry to check a page grant (2026-10-05).
  'inbox',
  'notifications',
  // 入职配置 moved into the department's page as a tab (2026-10-06).
  'onboarding-kits',
  // 供需分析, added and removed on 2026-10-23.
  'supply-demand',
  // 定时任务, ITAM's own page until template 2.0.0-beta.13 (2026-12-09):
  // the scheduler plugin's page and API check its settings item instead,
  // which `SCHEDULER_SETTINGS` below gives whoever held this page.
  'scheduler.schedules',
]);

/**
 * The scheduler plugin's settings item (`scheduler.schedules`): `read` shows
 * its page in System settings › Automation, `manage` pauses and resumes a
 * task. Both IT roles had the page, which let them do both, so they keep it,
 * as does any set an administrator gave the page.
 */
const SCHEDULER_SETTINGS = 'scheduler.schedules';
const SCHEDULER_ROLES = new Set(['itam-it-support', 'itam-asset-manager']);

/**
 * The page that shows them. Since authorization 3.0 a settings page checks a
 * page grant of its own, apart from the resource its API checks.
 */
const SCHEDULER_PAGE = 'settings.schedules';

/**
 * A grant still in the form before authorization 3.0: an `itam.*` operation
 * as a composite, a settings item under `settings`. The migrations and the
 * seed `202612210001_unify_seeded_grants` move those the application still
 * declares; one it no longer does is moved here, so the filter below drops it.
 */
const SETTINGS_ITEMS = new Set(['itam.settings', SCHEDULER_SETTINGS]);
function unifyResource(grant: PermissionGrant): {
  grant: PermissionGrant;
  changed: boolean;
} {
  const { type, id } = grant.resource;
  const old =
    (type === 'composite' && id.startsWith('itam.')) ||
    (type === 'settings' && SETTINGS_ITEMS.has(id));
  return old
    ? { grant: { ...grant, resource: { type: 'resource', id } }, changed: true }
    : { grant, changed: false };
}

/**
 * Permission sets the application no longer has. Employees stopped signing
 * in on 2026-10-05: the register is IT's own, so the Employee set and its
 * assignments go, and whoever held it keeps their account with no ITAM
 * access. Only a set the seeds created is removed, by its key.
 */
const REMOVED_SETS: readonly string[] = ['itam-employee'];

/**
 * The field allowlist a stored database policy carries.
 *
 * Template beta.43 made it one list per action — what a read returns, what a
 * write accepts — where it used to be `{ input, output }`. The plugin
 * validates the shape and drops a policy it does not recognise
 * (`isPermissionFields` in the authorization plugin's database authorizer),
 * so a set written in the old shape grants nothing at all: every read of a
 * Collection without an `itam.*` operation to grant it through answers
 * `NO_OBJECT_PERMISSION`, with no error to notice. Rewriting the shape here
 * keeps the sets an administrator already has, since seeds only ever add.
 */
const CRUD_FIELD_SIDE: Readonly<Record<string, 'input' | 'output' | null>> = {
  read: 'output',
  create: 'input',
  update: 'input',
  // A delete touches no field, so it carries no allowlist.
  delete: null,
};

const legacyFields = (
  value: unknown,
): { input?: unknown; output?: unknown } | undefined =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  ('input' in value || 'output' in value)
    ? value
    : undefined;

/** One action's policy in today's shape, or the same object when it already is. */
function normalizeActionPolicy(
  action: string,
  policy: unknown,
): { policy: unknown; changed: boolean } {
  if (
    typeof policy !== 'object' ||
    policy === null ||
    Reflect.get(policy, 'type') !== 'database'
  )
    return { policy, changed: false };
  const fields = legacyFields(Reflect.get(policy, 'fields'));
  if (!fields) return { policy, changed: false };
  const side = CRUD_FIELD_SIDE[action] ?? null;
  const { fields: _legacy, ...rest } = policy as Record<string, unknown>;
  const allowed = side === null ? undefined : fields[side];
  return {
    policy: allowed === undefined ? rest : { ...rest, fields: allowed },
    changed: true,
  };
}

/**
 * Fields a write grant gained after the seeds first wrote it. A stored
 * allowlist says what a set accepts, and one written before a field existed
 * refuses the form that now asks for it ("Not allowed") — the seeds cannot
 * fix that, because they only ever add whole resources. Widening the list is
 * safe: nobody chose to leave out a field that did not exist.
 *
 * 2026-09-27: a disposal states what happens to the data on the devices it
 * lists when it is created, so those fields are part of `create` and
 * `update`.
 */
const ADDED_FIELDS: ReadonlyMap<string, readonly string[]> = new Map([
  ['main.disposals', ['dataWipe', 'wipeMethod']],
  // Stock items and entitlements gained the extended-field document a
  // device has always had (2026-09-28). A stored policy written before that
  // states a list without it, so the field would be unreadable and
  // unwritable for every role an administrator already has.
  ['main.stockItems', ['attributes']],
  ['main.entitlements', ['attributes']],
  // Repairs gained an owner on 2026-09-28 and require a fault category
  // since 2026-10-20. Older field lists reject the required input.
  ['main.repairs', ['ownerId', 'faultCategory']],
  // And a stocktake since 2026-10-05 (`202610050002_audit_owner`).
  ['main.auditTasks', ['ownerId']],
  // And a joiner their 入职负责人 since 2026-10-06.
  ['main.people', ['onboardingOwnerId']],
  // A model keeps the extended fields its devices share since 2026-10-06
  // (`202610060004_model_attributes`).
  ['main.models', ['attributes']],
]);

/**
 * Fields renamed since a stored policy was written, per Collection. A
 * purchase order's and a disposal's 申请人 became their 负责人 on
 * 2026-10-05 (`202610050001_request_owner`), so a list naming
 * `requesterId` would grant a column that no longer exists and withhold the
 * one that replaced it. A field renamed to `null` was dropped: a
 * department's code and cost center went on 2026-10-06
 * (`202610060006_drop_department_code_cost_center`), and a list still naming
 * them would name columns that are not there.
 */
const RENAMED_FIELDS: ReadonlyMap<
  string,
  ReadonlyMap<string, string | null>
> = new Map([
  ['main.purchaseOrders', new Map([['requesterId', 'ownerId']])],
  ['main.disposals', new Map([['requesterId', 'ownerId']])],
  [
    'main.departments',
    new Map<string, string | null>([
      ['code', null],
      ['costCenter', null],
    ]),
  ],
  // A location's 负责人 went too (`202610060007_drop_location_owner`).
  ['main.locations', new Map<string, string | null>([['ownerId', null]])],
  // And an entitlement's 可重新分配 (`202610280002_drop_entitlement_reassignable`).
  [
    'main.entitlements',
    new Map<string, string | null>([['reassignable', null]]),
  ],
]);

/** Renames (or drops) the fields above in every list a stored policy states. */
function renameFields(grant: PermissionGrant): {
  grant: PermissionGrant;
  changed: boolean;
} {
  const renamed =
    grant.resource.type === 'database.collection'
      ? RENAMED_FIELDS.get(grant.resource.id)
      : undefined;
  if (!renamed) return { grant, changed: false };
  let changed = false;
  const actions = grant.actions.map((entry) => {
    const policy = entry.policy as Record<string, unknown> | undefined;
    if (typeof policy !== 'object' || policy === null) return entry;
    if (!Array.isArray(policy.fields)) return entry;
    const stated = (policy.fields as unknown[]).filter(
      (field): field is string => typeof field === 'string',
    );
    if (!stated.some((field) => renamed.has(field))) return entry;
    changed = true;
    const fields = [
      ...new Set(
        stated.flatMap((field) => {
          if (!renamed.has(field)) return [field];
          const next = renamed.get(field);
          return next ? [next] : [];
        }),
      ),
    ];
    return {
      ...entry,
      policy: {
        ...policy,
        fields,
      } as unknown as PermissionGrantAction['policy'],
    };
  });
  return changed
    ? { grant: { ...grant, actions }, changed }
    : { grant, changed };
}

/**
 * Operations whose stored grant must no longer narrow by record, because the
 * service now decides who may perform them from the record itself. A repair
 * is finished by its 负责人, which is a field that can be handed over; the
 * grant used to say `recordsICreated`, which cannot, so leaving it would
 * keep an administrator's saved set refusing a repair passed to them.
 */
const UNSCOPED_OPERATIONS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ['itam.repairs', new Set(['complete'])],
]);

/** The same, for a Collection's own actions (`delete` on a repair). */
const UNSCOPED_ACTIONS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ['main.repairs', new Set(['delete'])],
]);

/**
 * Drops the record scope from the operations above: a composite grant's data
 * scopes go to `allRecords`, a Collection grant loses its `recordAccess`.
 */
function unscopeOperations(grant: PermissionGrant): {
  grant: PermissionGrant;
  changed: boolean;
} {
  if (grant.resource.type === 'resource') {
    const operations = UNSCOPED_OPERATIONS.get(grant.resource.id);
    if (!operations) return { grant, changed: false };
    let changed = false;
    const actions = grant.actions.map((entry) => {
      const policy = entry.policy as
        { type?: unknown; scopes?: Record<string, unknown> } | undefined;
      if (!operations.has(entry.action) || policy?.type !== 'composite')
        return entry;
      const scopes = policy.scopes ?? {};
      if (Object.values(scopes).every((scope) => scope === 'allRecords'))
        return entry;
      changed = true;
      return {
        ...entry,
        policy: {
          ...policy,
          scopes: Object.fromEntries(
            Object.keys(scopes).map((key) => [key, 'allRecords']),
          ),
        } as unknown as PermissionGrantAction['policy'],
      };
    });
    return changed
      ? { grant: { ...grant, actions }, changed }
      : { grant, changed };
  }
  const operations =
    grant.resource.type === 'database.collection'
      ? UNSCOPED_ACTIONS.get(grant.resource.id)
      : undefined;
  if (!operations) return { grant, changed: false };
  let changed = false;
  const actions = grant.actions.map((entry) => {
    const policy = entry.policy as Record<string, unknown> | undefined;
    if (!operations.has(entry.action)) return entry;
    if (typeof policy !== 'object' || policy === null) return entry;
    // `allRecords` is the unscoped policy the seeds themselves write, so
    // leaving it alone is what keeps a freshly seeded database reconcile to
    // nothing. Only a scope that narrows is dropped.
    if (
      !Array.isArray(policy.recordAccess) ||
      policy.recordAccess.every((scope) => scope === 'allRecords')
    )
      return entry;
    changed = true;
    const { recordAccess: _dropped, ...rest } = policy;
    return {
      ...entry,
      policy: rest as unknown as PermissionGrantAction['policy'],
    };
  });
  return changed
    ? { grant: { ...grant, actions }, changed }
    : { grant, changed };
}

/**
 * Record Access policies this application no longer registers. A stored
 * grant naming one would refer to a scope nobody resolves, so it is read as
 * every record — which is what the one set that ever wrote it now grants.
 *
 * `itam.myAudits` narrowed IT support to the stocktakes naming them; it went
 * on 2026-10-05, when IT support became the Asset Manager minus approving
 * and deleting and so reads every stocktake. The 进行中的盘点 to-do never
 * depended on it — the workbench scopes that by `executorIds` itself.
 */
const RETIRED_RECORD_ACCESS: ReadonlySet<string> = new Set(['itam.myAudits']);

/**
 * Rewrites a retired record scope to `allRecords`, in both shapes a grant
 * stores one: a Collection action's `recordAccess` list, and a composite
 * operation's `scopes` map.
 */
function retireRecordAccess(grant: PermissionGrant): {
  grant: PermissionGrant;
  changed: boolean;
} {
  let changed = false;
  const actions = grant.actions.map((entry) => {
    const policy = entry.policy as
      { recordAccess?: unknown; scopes?: Record<string, unknown> } | undefined;
    if (typeof policy !== 'object' || policy === null) return entry;
    if (Array.isArray(policy.recordAccess)) {
      const scopes = policy.recordAccess as unknown[];
      if (!scopes.some((scope) => RETIRED_RECORD_ACCESS.has(String(scope))))
        return entry;
      changed = true;
      return {
        ...entry,
        policy: {
          ...policy,
          recordAccess: [
            ...new Set(
              scopes.map((scope) =>
                RETIRED_RECORD_ACCESS.has(String(scope)) ? 'allRecords' : scope,
              ),
            ),
          ],
        } as unknown as PermissionGrantAction['policy'],
      };
    }
    if (policy.scopes && typeof policy.scopes === 'object') {
      const scopes = policy.scopes;
      if (
        !Object.values(scopes).some((scope) =>
          RETIRED_RECORD_ACCESS.has(String(scope)),
        )
      )
        return entry;
      changed = true;
      return {
        ...entry,
        policy: {
          ...policy,
          scopes: Object.fromEntries(
            Object.entries(scopes).map(([key, scope]) => [
              key,
              RETIRED_RECORD_ACCESS.has(String(scope)) ? 'allRecords' : scope,
            ]),
          ),
        } as unknown as PermissionGrantAction['policy'],
      };
    }
    return entry;
  });
  return changed
    ? { grant: { ...grant, actions }, changed }
    : { grant, changed };
}

/**
 * Adds the fields above to a stored policy that states an explicit list.
 * A field added to a Collection after a grant was written is missing from
 * every list an administrator already has, and seeds only ever create a set
 * that is absent — so this is the only place an existing database learns
 * about it.
 */
function addWriteFields(grant: PermissionGrant): {
  grant: PermissionGrant;
  changed: boolean;
} {
  const added =
    grant.resource.type === 'database.collection'
      ? ADDED_FIELDS.get(grant.resource.id)
      : undefined;
  if (!added) return { grant, changed: false };
  let changed = false;
  const actions = grant.actions.map((entry) => {
    // `read` as well as the writes: a field nobody may read back is only
    // half granted.
    if (!['read', 'create', 'update'].includes(entry.action)) return entry;
    const policy = entry.policy as Record<string, unknown> | undefined;
    if (typeof policy !== 'object' || policy === null) return entry;
    const stated = policy.fields;
    if (!Array.isArray(stated)) return entry;
    const fields = stated.filter(
      (field): field is string => typeof field === 'string',
    );
    const missing = added.filter((field) => !fields.includes(field));
    if (missing.length === 0) return entry;
    changed = true;
    return {
      ...entry,
      policy: {
        ...policy,
        fields: [...fields, ...missing],
      } as unknown as PermissionGrantAction['policy'],
    };
  });
  return changed
    ? { grant: { ...grant, actions }, changed }
    : { grant, changed };
}

/** Rewrites a stored Collection grant whose policies use the old field shape. */
function normalizeGrantFields(grant: PermissionGrant): {
  grant: PermissionGrant;
  changed: boolean;
} {
  if (grant.resource.type !== 'database.collection')
    return { grant, changed: false };
  let changed = false;
  const actions = grant.actions.map((entry) => {
    const normalized = normalizeActionPolicy(entry.action, entry.policy);
    if (!normalized.changed) return entry;
    changed = true;
    return {
      ...entry,
      policy: normalized.policy as PermissionGrantAction['policy'],
    };
  });
  return changed
    ? { grant: { ...grant, actions }, changed }
    : { grant, changed };
}

/**
 * The menu each seeded role has. Every menu entry began checking its page
 * grant on 2026-09-27; before that the grants were stored and never read, so
 * a database seeded earlier is missing whichever pages arrived after its
 * sets were written — 授权 (the merged entitlements page), 维修 and
 * 主数据概览 all predate nothing and were simply never added. Topping the
 * list up here is what keeps those roles whole; the seeds cannot, because
 * they create a set once and never touch it again.
 *
 * This only adds. A page an administrator granted beyond the list stays.
 */
const IT_PAGES: readonly string[] = [
  'workbench',
  'devices',
  // MDM 核对, a menu entry under 设备 since 2026-12-22; it checked no
  // page grant before, so every set seeded earlier lacks it.
  'device-sync',
  'accessories',
  'consumables',
  'components',
  'software-products',
  'entitlements',
  'procurement',
  'repairs',
  'audits',
  'disposals',
  'master-data-overview',
  'categories',
  'models',
  'manufacturers',
  'vendors',
  'locations',
  'departments',
  'people',
];
/**
 * Both IT roles reach the same pages since IT support became the Asset
 * Manager minus approving and deleting (2026-10-05). 报表 went to the
 * Asset Manager alone on 2026-09-27, because it reads costs across the
 * register and IT support could not read costs; once it could, keeping the
 * page from it guarded nothing. A set seeded in between lacks 报表, which
 * this tops up; 定时任务 is the scheduler's settings item now.
 */
const IT_ROLE_PAGES: readonly string[] = [
  ...IT_PAGES,
  'reports',
  // Granted by its own seed (`202609130004_seed_itam_p5_grants`), which
  // used to give it to the Asset Manager alone.
  'itam-settings',
  // 智能体工作 (2026-10-16): what the agents do on
  // their own, and their switches (changing them needs the settings grant).
  'agent-work',
];
const ADDED_PAGES: ReadonlyMap<string, readonly string[]> = new Map([
  ['itam-it-support', IT_ROLE_PAGES],
  ['itam-asset-manager', IT_ROLE_PAGES],
]);

/**
 * Whole collections a role gained after its set was seeded. The seeds grant
 * them now, but a seed writes a set once and never again, so a collection
 * added later — 入职配置 (`onboardingKits`, 2026-10-05) — reaches a set
 * stored before that only through here. IT support is the manager minus
 * deleting, as everywhere.
 */
const everything = {
  type: 'database',
  fields: '*',
  recordAccess: ['allRecords'],
} as unknown as PermissionGrantAction['policy'];
const KIT_ACTIONS = ['read', 'create', 'update'];
const ADDED_COLLECTIONS: ReadonlyMap<
  string,
  readonly {
    readonly collection: string;
    readonly actions: readonly string[];
  }[]
> = new Map([
  ['itam-it-support', [{ collection: 'onboardingKits', actions: KIT_ACTIONS }]],
  [
    'itam-asset-manager',
    [{ collection: 'onboardingKits', actions: [...KIT_ACTIONS, 'delete'] }],
  ],
]);

/**
 * The titles the seeds wrote as plain English before they wrote translation
 * keys (2026-10-16). A set still named so is given the key, so its name
 * follows the reader's language like the plugin's own sets; one an
 * administrator renamed keeps the name typed.
 */
const SEEDED_TITLES: ReadonlyMap<string, string> = new Map([
  ['itam-it-support', 'IT Support'],
  ['itam-asset-manager', 'IT Asset Manager'],
]);

export async function reconcileGrants(
  permissionSets: PermissionSetsApi,
): Promise<void> {
  for (const set of await permissionSets.list()) {
    if (REMOVED_SETS.includes(set.key)) {
      for (const assignment of await permissionSets.listAssignments(set.key))
        await permissionSets.revoke(assignment.id);
      await permissionSets.delete(set.key);
      continue;
    }
    let changed = false;
    const seededTitle = SEEDED_TITLES.get(set.key);
    const title =
      seededTitle !== undefined && set.title === seededTitle
        ? { key: `users.roles.${set.key}`, ns: 'itam' }
        : set.title;
    if (title !== set.title) changed = true;
    const scheduler =
      SCHEDULER_ROLES.has(set.key) ||
      set.grants.some(
        (entry) =>
          entry.resource.type === 'page' &&
          entry.resource.id === SCHEDULER_SETTINGS,
      );
    const grants = set.grants.flatMap((entry) => {
      const unified = unifyResource(entry);
      if (unified.changed) changed = true;
      const normalized = normalizeGrantFields(unified.grant);
      if (normalized.changed) changed = true;
      const widened = addWriteFields(normalized.grant);
      if (widened.changed) changed = true;
      const unscoped = unscopeOperations(widened.grant);
      if (unscoped.changed) changed = true;
      const retired = retireRecordAccess(unscoped.grant);
      if (retired.changed) changed = true;
      const renamed = renameFields(retired.grant);
      if (renamed.changed) changed = true;
      const grant = renamed.grant;
      if (
        (grant.resource.type === 'database.collection' &&
          STALE_COLLECTIONS.has(grant.resource.id)) ||
        (grant.resource.type === 'page' && STALE_PAGES.has(grant.resource.id))
      ) {
        changed = true;
        return [];
      }
      if (
        grant.resource.type !== 'resource' ||
        !grant.resource.id.startsWith('itam.')
      )
        return [grant];
      const declared = DECLARED_OPERATIONS.get(grant.resource.id);
      const actions = grant.actions.filter((entry) =>
        declared?.has(entry.action),
      );
      if (actions.length === grant.actions.length) return [grant];
      changed = true;
      return actions.length > 0 ? [{ ...grant, actions }] : [];
    });
    const held = new Set(
      grants
        .filter((grant) => grant.resource.type === 'page')
        .map((grant) => grant.resource.id),
    );
    const collections = new Set(
      grants
        .filter((grant) => grant.resource.type === 'database.collection')
        .map((grant) => grant.resource.id),
    );
    for (const added of ADDED_COLLECTIONS.get(set.key) ?? []) {
      const id = `main.${added.collection}`;
      if (collections.has(id)) continue;
      grants.push({
        resource: { type: 'database.collection', id },
        actions: added.actions.map((action) => ({
          action,
          policy: everything,
        })),
      });
      changed = true;
    }
    if (
      scheduler &&
      !grants.some(
        (grant) =>
          grant.resource.type === 'resource' &&
          grant.resource.id === SCHEDULER_SETTINGS,
      )
    ) {
      grants.push({
        resource: { type: 'resource', id: SCHEDULER_SETTINGS },
        actions: [{ action: 'read' }, { action: 'manage' }],
      });
      changed = true;
    }
    if (scheduler && !held.has(SCHEDULER_PAGE)) {
      grants.push({
        resource: { type: 'page', id: SCHEDULER_PAGE },
        actions: [{ action: 'access' }],
      });
      changed = true;
    }
    for (const id of ADDED_PAGES.get(set.key) ?? []) {
      if (held.has(id)) continue;
      grants.push({
        resource: { type: 'page', id },
        actions: [{ action: 'access' }],
      });
      changed = true;
    }
    if (changed)
      await permissionSets.update(set.key, { ...set, title, grants });
  }
}
