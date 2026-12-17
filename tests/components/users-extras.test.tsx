// What ITAM adds to NocoBase 3's prepared Users page
// (client/pages/settings/accounts/, after NocoCRM's): the Invite button,
// Reset password and Delete in a row's "⋮" menu, each offered only to
// whoever holds the users plugin's action, and a refused deletion saying why.
import { apiClientToken } from '@nocobase/app-client';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  authorizationClientToken,
  type AuthorizationSnapshot,
} from '@nocobase/app-plugin-authorization/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';
import packageMetadata from '../../package.json' with { type: 'json' };
import enUS from '../../client/locales/en-US.js';
import UsersPage from '../../client/pages/settings/users.js';

const alice = {
  id: 'alice',
  name: 'Alice',
  email: 'alice@example.test',
  disabledAt: null,
  roleScopes: { app: ['itam-asset-manager'] },
};
const users = enUS.admin.users;

function setup(
  permissions: AuthorizationSnapshot,
  remove: () => Response | object = () => new Response(null, { status: 204 }),
) {
  const api = vi.fn(({ method, path }: ApiCall) => {
    if (path === 'authorization/permissions') return { data: permissions };
    if (path === 'users/options')
      return {
        data: {
          roleScopes: [
            {
              key: 'app',
              label: 'Roles',
              selection: 'multiple',
              requiredOnCreate: true,
              options: [
                {
                  value: 'itam-asset-manager',
                  label: 'itam-asset-manager',
                  labelI18nKey: 'users.roles.itam-asset-manager',
                  labelI18nNs: packageMetadata.name,
                },
              ],
            },
          ],
        },
      };
    if (path === 'users/invitations') return { data: [] };
    if (method === 'DELETE' && path === 'users/alice') return remove();
    if (path === 'users') return { data: [alice], meta: { total: 1 } };
    return new Response(null, { status: 404 });
  });
  const view = renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/settings/users' element={<UsersPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/settings/users',
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: enUS },
      fetch: answerApi(api),
      services: (app) => {
        app.container.instance(authenticationClientToken, {
          getSession: async () => ({ data: null }),
        });
        app.container.singleton(
          authorizationClientToken,
          (resolver) =>
            new AuthorizationClient(resolver.resolve(apiClientToken)),
        );
      },
    },
  );
  return { api, view };
}

const everything: AuthorizationSnapshot = {
  unrestricted: true,
  permissions: [],
};

it('offers inviting, a password reset and deletion to whoever may', async () => {
  setup(everything);
  expect(await screen.findByRole('link', { name: 'Alice' })).toBeVisible();
  // The role's label, not its key.
  expect(await screen.findByText('IT Asset Manager')).toBeVisible();
  expect(
    // Drawn as a button, as New user is, with the link's address: a search
    // parameter over the list since template 2.0.0-beta.13
    // (accounts/dialog-param.ts).
    (await screen.findByRole('button', { name: users.invite })).getAttribute(
      'href',
    ),
  ).toContain('/settings/users?invite=1');
  // In the row's "⋮" menu after the page's own Disable and Revoke sessions,
  // Delete last (template 1.0.0-beta.99).
  await userEvent.click(
    screen.getByRole('button', { name: 'Actions for Alice' }),
  );
  expect(
    (
      await screen.findByRole('menuitem', { name: users.actions.password })
    ).getAttribute('href'),
  ).toContain('/settings/users?password=alice');
  const items = screen.getAllByRole('menuitem').map((item) => item.textContent);
  expect(items.at(-1)).toBe(users.actions.delete);
});

it('deletes a user once confirmed, and says why when it is refused', async () => {
  const user = userEvent.setup();
  // Answered in turn: a failure that is not about records, the two
  // refusals that are, then the deletion.
  const answers = [
    'USER_DELETION_NOT_CONFIGURED',
    'USER_HOLDS_RECORDS',
    'USER_PERSON_HOLDS_ASSETS',
    undefined,
  ];
  const { api } = setup(everything, () => {
    const reason = answers.shift();
    return reason
      ? Response.json(
          {
            error: {
              code: 400,
              status: 'FAILED_PRECONDITION',
              reason,
              domain: 'users',
              message: 'The server’s own words',
            },
          },
          { status: 400 },
        )
      : new Response(null, { status: 204 });
  });
  await screen.findByRole('link', { name: 'Alice' });
  await user.click(screen.getByRole('button', { name: 'Actions for Alice' }));
  await user.click(
    await screen.findByRole('menuitem', { name: users.actions.delete }),
  );
  const dialog = await screen.findByRole('alertdialog');
  expect(
    within(dialog).getByText(
      users.confirm.deleteTitle.replace('{{name}}', 'Alice'),
    ),
  ).toBeVisible();
  const confirm = () =>
    user.click(
      within(dialog).getByRole('button', { name: users.actions.delete }),
    );
  // Not every 400 is about records.
  await confirm();
  expect(
    await within(dialog).findByText(enUS.admin.common.failed),
  ).toBeVisible();
  expect(within(dialog).queryByText(users.errors.holdsRecords)).toBeNull();
  await confirm();
  expect(
    await within(dialog).findByText(users.errors.holdsRecords),
  ).toBeVisible();
  await confirm();
  expect(
    await within(dialog).findByText(users.errors.personHoldsAssets),
  ).toBeVisible();
  await confirm();
  await waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
  );
  expect(
    api.mock.calls.filter(
      ([call]) => call.method === 'DELETE' && call.path === 'users/alice',
    ),
  ).toHaveLength(4);
});

it('offers none of them without the users plugin actions', async () => {
  setup({
    unrestricted: false,
    permissions: [
      { resource: { type: 'user', id: '*' }, action: 'read', allowed: true },
    ],
  } as unknown as AuthorizationSnapshot);
  await screen.findByText('Alice');
  expect(screen.queryByRole('button', { name: users.invite })).toBeNull();
  expect(
    screen.queryByRole('button', { name: users.actions.password }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', { name: users.actions.delete }),
  ).toBeNull();
});
