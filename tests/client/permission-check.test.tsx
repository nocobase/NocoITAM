// The permission check page as this application ejects it
// (client/overrides/@nocobase/app-plugin-authorization/settings/permission-check.tsx): it lists the pages a user
// opens and the data tables they read beside the business operations, and the fields a field-limited read reaches.
import { apiClientToken } from '@nocobase/app-client';
import type { AppClientRegisteredRoute } from '@nocobase/app-client/plugins';
import {
  AuthorizationClient,
  authorizationClientToken,
  authorizationSettingsToken,
  type AuthorizationDecision,
} from '@nocobase/app-plugin-authorization/client';
import {
  AuthorizationSettings,
  PERMISSION_CHECK_TAB,
} from '@nocobase/app-plugin-authorization/client/settings';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import PermissionCheckPage from '../../client/overrides/@nocobase/app-plugin-authorization/settings/permission-check.js';
import enUS from '../../client/locales/en-US.js';
import packageMetadata from '../../package.json' with { type: 'json' };

const READER = 'reader-1';
const DEVICE_FIELDS = ['id', 'name', 'deviceNo'];

const route = (name: string, title: string, page?: string) =>
  ({
    name,
    path: `/${name}`,
    source: 'application',
    packageName: packageMetadata.name,
    componentLoader: () => Promise.resolve({ default: () => null }),
    navigation: { title },
    ...(page
      ? { authz: { resource: { type: 'page', id: page }, action: 'access' } }
      : {}),
  }) as unknown as AppClientRegisteredRoute;

// Two pages behind a page grant and one without: only the first two are page access.
const routes = [
  route('devices', 'Devices page', 'devices'),
  route('reports', 'Reports page', 'reports'),
  route('home', 'Home page'),
];

// The inspector's catalogue as the server gives it: the page subsection empty for the client to fill, one
// business operation and one data table with four fields.
const catalog = {
  sections: [
    {
      name: 'pages',
      title: 'Pages',
      order: 0,
      subsections: [
        {
          name: 'pages.page',
          title: 'Pages',
          recordType: {
            type: 'page',
            actions: [{ name: 'access', title: 'Open' }],
          },
          resources: [],
        },
      ],
    },
    {
      name: 'business',
      title: 'Business operations',
      order: 1,
      subsections: [
        {
          name: 'itam',
          title: 'ITAM',
          resources: [
            {
              type: 'composite',
              id: 'itam.devices',
              title: 'Device operations',
              actions: [{ name: 'export', title: 'Export' }],
            },
          ],
        },
      ],
    },
  ],
  subjectTypes: [],
  recordAccess: [],
  collections: [
    {
      name: 'main.devices',
      title: 'Device table',
      fields: [...DEVICE_FIELDS, 'purchasePrice'],
    },
  ],
};

const permit: AuthorizationDecision = { effect: 'permit', reasons: [] };
const deny: AuthorizationDecision = { effect: 'deny', reasons: [] };
// What the inspector answers for a role whose read grant lists three of the table's fields.
const limitedRead: AuthorizationDecision = {
  effect: 'conditional',
  conditions: {
    type: 'database',
    collection: 'main.devices',
    action: 'read',
    scope: true,
    fields: DEVICE_FIELDS,
    allFields: false,
  },
  reasons: [],
};

function decide(resource: { type: string; id: string }, action: string) {
  if (resource.type === 'page')
    return resource.id === 'devices' && action === 'access' ? permit : deny;
  if (resource.type === 'database.collection')
    return resource.id === 'main.devices' && action === 'read'
      ? limitedRead
      : deny;
  return resource.id === 'itam.devices' && action === 'export' ? permit : deny;
}

const api = vi.fn(({ method, path, json }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (method === 'GET' && path === 'authorization/inspector/options')
    return { data: catalog };
  if (
    method === 'POST' &&
    path === 'authorization/inspector/subjects/user/resolve'
  )
    return { data: [{ id: READER, title: 'Basic reader' }] };
  if (method === 'GET' && path === 'authorization/inspector/configuredAccess')
    return { data: { unrestricted: false, sets: [] } };
  if (method === 'POST' && path === 'authorization/inspector/batchDecide') {
    const { checks } = json as {
      checks: { resource: { type: string; id: string }; action: string }[];
    };
    return {
      data: checks.map((check) => ({
        ...check,
        decision: decide(check.resource, check.action),
      })),
    };
  }
  if (method === 'POST' && path === 'authorization/inspector/decide') {
    const input = json as {
      resource: { type: string; id: string };
      action: string;
    };
    return { data: decide(input.resource, input.action) };
  }
  // The data rule plugins are not installed here.
  return new Response(null, { status: 404 });
});

async function renderAt(search: string) {
  return renderWithApp(<PermissionCheckPage />, {
    route: `/settings/permission-check?${search}`,
    namespace: '@nocobase/app-plugin-authorization',
    application: { namespace: packageMetadata.name, resources: enUS },
    // The plugin's own copy is not loaded without the plugin; its keys render as themselves.
    strictTranslations: false,
    fetch: answerApi(api),
    // These services replace the authorization plugin for this focused page test.
    services: (app) => {
      app.container.singleton(
        authorizationClientToken,
        (resolver) => new AuthorizationClient(resolver.resolve(apiClientToken)),
      );
      app.container.singleton(authorizationSettingsToken, () => {
        const settings = new AuthorizationSettings({
          pageCatalog: () => ({ routes, navigation: [], settings: [] }),
        });
        settings.pageTabs.add({
          key: PERMISSION_CHECK_TAB,
          title: 'Permission check',
          order: 30,
          path: '/permission-check',
          authz: 'unrestricted',
        });
        return settings;
      });
    },
  });
}

describe('permission check', () => {
  it('lists the pages a user opens and the tables they read beside the operations', async () => {
    await renderAt(`user=${READER}`);

    await screen.findByText('Devices page');
    const rows = within(
      document.querySelector('[data-slot="allowed-list"]') as HTMLElement,
    ).getAllByRole('listitem');
    const titles = rows
      .filter((row) => row.parentElement?.dataset.slot === 'allowed-list')
      .map((row) => row.querySelector('.font-medium')?.textContent);
    // The page the user opens, the operation, and the table; not the page they may not open.
    expect(titles).toEqual([
      'Devices page',
      'Device operations',
      'Device table',
    ]);

    // The table's read is limited to three of its four fields, which it lists.
    const fields = screen.getByRole('button', { name: /3 of 4 fields/ });
    await userEvent.click(fields);
    const listed = await waitFor(() => {
      const found = document.querySelector(
        '[data-slot="permission-field-list"]',
      );
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(
      within(listed)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(DEVICE_FIELDS);
  });

  it('checks page access and a table read one at a time', async () => {
    await renderAt(
      `user=${READER}&mode=check&resource=${encodeURIComponent('page:reports')}&action=access`,
    );
    const verdict = await waitFor(() => {
      const found = document.querySelector('[data-slot="permission-verdict"]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(verdict.dataset.effect).toBe('deny');
    expect(
      api.mock.calls.some(
        ([call]) =>
          call.path === 'authorization/inspector/decide' &&
          JSON.stringify(call.json).includes('"id":"reports"'),
      ),
    ).toBe(true);
  });

  it('shows the fields a table read reaches in Check one', async () => {
    await renderAt(
      `user=${READER}&mode=check&resource=${encodeURIComponent('database.collection:main.devices')}&action=read`,
    );
    const fields = await waitFor(() => {
      const found = document.querySelector(
        '[data-slot="permission-verdict-fields"]',
      );
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(fields).toHaveTextContent('3 of 4 fields');
    expect(fields).toHaveTextContent('deviceNo');
    expect(fields).not.toHaveTextContent('purchasePrice');
  });
});
