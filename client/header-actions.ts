import {
  defineHeaderActionOverrides,
  defineHeaderActions,
  type AppClientHeaderActionDefinition,
  type AppClientHeaderActionOverride,
} from '@nocobase/app-client/plugins';
import { DemoModeMenu } from '@nocobase/app-plugin-demo-mode/client/menu';

import { AgentChatButton } from './layouts/agent-chat.js';

/**
 * The application's own buttons in the header, left of the account menu, beside those its plugins register. Each is
 * `{ name, order, component, auth?, badge? }`; lower `order` goes further left.
 *
 * Application change (ITAM): a Demo Mode deployment says so, with its accounts to switch to (2026-10-25); then the
 * assistant's ✨ (2026-10-16, after NocoCRM's), which opens Asset Steward's panel where it was left and closes it
 * again. Both stay beside the account menu on a phone. No 通知 bell (2026-10-17): notices are read in 收件箱, whose
 * menu entry counts the unread, so the in-app plugin's own button is off (`client/plugins.ts`).
 */
export const headerActions: readonly AppClientHeaderActionDefinition[] =
  defineHeaderActions([
    {
      name: 'itam-demo-mode',
      order: 10,
      placement: 'beforeAccount',
      component: DemoModeMenu,
    },
    {
      name: 'itam-assistant',
      order: 20,
      placement: 'beforeAccount',
      component: AgentChatButton,
    },
  ]);

/**
 * Hides or replaces a button someone registered, by its name: `{ name: 'inbox', hidden: true }`, or
 * `{ name: 'inbox', component: MyInboxButton }`.
 */
export const headerActionOverrides: readonly AppClientHeaderActionOverride[] =
  defineHeaderActionOverrides([]);
