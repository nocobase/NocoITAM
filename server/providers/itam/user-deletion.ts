import type { PermissionSetsApi } from '@nocobase/authorization/permission-sets';
import {
  UserRoleScopeError,
  type UserRoleScope,
  type UserRoleScopeRegistry,
} from '@nocobase/app-plugin-users/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';

import type { Row } from './collection-query.js';
import { addDays, today } from './dates.js';
import { OWNED_BY_USER } from './recovery.js';

/**
 * Deleting an account on the Users page (2026-12-17).
 *
 * The users plugin deletes an account only when a role scope implements
 * both `assertCanDelete` and `onDelete`, and until then refuses every
 * deletion with `USER_DELETION_NOT_CONFIGURED`, which the page showed as
 * "still answers for records" whatever the account held. The scope this
 * application assigns roles through is the plugin's own (`app`, the
 * permission sets), so ITAM adds the two hooks to that scope rather than
 * registering a second one, which the user form would show as another role
 * picker.
 *
 * An account may go when nothing in ITAM still names it as somebody who has
 * to act: the 负责人 of an asset or of a record still open, the 入职负责人
 * of a joiner, or an approver a pending request waits on — refused with
 * `USER_HOLDS_RECORDS` — and when the person it signs in as, if any, holds
 * nothing — refused with `USER_PERSON_HOLDS_ASSETS`. Anything else naming
 * it — who created a record, who did something in its history, who decided
 * an approval, the 负责人 of a document long closed — is a fact about the
 * past (the authentication
 * plugin's delete is a soft delete, so the row stays). The page says what
 * to hand over or take back, or to disable the account instead.
 *
 * Deleting it unlinks the person it signed in as, who stays in the
 * register, and revokes its permission sets, in the same transaction, so
 * the pickers that list who holds an ITAM operation no longer offer it.
 */

export const USER_HOLDS_RECORDS = 'USER_HOLDS_RECORDS';
export const USER_PERSON_HOLDS_ASSETS = 'USER_PERSON_HOLDS_ASSETS';

export interface DeletionBlocker {
  /** The refusal's reason, which the page words. */
  readonly reason: typeof USER_HOLDS_RECORDS | typeof USER_PERSON_HOLDS_ASSETS;
  /** What was found first, for the server's own message. */
  readonly kind: string;
}

/**
 * The first thing that keeps an account from being deleted, or null when it
 * may go; it stops at the first, so a refusal reads no more than it needs.
 *
 * Records the account answers for are offboarding's (`OWNED_BY_USER`), with
 * the same notion of still open, and a pending approval that names it. A
 * person in the register linked to it is identity, not a duty (2026-12-17):
 * the account goes and the person stays, unlinked, unless that person still
 * holds a device, stock or a seat — what offboarding would have to take
 * back, which deleting the sign-in must not hide.
 */
export async function deletionBlocker(
  connection: DatabaseConnection,
  userId: string,
): Promise<DeletionBlocker | null> {
  const records = (kind: string): DeletionBlocker => ({
    reason: USER_HOLDS_RECORDS,
    kind,
  });
  for (const entry of OWNED_BY_USER) {
    let query = connection.query
      .selectFrom(entry.collection)
      .select(['id'])
      .where(entry.field, '=', userId);
    if (entry.open)
      query = query.where(entry.open.column, 'in', [...entry.open.values]);
    if (entry.since)
      query = query.where(
        entry.since.column,
        '>=',
        addDays(today(), -entry.since.days),
      );
    if (await query.executeTakeFirst<Row>()) return records(entry.collection);
  }
  const person = await connection.query
    .selectFrom('people')
    .select(['id'])
    .where('userId', '=', userId)
    .executeTakeFirst<Row>();
  if (person) {
    const kind = await personHolding(connection, String(person.id));
    if (kind) return { reason: USER_PERSON_HOLDS_ASSETS, kind };
  }
  // An approver a pending request waits on. The approver list is JSON, read
  // here rather than matched in SQL so SQLite and PostgreSQL answer alike;
  // it is read last, only when nothing else refused, and a page at a time.
  for (let offset = 0; ; offset += PAGE) {
    const pending = await connection.query
      .selectFrom('approvals')
      .select(['approverIds'])
      .where('status', '=', 'pending')
      .orderBy('id')
      .limit(PAGE)
      .offset(offset)
      .execute<Row>();
    if (pending.some((row) => approverIdsOf(row.approverIds).includes(userId)))
      return records('approvals');
    if (pending.length < PAGE) return null;
  }
}

const PAGE = 500;

/** What a person still holds, as the 归属 tab lists it, or null. */
async function personHolding(
  connection: DatabaseConnection,
  personId: string,
): Promise<string | null> {
  const device = await connection.query
    .selectFrom('devices')
    .select(['id'])
    .where('assigneeType', '=', 'person')
    .where('assigneeId', '=', personId)
    .executeTakeFirst<Row>();
  if (device) return 'devices';
  const stock = await connection.query
    .selectFrom('stockHoldings')
    .select(['id'])
    .where('holderType', '=', 'person')
    .where('holderId', '=', personId)
    .where('quantity', '>', 0)
    .executeTakeFirst<Row>();
  if (stock) return 'stockHoldings';
  const seat = await connection.query
    .selectFrom('entitlementSeats')
    .select(['id'])
    .where('holderType', '=', 'person')
    .where('holderId', '=', personId)
    .where('releasedAt', 'is', null)
    .executeTakeFirst<Row>();
  return seat ? 'entitlementSeats' : null;
}

function approverIdsOf(value: unknown): readonly unknown[] {
  // Rows written before the query layer encoded JSON itself hold a string.
  const decoded =
    typeof value === 'string' ? (JSON.parse(value) as unknown) : value;
  return Array.isArray(decoded) ? decoded : [];
}

/**
 * Adds the deletion hooks to the users plugin's `app` role scope. Returns
 * what takes them off again, or nothing when that scope is not registered
 * (the users plugin without the authorization plugin, or configured not to
 * offer permission sets): then deletion stays refused, as the plugin does.
 */
export function installUserDeletion(
  registry: UserRoleScopeRegistry,
  permissionSets: PermissionSetsApi,
): (() => void) | undefined {
  const scope = registry.get('app');
  if (!scope || scope.onDelete) return undefined;
  // The plugin's own check, since template 3.0.0-beta.11: nobody deletes an
  // account holding roles they could not assign. It comes first.
  const previous = scope.assertCanDelete?.bind(scope);
  const assertCanDelete: NonNullable<UserRoleScope['assertCanDelete']> = async (
    userId,
    actorId,
    connection,
  ) => {
    await previous?.(userId, actorId, connection);
    const blocker = await deletionBlocker(connection, userId);
    if (blocker)
      throw new UserRoleScopeError(
        blocker.reason,
        blocker.reason === USER_HOLDS_RECORDS
          ? `This user still answers for ITAM records (${blocker.kind}); hand them over or disable the account instead.`
          : `The person linked to this user still holds ITAM assets (${blocker.kind}); take them back or disable the account instead.`,
        409,
      );
  };
  const onDelete: NonNullable<UserRoleScope['onDelete']> = async (
    userId,
    connection,
  ) => {
    // The person record stays, no longer naming an account nobody can open.
    await connection.query
      .updateTable('people')
      .set({ userId: null, updatedAt: new Date() })
      .where('userId', '=', userId)
      .execute();
    const sets = permissionSets.withTransaction(connection);
    await sets.replaceSubjectAssignments({
      subject: { type: 'user', id: userId },
      managedPermissionSets: (await sets.list()).map(({ key }) => key),
      permissionSets: [],
    });
  };
  // The plugin's scope is a plain object it keeps no other reference to the
  // hooks of; it reads them on every deletion and every `user/delete` check.
  Object.assign(scope, { assertCanDelete, onDelete });
  return () => {
    if (scope.assertCanDelete === assertCanDelete) {
      if (previous) Object.assign(scope, { assertCanDelete: previous });
      else delete scope.assertCanDelete;
    }
    if (scope.onDelete === onDelete) delete scope.onDelete;
  };
}
