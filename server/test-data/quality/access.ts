import type { Application } from '@nocobase/app-server/application';
import {
  scopedApiKeysToken,
  systemApiKeysToken,
} from '@nocobase/app-plugin-api-keys/server';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import {
  checkRule,
  getRules,
} from '@nocobase/app-plugin-authz-default-access/server/route-kit';
import { userManagementServiceToken } from '@nocobase/app-plugin-users/server/tokens';
import { databaseManagerToken } from '@nocobase/db';

import { QUALITY_SEED, qualityMarker } from './identities.js';

/** The default access rule's key, which its page and API path take. */
export const DEFAULT_ACCESS_KEY = `quality-${QUALITY_SEED}-default-access`;
export const PERSONAL_KEY = qualityMarker('personalApiKey', 'support');
export const SYSTEM_KEY = qualityMarker('systemApiKey', 'administrator');
export const INVITEE = 'quality_invitee@example.test';

/** The records the plugins keep, by the ids they gave them. */
export interface QualityAccess {
  personalKeyId: string;
  systemKeyId: string;
  /** The system key's own account, which its page is opened by. */
  systemIdentityId: string;
  invitationId: string;
}

/** What both keys may do: no more than reading a list the owner reads. */
const permissions = {
  grants: [
    {
      resource: { type: 'resource', id: 'itam.devices' },
      actions: [
        {
          action: 'export',
          policy: { type: 'composite', scopes: { devices: 'allRecords' } },
        },
      ],
    },
  ],
};

/**
 * The access records behind the pages business data does not open: a default
 * access rule, a personal and a system API key and a pending invitation.
 * Each is made when it is missing, so the next start restores what a test
 * deleted or revoked, and keeps the others.
 *
 * The plugins make the keys' secrets and the invitation's token here, at
 * random. They are dropped at once: never returned, stored, logged or put in
 * the manifest. An administrator gets a working invitation link by resending
 * the invitation, which answers with a new one.
 */
export async function ensureAccess(
  app: Application,
  identities: Readonly<Record<string, string>>,
  stockItemId: string,
  saved?: QualityAccess,
): Promise<QualityAccess> {
  const { container } = app;
  const { administrator, manager, support } = identities;
  const query = container.resolve(databaseManagerToken).query();
  const authorization = container.resolve(authorizationToken);
  const keys = container.resolve(scopedApiKeysToken);
  const users = container.resolve(userManagementServiceToken);

  const rules = getRules(authorization);
  if (!rules) throw new Error('Quality test data needs default access rules.');
  if (!(await rules.get(DEFAULT_ACCESS_KEY)))
    await rules.create(
      checkRule(authorization, {
        key: DEFAULT_ACCESS_KEY,
        resource: { type: 'resource', id: 'itam.stockItems' },
        actions: [
          {
            action: 'issue',
            scopeKey: 'stockItems',
            selection: { type: 'records', ids: [stockItemId] },
          },
        ],
      }),
    );

  let personalKeyId = saved?.personalKeyId;
  if (
    !personalKeyId ||
    !(await query
      .selectFrom('apikey')
      .select('id')
      .where('id', '=', personalKeyId)
      .executeTakeFirst())
  )
    personalKeyId = (
      await keys.create(
        support,
        { name: PERSONAL_KEY, expiresInDays: 90, permissions },
        await keys.identityOf(support),
      )
    ).key.id;

  const systemKeys = container.resolve(systemApiKeysToken);
  let system = saved && {
    keyId: saved.systemKeyId,
    identityId: saved.systemIdentityId,
  };
  if (!system || !(await systemKeys.isSystemKey(system.identityId))) {
    const { key } = await systemKeys.create(administrator, {
      name: SYSTEM_KEY,
      ownerId: manager,
      expiresInDays: 90,
      permissions,
    });
    system = { keyId: key.id, identityId: key.identityId };
  }

  let invitationId = saved?.invitationId;
  const status =
    invitationId && (await users.getInvitation(invitationId))?.status;
  // An accepted one stays: its address is an account's now.
  if (status !== 'pending' && status !== 'accepted') {
    const [invited] = await users.invite({
      emails: [INVITEE],
      invitedBy: administrator,
      roleScopes: { app: ['member'] },
    });
    if (invited.outcome === 'invited') invitationId = invited.invitationId;
  }
  if (!invitationId)
    throw new Error('Quality test data could not invite a user.');
  return {
    personalKeyId,
    systemKeyId: system.keyId,
    systemIdentityId: system.identityId,
    invitationId,
  };
}
