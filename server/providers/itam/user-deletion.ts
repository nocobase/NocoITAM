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
 * of a joiner, an approver a pending request waits on, or the sign-in of a
 * person in the register. Anything else naming it — who created a record,
 * who did something in its history, who decided an approval, the 负责人 of
 * a document long closed — is a fact about the past (the authentication
 * plugin's delete is a soft delete, so the row stays). An account that
 * still answers for something is refused with `USER_HOLDS_RECORDS`; the
 * page says to hand those over or to disable it.
 *
 * Deleting it revokes its permission sets in the same transaction, so the
 * pickers that list who holds an ITAM operation no longer offer it.
 */

export const USER_HOLDS_RECORDS = 'USER_HOLDS_RECORDS';

/**
 * What an account still answers for, by collection; empty when it may go.
 * The records are offboarding's (`OWNED_BY_USER`), with the same notion of
 * still open, so an account may be deleted exactly when a leaver signing in
 * with it would have nothing left to hand over.
 */
export async function userResponsibilities(
  connection: DatabaseConnection,
  userId: string,
): Promise<readonly string[]> {
  const held = new Set<string>();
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
    if (await query.executeTakeFirst<Row>()) held.add(entry.collection);
  }
  // The sign-in of a person in the register: deleting it would leave the
  // person naming an account nobody can open.
  const person = await connection.query
    .selectFrom('people')
    .select(['id'])
    .where('userId', '=', userId)
    .executeTakeFirst<Row>();
  if (person) held.add('personSignIn');
  // An approver a pending request waits on. Few are pending at a time; the
  // approver list is JSON, read here rather than matched in SQL so SQLite and
  // PostgreSQL answer alike.
  const pending = await connection.query
    .selectFrom('approvals')
    .select(['approverIds'])
    .where('status', '=', 'pending')
    .execute<Row>();
  if (pending.some((row) => approverIdsOf(row.approverIds).includes(userId)))
    held.add('approvals');
  return [...held];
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
  if (!scope || scope.assertCanDelete || scope.onDelete) return undefined;
  const assertCanDelete: NonNullable<UserRoleScope['assertCanDelete']> = async (
    userId,
    _actorId,
    connection,
  ) => {
    const held = await userResponsibilities(connection, userId);
    if (held.length > 0)
      throw new UserRoleScopeError(
        USER_HOLDS_RECORDS,
        `This user still answers for ITAM records (${held.join(', ')}); hand them over or disable the account instead.`,
        409,
      );
  };
  const onDelete: NonNullable<UserRoleScope['onDelete']> = async (
    userId,
    connection,
  ) => {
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
    if (scope.assertCanDelete === assertCanDelete) delete scope.assertCanDelete;
    if (scope.onDelete === onDelete) delete scope.onDelete;
  };
}
