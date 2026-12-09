import demoMode from '@nocobase/app-plugin-demo-mode/client';
import { createAppClientConfig } from '@nocobase/app-client';
import { answerApi, renderWithApp } from '@nocobase/app-testing/client';
import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { DemoModeMenu } from '@nocobase/app-plugin-demo-mode/client/menu';

import { headerActions } from '../../client/header-actions.js';

vi.mock('../../client/layouts/agent-chat.js', () => ({
  AgentChatButton: () => null,
}));

// The header shows the buttons registered in client/header-actions.ts
// (template 2.0.0-beta.13, 2026-12-09); the bar itself is tested in
// tests/client/header-actions.test.tsx.
it('registers the plugin account menu beside the account menu', () => {
  expect(
    headerActions.find((action) => action.name === 'itam-demo-mode'),
  ).toMatchObject({ component: DemoModeMenu, placement: 'beforeAccount' });
});

it.each([
  ['en-US', 'Demo mode · Switch account'],
  ['zh-CN', '演示模式 · 切换账户'],
])(
  'mounts the plugin account menu in the header (%s)',
  async (locale, label) => {
    await renderWithApp(<DemoModeMenu />, {
      plugins: [demoMode()],
      services: (app) => {
        Object.defineProperty(app.config, 'public', {
          value: createAppClientConfig({
            rawConfig: {},
            rawPublicConfig: { demoMode: { enabled: true } },
          }).public,
        });
      },
      route: '/devices',
      locale,
      fetch: answerApi(({ path }) => {
        if (path === 'demoMode/accounts')
          return {
            data: [
              {
                username: 'nocobase',
                name: 'Super Admin',
                role: '',
                current: true,
              },
              {
                username: 'daniel',
                name: 'Daniel Brooks',
                role: 'IT Asset Manager',
                current: false,
              },
            ],
          };
        return new Response(null, { status: 404 });
      }),
    });
    fireEvent.click(await screen.findByRole('button', { name: label }));
    expect(
      await screen.findByRole('menuitemradio', { name: 'Super Admin' }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(
      screen.getByRole('menuitemradio', { name: /Daniel Brooks/ }),
    ).toHaveTextContent('IT Asset Manager');
  },
);
