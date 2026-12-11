import {
  defineClientRouteComponentOverrides,
  type AppClientRouteComponentLoader,
  type AppClientRouteComponentOverrideDefinition,
} from '@nocobase/app-client/plugins';
import {
  agentsRoute,
  modelsRoute,
  skillsRoute,
  usageRoute,
} from '@nocobase/app-plugin-agents/client/routes';
import { USERS_ROUTE_ID } from '@nocobase/app-plugin-users/client';

/**
 * ITAM's hand-written page overrides (template 2.0, after NocoCRM's), passed
 * to the runtime beside the generated ones (`client/overrides/index.ts`):
 *
 * - The Agents plugin's System settings › AI pages, drawn in ITAM's look
 *   (components/itam/plugin-page.tsx), each the plugin's own component
 *   wrapped; they were routes of ITAM's own AI menu until this upgrade. The
 *   Runtimes page is left out (`excludedRouteIds` in runtime.ts): ITAM
 *   connects no runner.
 * - The Users plugin's list page, replaced by ITAM's
 *   (pages/settings/users.tsx), which adds Invite, Reset password, Delete
 *   and the pending invitations.
 */
const itamStyled =
  (loader: AppClientRouteComponentLoader): AppClientRouteComponentLoader =>
  async () => {
    const [{ default: Page }, { withItamStyle }] = await Promise.all([
      loader(),
      import('./components/itam/plugin-page.js'),
    ]);
    return { default: withItamStyle(Page) };
  };

const agentPages = [
  ['agents', agentsRoute],
  ['models', modelsRoute],
  ['skills', skillsRoute],
  ['usage', usageRoute],
] as const;

const routeComponentOverrides: readonly AppClientRouteComponentOverrideDefinition[] =
  defineClientRouteComponentOverrides([
    ...agentPages.map(([name, route]) => ({
      routeId: `@nocobase/app-plugin-agents:${name}`,
      componentLoader: itamStyled(route.componentLoader),
    })),
    {
      routeId: USERS_ROUTE_ID,
      componentEntry: './pages/settings/users.js',
      componentLoader: () => import('./pages/settings/users.js'),
    },
  ]);

export default routeComponentOverrides;
