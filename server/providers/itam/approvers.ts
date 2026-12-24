import { userAdministrationServiceToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { databaseManagerToken } from '@nocobase/db';
import {
  configurationGroup,
  LifecycleError,
  ParameterConfigurationError,
  resolveReviewerSelections,
  normalizeParameterValues,
  type LifecycleRuntime,
  type ReviewerSelection,
} from '@nocobase/lifecycle';
import {
  createServiceToken,
  type ServiceContainer,
  type ServiceToken,
} from '@nocobase/service-provider';

import {
  DEFAULT_APPROVER_RANGE,
  type ApproverRangeParameters,
} from '../../lifecycles/approver-range.js';
import {
  DISPOSAL_LIFECYCLE,
  disposalApproverRange,
} from '../../lifecycles/disposals.js';
import {
  PURCHASE_ORDER_LIFECYCLE,
  purchaseOrderApproverRange,
} from '../../lifecycles/purchase-orders.js';
import type { ApprovalSubject } from './approvals.js';
import { BusinessRuleError, ValidationError } from './errors.js';
import {
  LIFECYCLE_PARAMETER_SCOPE,
  lifecycleParameterStore,
} from './lifecycles.js';

/**
 * Who holds what, as the pickers offer people (moved out of the users route
 * 2026-10-18, so the services and 设置 → 基本设置 read the same answer): the
 * accounts a permission set of this application is assigned to, the ones
 * holding one business operation, and — for a request that is approved, a
 * purchase order or a disposal — the ones its approver range lets a
 * submitter ask.
 */

/**
 * What each kind of request is approved under, and its range is kept as:
 * since lifecycle 0.1.0-beta.6 (2026-11-23) the lifecycle's one
 * configuration, under the lifecycle's name, of which the range group is
 * the only part (202611230002_lifecycle_parameter_snapshots moved the
 * ranges saved under the group's key there).
 */
const SUBJECTS = {
  disposal: {
    lifecycle: DISPOSAL_LIFECYCLE,
    resource: 'itam.disposals',
    configuration: configurationGroup(DISPOSAL_LIFECYCLE, [
      disposalApproverRange,
    ]),
    startRequest: 'start:itam-disposal-approver-range',
  },
  purchaseOrder: {
    lifecycle: PURCHASE_ORDER_LIFECYCLE,
    resource: 'itam.purchaseOrders',
    configuration: configurationGroup(PURCHASE_ORDER_LIFECYCLE, [
      purchaseOrderApproverRange,
    ]),
    startRequest: 'start:itam-purchase-order-approver-range',
  },
} as const satisfies Record<ApprovalSubject, unknown>;

/** A permission set as a picker names it: its key and its title. */
interface ApproverRole {
  readonly key: string;
  readonly title: string;
}

export interface ApproverCandidate {
  readonly id: string;
  readonly name: string;
  readonly roles?: ApproverRole[];
}

export interface ApproverDirectory {
  /** The sign-ins among these whose person has left. */
  leftUserIds(userIds: readonly string[]): Promise<ReadonlySet<string>>;
  canOwnPurchaseOrder(id: string): Promise<boolean>;
  /** All ITAM badges, optionally restricted to people who can own orders. */
  rolesOf(forPurchaseOrder?: boolean): Promise<Map<string, ApproverRole[]>>;
  /** Who holds `action` on `resource`: active, not leavers, by name. */
  holders(
    resource: string,
    action: string,
    q?: string,
  ): Promise<ApproverCandidate[]>;
  /**
   * Whom a submitter may ask to approve this kind of request: the people
   * holding its approval, narrowed by its approver range — the one saved,
   * or `rule` when a settings page checks one before saving it.
   */
  approversFor(
    subject: ApprovalSubject,
    q?: string,
    rule?: readonly ReviewerSelection[],
  ): Promise<ApproverCandidate[]>;
  /**
   * Whether a submitter may ask this person to approve. Always, while the
   * range is everyone who may approve — the approval itself is checked when
   * the approver decides, as it always was.
   */
  mayApprove(
    subject: ApprovalSubject,
    userId: string,
    /** The request being submitted, whose own range is read (2026-11-23). */
    recordId?: string,
  ): Promise<boolean>;
  /**
   * Somebody besides this person may be asked (2026-10-30): then a
   * submitter asks them rather than approving their own request. A lone
   * approver still may, or their requests could never be decided.
   */
  othersMayApprove(
    subject: ApprovalSubject,
    userId: string,
    recordId?: string,
  ): Promise<boolean>;
  /**
   * The range a request was created under, frozen in its snapshot; without
   * one, the range a new request would take now (2026-11-23).
   */
  rangeFor(
    subject: ApprovalSubject,
    recordId?: string,
  ): Promise<readonly ReviewerSelection[]>;
  /** 设置 → 基本设置: the approver range, and what it offers now. */
  approverRangeView(subject: ApprovalSubject): Promise<ApproverRangeView>;
  /**
   * A new version of the range, made from the version the page showed
   * (`revision`): one saved meanwhile by someone else is a conflict, and a
   * request sent again under the same id saves nothing twice. A range that
   * leaves nobody to ask is refused, since nothing could then be submitted.
   */
  saveApproverRange(
    subject: ApprovalSubject,
    input: ApproverRangeInput,
    actorId: string,
  ): Promise<ApproverRangeView>;
}

/** The range as the settings page edits it. */
interface ApproverRangeInput {
  /** Everyone who may approve, or only the sets and people chosen. */
  readonly anyone: boolean;
  readonly roles: readonly string[];
  readonly users: readonly string[];
  readonly revision: number;
  readonly requestId: string;
}

interface ApproverRangeView {
  readonly anyone: boolean;
  readonly roles: readonly string[];
  readonly users: readonly string[];
  /** 0 before an administrator saved one. */
  readonly revision: number;
  readonly updatedById: string | null;
  readonly updatedAt: string | null;
  /** What may be chosen: the sets and people who hold the approval. */
  readonly roleOptions: readonly ApproverRole[];
  readonly userOptions: readonly ApproverCandidate[];
  /** Whom a submitter may pick under this range. */
  readonly approvers: readonly ApproverCandidate[];
}

/** A range as selections: each a group of its own, so any one is enough. */
function rangeOf(input: Omit<ApproverRangeInput, 'revision' | 'requestId'>) {
  if (input.anyone) return [{ group: 1, type: 'anyone', referenceId: '*' }];
  return [
    ...[...new Set(input.roles)].map((referenceId) => ({
      type: 'role',
      referenceId,
    })),
    ...[...new Set(input.users)].map((referenceId) => ({
      type: 'user',
      referenceId,
    })),
  ].map((selection, index) => ({ group: index + 1, ...selection }));
}

export const approverDirectoryToken: ServiceToken<ApproverDirectory> =
  createServiceToken<ApproverDirectory>('itam/approver-directory');

export function createApproverDirectory(
  container: ServiceContainer,
  lifecycles: () => LifecycleRuntime,
): ApproverDirectory {
  const database = container.resolve(databaseManagerToken);
  const store = lifecycleParameterStore(database);
  /**
   * The sign-ins whose person has left.
   *
   * Somebody who has left answers for nothing new: they cannot be picked
   * as a 负责人, the way they cannot be assigned a device. It
   * is read through `people.userId`, because that is what ties an account
   * to the register — an account with no person record is nobody's leaver
   * and stays pickable.
   *
   * A name lookup (`?ids=`) is never filtered: a record that already
   * names somebody must read back whoever that is, exactly as the
   * approvers endpoint answers for anybody when asked by id.
   */
  const leftUserIds = async (
    userIds: readonly string[],
  ): Promise<ReadonlySet<string>> => {
    if (userIds.length === 0) return new Set();
    const rows = await database
      .query()
      .selectFrom('people')
      .select('userId')
      .where('employmentStatus', '=', 'left')
      .where('userId', 'in', [...userIds])
      .execute<{ userId: string | null }>();
    return new Set(
      rows.map((row) => row.userId).filter((id): id is string => id !== null),
    );
  };

  type Grant = {
    resource: { type: string; id: string };
    actions: readonly { action: string }[];
  };
  type PermissionSet = { key: string; grants: readonly Grant[] };
  /** A permission set as a picker names it: its key and its title. */
  type Role = ApproverRole;
  type Holder = ApproverCandidate;
  const isItamGrant = (grant: Grant) =>
    grant.resource.type === 'resource' && grant.resource.id.startsWith('itam.');

  /**
   * The accounts assigned a permission set matching
   * `granted`, each with the titles of those sets. Assignments to a group
   * or a role other than a user are not expanded: this application's sets
   * are assigned to users.
   */
  const assignedTo = async (
    granted: (set: PermissionSet) => boolean,
    allRoles?: Map<string, Role[]>,
    options?: Map<string, Role>,
  ): Promise<Map<string, Role[]>> => {
    const holders = new Map<string, Role[]>();
    if (!container.has(authorizationToken)) return holders;
    const permissionSets = container.resolve(authorizationToken).permissionSets;
    for (const set of await permissionSets.list()) {
      const matches = granted(set);
      const roleList = set.grants.some(isItamGrant) ? allRoles : undefined;
      if (!matches && !roleList) continue;
      // A title is plain text or a translation descriptor; the picker
      // translates this application's own sets by key either way.
      const title =
        typeof set.title === 'string' ? set.title : (set.title?.key ?? set.key);
      if (matches) options?.set(set.key, { key: set.key, title });
      for (const assignment of await permissionSets.listAssignments(set.key))
        if (assignment.subject.type === 'user') {
          const id = String(assignment.subject.id);
          const role = { key: set.key, title };
          if (matches) holders.set(id, [...(holders.get(id) ?? []), role]);
          if (roleList) roleList.set(id, [...(roleList.get(id) ?? []), role]);
        }
    }
    return holders;
  };

  /**
   * Which of this application's permission sets each account holds, so a
   * picker reads 孙强 · IT 资产经理 rather than a bare name: choosing a
   * 负责人 or an approver is choosing a role as much as a person
   * (2026-10-06). Only the sets granting an `itam.*` operation count —
   * those are what make somebody a candidate at all.
   */
  const grants = (resource: string, action: string) => (grant: Grant) =>
    grant.resource.type === 'resource' &&
    grant.resource.id === resource &&
    grant.actions.some((entry) => entry.action === action);
  // CRUD belongs to the collection. Only business operations such as approve use itam.*.
  const purchaseUpdate = (set: PermissionSet) =>
    // The configured root set has unrestricted access without explicit grants.
    set.key === 'root' ||
    set.grants.some(
      (grant) =>
        grant.resource.type === 'database.collection' &&
        grant.resource.id === 'main.purchaseOrders' &&
        grant.actions.some((entry) => entry.action === 'update'),
    );
  const rolesOf = async (forPurchaseOrder = false) => {
    if (!forPurchaseOrder)
      return assignedTo((set) => set.grants.some(isItamGrant));
    const roles = new Map<string, Role[]>();
    const buyers = await assignedTo(purchaseUpdate, roles);
    return new Map([...buyers.keys()].map((id) => [id, roles.get(id) ?? []]));
  };

  /**
   * Who holds one business operation, read from the permission sets that
   * grant it and the users assigned to them. Both pickers are this: an
   * approver of a kind of request, and the 负责人 a repair may be given
   * to. Neither is a role list — it is whoever the deployment's sets let
   * approve, or finish a repair, which is what the service will check.
   */
  const holdersOf = async (
    resource: string,
    action: string,
    q: string,
    options?: Map<string, Role>,
  ): Promise<Holder[]> => {
    if (!container.has(userAdministrationServiceToken)) return [];
    const roles = new Map<string, Role[]>();
    const ids = await assignedTo(
      (set) => set.grants.some(grants(resource, action)),
      roles,
      options,
    );
    if (ids.size === 0) return [];
    const users = container.resolve(userAdministrationServiceToken);
    const page = await users.list({
      userIds: [...ids.keys()],
      pageSize: 100,
    });
    const needle = q.trim().toLowerCase();
    const left = await leftUserIds(page.items.map((user) => user.id));
    return page.items
      .filter((user) => !user.disabledAt)
      .filter((user) => !left.has(user.id))
      .filter((user) => !needle || user.name.toLowerCase().includes(needle))
      .map((user) => ({
        id: user.id,
        name: user.name,
        roles: roles.get(user.id) ?? [],
      }));
  };

  /**
   * The approver range as it stands for a new request: the administrator's,
   * or the default.
   */
  const currentRange = async (
    subject: ApprovalSubject,
  ): Promise<readonly ReviewerSelection[]> =>
    (
      (await lifecycles().resolveParameters(SUBJECTS[subject].lifecycle, {
        record: null,
        purpose: 'preview',
        transactionHandle: undefined,
      })) as ApproverRangeParameters
    ).approverRange;
  /**
   * The range a request was created under (2026-11-23): its own snapshot,
   * on the definition it is bound to. Without a request — a form creating
   * one — the range as it stands; a request that does not exist reads the
   * same, and its operation then says it is not found.
   */
  const rangeFor = async (
    subject: ApprovalSubject,
    recordId?: string,
  ): Promise<readonly ReviewerSelection[]> => {
    if (!recordId) return currentRange(subject);
    const runtime = lifecycles();
    let name: string;
    try {
      name = await runtime.boundLifecycle(
        SUBJECTS[subject].lifecycle,
        recordId,
      );
    } catch (error) {
      if (error instanceof LifecycleError && error.code === 'RECORD_NOT_FOUND')
        return currentRange(subject);
      throw error;
    }
    return (
      (await runtime.resolveParameters(name, {
        record: { id: recordId },
        purpose: 'preview',
        transactionHandle: undefined,
      })) as ApproverRangeParameters
    ).approverRange;
  };
  const holdersFor = async (subject: ApprovalSubject) => {
    const options = new Map<string, Role>();
    const holders = await holdersOf(
      SUBJECTS[subject].resource,
      'approve',
      '',
      options,
    );
    return { holders, options };
  };

  const directory: ApproverDirectory = {
    leftUserIds,
    rolesOf,
    async canOwnPurchaseOrder(id) {
      if (
        !container.has(userAdministrationServiceToken) ||
        !(await assignedTo(purchaseUpdate)).has(id)
      )
        return false;
      const user = await container
        .resolve(userAdministrationServiceToken)
        .get(id);
      return !!user && !user.disabledAt && !(await leftUserIds([id])).has(id);
    },
    holders: (resource, action, q = '') => holdersOf(resource, action, q),
    approverRangeView: (subject) => approverRangeView(subject),
    saveApproverRange: (subject, input, actorId) =>
      saveApproverRange(subject, input, actorId),
    rangeFor: (subject, recordId) => rangeFor(subject, recordId),
    async othersMayApprove(subject, userId, recordId) {
      return (
        await directory.approversFor(
          subject,
          '',
          await rangeFor(subject, recordId),
        )
      ).some((candidate) => candidate.id !== userId);
    },
    async mayApprove(subject, userId, recordId) {
      const range = await rangeFor(subject, recordId);
      if (range.some((selection) => selection.type === 'anyone')) return true;
      return (await directory.approversFor(subject, '', range)).some(
        (candidate) => candidate.id === userId,
      );
    },
    async approversFor(subject, q = '', rule) {
      const holders = await holdersFor(subject);
      return filterHolders(holders, rule ?? (await currentRange(subject)), q);
    },
  };
  async function filterHolders(
    { holders, options }: Awaited<ReturnType<typeof holdersFor>>,
    rule: readonly ReviewerSelection[],
    q = '',
  ) {
    const byId = new Map(holders.map((holder) => [holder.id, holder]));
    // Every selection resolves among people; whoever it names must still
    // hold the approval, so a range never widens who may approve.
    const allowed = new Set(
      await resolveReviewerSelections(
        rule,
        { scope: 'itam', applicantId: '' },
        {
          selectors: {
            anyone: async () => [...byId.keys()],
            role: async (key) =>
              !options.has(key)
                ? []
                : holders
                    .filter((holder) =>
                      (holder.roles ?? []).some((role) => role.key === key),
                    )
                    .map((holder) => holder.id),
            user: async (id) => (byId.has(id) ? [id] : []),
          },
          eligible: async (id) => byId.has(id),
        },
      ),
    );
    const needle = q.trim().toLowerCase();
    return holders.filter(
      (holder) =>
        allowed.has(holder.id) &&
        (!needle || holder.name.toLowerCase().includes(needle)),
    );
  }
  async function approverRangeView(
    subject: ApprovalSubject,
  ): Promise<ApproverRangeView> {
    const [version, candidates] = await Promise.all([
      store.read(LIFECYCLE_PARAMETER_SCOPE, SUBJECTS[subject].lifecycle),
      holdersFor(subject),
    ]);
    // Resolve the preview from the same revision we display. Record-bound
    // requests still go through the lifecycle and its frozen snapshot.
    if (
      version &&
      (!Number.isSafeInteger(version.revision) || version.revision < 0)
    )
      throw new ParameterConfigurationError(
        'CONFIGURATION_INVALID',
        'Invalid configuration revision.',
      );
    const range = normalizeParameterValues(SUBJECTS[subject].configuration, {
      approverRange: DEFAULT_APPROVER_RANGE.map((selection) => ({
        ...selection,
      })),
      ...version?.values,
    }).approverRange as unknown as readonly ReviewerSelection[];
    return {
      anyone: range.some((selection) => selection.type === 'anyone'),
      roles: range.filter((s) => s.type === 'role').map((s) => s.referenceId),
      users: range.filter((s) => s.type === 'user').map((s) => s.referenceId),
      revision: version?.revision ?? 0,
      updatedById: version?.actorId ?? null,
      updatedAt: version?.at ?? null,
      roleOptions: [...candidates.options.values()],
      userOptions: candidates.holders,
      approvers: await filterHolders(candidates, range),
    };
  }
  async function saveApproverRange(
    subject: ApprovalSubject,
    input: ApproverRangeInput,
    actorId: string,
  ): Promise<ApproverRangeView> {
    const candidates = await holdersFor(subject);
    if (!input.anyone) {
      if (input.roles.length === 0 && input.users.length === 0)
        throw new ValidationError('Choose who may be asked', 'roles');
      if (input.roles.some((key) => !candidates.options.has(key)))
        throw new ValidationError('Unknown permission set', 'roles');
      if (
        input.users.some(
          (id) => !candidates.holders.some((holder) => holder.id === id),
        )
      )
        throw new ValidationError(
          'Only someone who may approve this kind of request can be chosen',
          'users',
        );
    }
    const range = rangeOf(input);
    if (!input.anyone && (await filterHolders(candidates, range)).length === 0)
      throw new BusinessRuleError(
        'The range leaves nobody to ask for approval',
        'NO_APPROVERS',
      );
    try {
      await store.save({
        scope: LIFECYCLE_PARAMETER_SCOPE,
        group: SUBJECTS[subject].configuration,
        values: { approverRange: range },
        expectedRevision: input.revision,
        requestId: input.requestId,
        actorId,
        at: new Date().toISOString(),
      });
    } catch (error) {
      if (!(error instanceof ParameterConfigurationError)) throw error;
      throw error.code === 'CONFIGURATION_INVALID'
        ? new ValidationError(error.message, 'roles')
        : new BusinessRuleError(
            'The range was changed meanwhile; reload it and try again',
            'CONFLICT',
          );
    }
    return approverRangeView(subject);
  }
  return directory;
}

/** The permission set a deployment's approvers start as. */
const DEFAULT_APPROVER_SET = 'itam-asset-manager';

/**
 * A deployment's first approver ranges (2026-10-18 for disposals,
 * 2026-10-19 for purchase orders): the IT Asset Manager set — the one this
 * application's seeds give both approvals to — saved as each range's first
 * version when the application starts and nobody has saved one, so
 * 设置 → 基本设置 opens with it ticked. Done at start rather than in a seed,
 * which may not use the parameter store's database manager. A range already
 * saved, or a deployment without that set, is left alone; the lifecycles'
 * own default stays everyone who may approve.
 */
export async function startApproverRange(
  container: ServiceContainer,
): Promise<void> {
  if (!container.has(authorizationToken)) return;
  const store = lifecycleParameterStore(
    container.resolve(databaseManagerToken),
  );
  const sets = await container
    .resolve(authorizationToken)
    .permissionSets.list();
  if (!sets.some((set) => set.key === DEFAULT_APPROVER_SET)) return;
  for (const subject of Object.values(SUBJECTS)) {
    if (await store.read(LIFECYCLE_PARAMETER_SCOPE, subject.lifecycle))
      continue;
    try {
      await store.save({
        scope: LIFECYCLE_PARAMETER_SCOPE,
        group: subject.configuration,
        values: {
          approverRange: [
            { group: 1, type: 'role', referenceId: DEFAULT_APPROVER_SET },
          ],
        },
        expectedRevision: 0,
        requestId: subject.startRequest,
        actorId: 'system',
        at: new Date().toISOString(),
      });
    } catch (error) {
      // Another instance starting beside this one saved it first.
      if (!(
        error instanceof ParameterConfigurationError &&
        error.code === 'CONFIGURATION_CONFLICT'
      ))
        throw error;
    }
  }
}
