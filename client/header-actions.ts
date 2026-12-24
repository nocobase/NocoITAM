import {
  defineHeaderActionOverrides,
  defineHeaderActions,
  type AppClientHeaderActionDefinition,
  type AppClientHeaderActionOverride,
} from '@nocobase/app-client/plugins';
import { DemoModeMenu } from '@nocobase/app-plugin-demo-mode/client/menu';

import { AgentHeaderButton } from './components/itam/agent-header-button.js';

/**
 * The application's own buttons in the header, left of the account menu, beside those its plugins register. Each is
 * `{ name, order, component, auth?, badge?, placement?, visibility?, routeId? }`; lower `order` goes further left.
 * Where they appear follows `headerActionsMenu` in `client/config/header-menu.ts`.
 *
 * Application change (ITAM): a Demo Mode deployment says so, with its accounts to switch to (2026-10-25),
 * first in the header and never inside More on a phone (2026-12-24). The assistant's button is the Agents plugin's own (2026-12-21). No 通知 bell (2026-10-17): notices are read in 收件箱, whose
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
  ]);

/**
 * Hides or replaces a button someone registered, by its name: `{ name: 'inbox', hidden: true }`, or
 * `{ name: 'inbox', component: MyInboxButton }`.
 */
export const headerActionOverrides: readonly AppClientHeaderActionOverride[] =
  defineHeaderActionOverrides([
    // The Agents plugin's own button, hidden while Asset Steward is switched off (2026-12-21).
    { name: 'agent', component: AgentHeaderButton },
  ]);
