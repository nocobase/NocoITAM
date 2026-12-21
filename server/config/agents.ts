import { defineAgentsConfig } from '@nocobase/app-plugin-agents/server';

/**
 * The Agents plugin's section (template 1.0.0-beta.64). Agents call ITAM
 * through its command line, named `itam` here rather than after the
 * application's mount path, so the commands they run, the skill that
 * explains them (server/providers/itam-agents/skill.ts) and their help read
 * alike.
 */
const agents = defineAgentsConfig({
  // Runners install the command line from the application itself.
  cli: { name: 'itam', package: { kind: 'served' } },
  app: { id: 'nocoitam', name: 'NocoITAM' },
});

export default agents;
