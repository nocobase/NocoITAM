import {
  defineClientRouteComponentOverrides,
  type AppClientRouteComponentLoader,
  type AppClientRouteComponentOverrideDefinition,
} from '@nocobase/app-client/plugins';
import {
  modelsRoute,
  skillsRoute,
  usageRoute,
} from '@nocobase/app-plugin-agents/client/routes';

/**
 * ITAM's hand-written page overrides (template 2.0, after NocoCRM's), passed
 * to the runtime beside the generated ones (`client/overrides/index.ts`):
 *
 * - The Agents plugin's System settings › AI pages, drawn in ITAM's look
 *   (components/itam/plugin-page.tsx), each the plugin's own component
 *   wrapped; they were routes of ITAM's own AI menu until this upgrade. The
 *   Agent and Runtimes pages are left out (`excludedRouteIds` in
 *   runtime.ts): ITAM's Agents page keeps the Chat Agents, and ITAM
 *   connects no runner.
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
  ]);

export default routeComponentOverrides;
