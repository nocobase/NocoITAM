// A row's Reset password and Delete on the prepared Users page
// (user-extras.tsx says what ITAM adds there and why).
import { useSubmission, useToaster } from '@nocobase/app-client';
import type { ManagedUser } from '@nocobase/app-plugin-users/client/user-client';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { PASSWORD_PARAM, useListLink } from './dialog-param.js';
import type { RowAction } from '#components/row-actions';
import { useUserPermission } from '../hooks.js';
import { ConfirmAction } from '../shared.js';
import { errorReason, useAdminText } from '../common/hooks.js';
import { useUsersClient } from './data.js';

/**
 * What a refused deletion says, by the reason the server gave: deleting
 * oneself, an account ITAM still names as somebody who has to act, one
 * whose person still holds assets (server/providers/itam/user-deletion.ts),
 * the last holder of the administrator role. Anything else is a plain failure.
 */
const DELETE_FAILURES: Readonly<Record<string, string>> = {
  SELF_DELETE_NOT_ALLOWED: 'users.errors.self',
  USER_HOLDS_RECORDS: 'users.errors.holdsRecords',
  USER_PERSON_HOLDS_ASSETS: 'users.errors.personHoldsAssets',
  LAST_ASSIGNMENT: 'users.errors.lastAdministrator',
};

/**
 * A row's Reset password and Delete, items of the row's "⋮" menu after the
 * page's own (Disable, Revoke sessions; template 1.0.0-beta.99): `actions`
 * the items, Delete last as a destructive one, `dialogs` what they open.
 * Deleting oneself the server refuses, and the dialog says so.
 */
export function useUserExtras(
  user: ManagedUser,
  reload: () => void,
): {
  readonly actions: readonly (RowAction | false)[];
  readonly dialogs: ReactNode;
} {
  const { text } = useAdminText();
  const link = useListLink();
  const client = useUsersClient();
  const toaster = useToaster();
  const canReset = useUserPermission('reset-password', user.id);
  const canDelete = useUserPermission('delete', user.id);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const removal = useSubmission();
  const [error, setError] = useState<string>();
  const remove = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      // Operation key: the Users plugin's delete joins the receipt transaction (template beta.84).
      const done = await removal.run({ id: user.id }, async (key) => {
        await client.remove(user.id, key);
        return true;
      });
      if (!done) return;
      toaster.show({
        type: 'success',
        title: text('users.toasts.deleted', { name: user.name }),
      });
      setDeleting(false);
      reload();
    } catch (caught) {
      // Each refusal by its own reason: a bare 400 also answers for a
      // deletion the server cannot do at all, which is not about records.
      setError(
        text(DELETE_FAILURES[errorReason(caught) ?? ''] ?? 'common.failed'),
      );
    } finally {
      setBusy(false);
    }
  };
  const actions: readonly (RowAction | false)[] = [
    canReset && {
      key: 'password',
      label: text('users.actions.password'),
      render: <Link to={link(PASSWORD_PARAM, user.id)} />,
    },
    canDelete && {
      key: 'delete',
      label: text('users.actions.delete'),
      destructive: true,
      onClick: () => {
        setError(undefined);
        setDeleting(true);
      },
    },
  ];
  const dialogs = canDelete && (
    <ConfirmAction
      open={deleting}
      title={text('users.confirm.deleteTitle', { name: user.name })}
      description={text('users.confirm.deleteBody')}
      confirmLabel={text('users.actions.delete')}
      error={error}
      busy={busy}
      onCancel={() => setDeleting(false)}
      onConfirm={() => void remove()}
    />
  );
  return { actions, dialogs };
}
