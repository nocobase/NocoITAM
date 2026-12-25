import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import {
  createAppDatabaseManager,
  runAppDatabaseTasks,
  type AppDatabaseConfig,
} from '@nocobase/app-server/database';
import { resolveStandaloneAppRuntime } from '@nocobase/app-server/node';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceContainer } from '@nocobase/service-provider';

// The application first (2026-10-28): entered through the demo module, the
// providers' index was reached while ItamProvider was still initializing.
import { createApp } from '../server/app.js';
import appRuntime from '../server/runtime.js';
import { SAMPLE_ACCOUNTS } from '../server/providers/itam/demo.js';
import ItamProvider, {
  demoServiceToken,
} from '../server/providers/itam/index.js';

/**
 * Development only: wipe ITAM data and re-run the seeds.
 *
 * Deletes every ITAM table, every approval, every conversation with an agent,
 * every inbox notice and the ITAM seed history, then runs the seeds again so edited seed
 * files take effect. The AI setup, the MDM connections (`KEPT_TABLES`), users,
 * sessions and permission sets stay. `--demo` generates the demo data
 * afterwards as the first user.
 *
 *   pnpm --silent data:reset [--demo]
 *
 * A script rather than a `pnpm nocobase app …` command: since
 * `@nocobase/app-cli` 1.0 every application command ships in the deployment's
 * `dist/cli`, and a command that wipes the database has no business there.
 */

/**
 * Every ITAM-owned table, children before parents. Users, sessions,
 * permission sets and the other plugins' tables are not touched, so the
 * developer stays signed in with the same roles.
 */
export const ITAM_TABLES = [
  // What the record lifecycles kept of each record: their log, the effects
  // they ran and the parameters each record was created under.
  'lifecycleEffectRuns',
  'lifecycleTransitions',
  'lifecycleParameterUsages',
  'lifecycleParameterSnapshots',
  // The approver ranges, which may name a sample account deleted below. The
  // next start saves the default range again (`startApproverRange`), under a
  // request id of its own: these four go together, or it finds the old
  // request and saves nothing.
  'lifecycleParameterRequests',
  'lifecycleParameterSelections',
  'lifecycleParameterVersions',
  'lifecycleParameterHeads',
  // Answers kept for retried submissions; they name records wiped here.
  'mutationReceipts',
  // Work agents' runs and the plans Asset Steward and they proposed (2026-10-17).
  'itamAgentRuns',
  'itamPlanSteps',
  'itamPlans',
  // Device sync (2026-10-14, 2026-10-15).
  'deviceSyncDismissals',
  'deviceSyncExemptions',
  'managedDevices',
  'deviceSyncRuns',
  'onboardingRuns',
  'receiptRuns',
  'reminders',
  'demoRecords',
  'attachmentLinks',
  'itamFiles',
  'changeLogs',
  'historyEvents',
  'allocations',
  'approvals',
  'disposalDevices',
  'disposals',
  'auditItems',
  'auditTasks',
  'repairs',
  'purchaseReceipts',
  'purchaseOrderLines',
  'purchaseOrders',
  'entitlementSeats',
  'entitlements',
  'stockMovements',
  'stockHoldings',
  'stockItems',
  'devices',
  // Seeded with the departments and models they name, and edited since.
  'onboardingKits',
  'people',
  'departments',
  'locations',
  'softwareProducts',
  'models',
  'manufacturers',
  'vendors',
  'categories',
  'numberSequences',
] as const;

/**
 * ITAM's tables a reset leaves alone, which a new table must join when it is
 * not wiped above (tests/logic/data-reset.test.ts): what an administrator or
 * the installation set up, not business data.
 */
export const KEPT_TABLES = [
  // Wiped but for the rows below.
  'itamSettings',
  // 设置 → MDM's connections, with a client secret nobody can read back.
  'deviceSyncConnections',
  // Command-line sign-ins, which belong to the users kept.
  'deviceCode',
  // How an upgrade rewrote the stored grants, for its `down`.
  'itamResourceGrantJournal',
] as const;

/**
 * The Approvals plugin's documents and what hangs on them, children first.
 * The flows, their versions and settings stay.
 */
export const APPROVAL_DOCUMENT_TABLES = [
  'approvalFlowEffectRuns',
  'approvalFlowTransitions',
  'approvalFlowEvents',
  'approvalFlowRequests',
  'approvalFlowTasks',
  'approvalFlowNodeRuns',
  'approvalFlowRuns',
  'approvalFlowAttachments',
  'approvalFlowDocuments',
] as const;

/** The Agents plugin's conversations and what hangs on them, children first. */
const CONVERSATION_TABLES = [
  'agConversationLinks',
  'agConversationShares',
  'agChatAttachments',
  'agConversationMessages',
  'agConversations',
] as const;

/**
 * `itamSettings` rows that stay: the markers of what ITAM created in the
 * Agents plugin (Asset Steward, the work agents, the skills). The plugin's own
 * tables are not wiped, so without its marker the next start would create
 * a second Asset Steward beside the first, as a development database once did
 * (2026-10-17). Every other settings row is wiped
 * as before, but for the ones below.
 */
const KEPT_SETTINGS_PREFIX = 'agents-';

/**
 * The AI setup stays with the plugin's model services it names (2026-12-21):
 * Asset Steward's models, the work agents' and their switches, and the AI
 * page's. Wiped, it had to be set up again after every reset.
 */
const KEPT_SETTINGS = [
  'ai',
  'ai-assistant',
  'ai-work-agents',
  'agent-switches',
] as const;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { demo: { type: 'boolean', default: false } },
  });
  const demo = values.demo;
  const runtime = await resolveStandaloneAppRuntime(appRuntime, {
    rootDir: path.resolve(import.meta.dirname, '..'),
  });
  // Since template beta.43 the configuration is read by namespace and the
  // task runner takes the application's plan (paths, contributions and
  // container), the way `pnpm db:apply` assembles it.
  const app = createApp(runtime);
  await resetData(app, demo);
}

export async function resetData(
  app: ReturnType<typeof createApp>,
  demo: boolean,
) {
  const config = app.config.get<AppDatabaseConfig>('database');
  if (!config) return fail('No database is configured.');
  const database = createAppDatabaseManager(config, app.paths);
  if (!database) return fail('No database is configured.');

  try {
    // Capture proven ownership before the wipe removes demoRecords.
    const accounts = await database
      .query()
      .selectFrom('demoRecords' as never)
      .select(['recordId as id' as never])
      .where('collection' as never, '=', SAMPLE_ACCOUNTS)
      .execute<{ id: string }>();
    for (const table of ITAM_TABLES)
      await database.query().deleteFrom(table).allowAllRows().execute();
    // A document names its record by number, and the numbers start over
    // (2026-12-25): one left behind would belong to a new order or disposal.
    for (const table of APPROVAL_DOCUMENT_TABLES)
      await database
        .query()
        .deleteFrom(table as never)
        .allowAllRows()
        .execute();
    await database
      .query()
      .deleteFrom('itamSettings')
      .where('key', 'not like', `${KEPT_SETTINGS_PREFIX}%`)
      .where('key', 'not in', KEPT_SETTINGS)
      .execute();
    await database
      .query()
      .deleteFrom('__nocobase_seeds' as never)
      .where('packageName' as never, '=', 'itam')
      .execute();
    // Every conversation goes, whoever held it (2026-12-21): its answers
    // speak of records wiped above, and the demo writes the first
    // administrator's again, so theirs piled up with each reset.
    for (const table of CONVERSATION_TABLES)
      await database
        .query()
        .deleteFrom(table as never)
        .allowAllRows()
        .execute();
    // The inbox too (2026-12-21): its notices open records wiped above.
    await database
      .query()
      .deleteFrom('notificationInAppItems' as never)
      .allowAllRows()
      .execute();
    for (const table of ['session', 'account'] as const)
      for (const { id } of accounts)
        await database
          .query()
          .deleteFrom(table as never)
          .where('userId' as never, '=', id)
          .execute();
    for (const { id } of accounts) {
      // The Agents plugin's chat preference was the demo account's.
      await database
        .query()
        .deleteFrom('agChatPreferences' as never)
        .where('userId' as never, '=', id)
        .execute();
      await database
        .query()
        .deleteFrom('authorizationPermissionSetAssignments' as never)
        .where('subjectId' as never, '=', id)
        .execute();
      await database
        .query()
        .deleteFrom('user' as never)
        .where('id' as never, '=', id)
        .execute();
    }
    // The three seeded Permission Sets go too. The seed writes a set only
    // when it is absent, so editing a grant in it has no effect on a
    // database that already ran it — which is the whole point of this
    // command. Assignments name a set by key and survive the rewrite.
    // (`reconcile-grants.ts` is the other path, for a real upgrade, where
    // an administrator's own edits have to be kept.) The Employee set is no
    // longer seeded (2026-10-05) and is listed only so an older database
    // loses it here too.
    const sets = ['itam-employee', 'itam-it-support', 'itam-asset-manager'];
    await database
      .query()
      .deleteFrom('authorizationPermissionSets' as never)
      .where('key' as never, 'in', sets as never)
      .execute();
    console.log(
      `Wiped ${ITAM_TABLES.length} ITAM tables, every approval, conversation and notice, the settings but the AI and MDM setup, the seed history, ${accounts.length} demo accounts and ${sets.length} permission sets.`,
    );
  } finally {
    await database.destroy();
  }

  const seeded = await runAppDatabaseTasks(config, {
    kind: 'seeds',
    paths: app.paths,
    runtimeConfig: app.config,
    container: app.container,
    contributions: app.databaseTaskContributions,
  });
  for (const entry of seeded.results)
    console.log(
      `[${entry.connection}] seeds: ${entry.status}${entry.error ? `: ${entry.error}` : ''} (${entry.executed?.length ?? 0} executed)`,
    );
  if (!seeded.ok) return fail('Seeding failed.');
  if (!demo) return;
  console.log('Generating demo data…');

  // The demo runs through the services, so a container with the same
  // doubles the tests use stands in for the running application.
  const demoDatabase = createAppDatabaseManager(config, app.paths);
  if (!demoDatabase) return fail('No database is configured.');
  try {
    const actor = await demoDatabase
      .query()
      .selectFrom('user' as never)
      .select(['id' as never])
      .orderBy('createdAt' as never)
      .executeTakeFirst<{ id: string }>();
    if (!actor) return fail('Sign up a user first; the demo needs an actor.');
    const container = new ServiceContainer();
    container.instance(databaseManagerToken, demoDatabase);
    container.instance(notificationServiceToken, {
      send: async (input: { idempotencyKey: string }) => ({
        notificationId: '0',
        idempotencyKey: input.idempotencyKey,
        deduplicated: false,
        status: 'completed',
        deliveries: [],
      }),
    } as never);
    const pass = async (_context: unknown, next: () => Promise<void>) => next();
    container.instance(authenticationToken, {
      required: () => pass,
      optional: () => pass,
    } as never);
    container.instance(authorizationToken, {
      middleware: () => pass,
      guard: () => pass,
      // With retained users, otherUser looks for an approver before
      // falling back to any colleague. This container has no roles.
      permissionSets: {
        list: async () => [],
        listAssignments: async () => [],
      },
      for: () => ({
        identity: { principal: { type: 'user', id: actor.id }, subjects: [] },
        authorize: async () => ({ effect: 'allow', reasons: [] }),
        can: async () => true,
      }),
    } as never);
    // The demo writes its texts in the configured default locale.
    new ItamProvider({
      container,
      config: app.config,
    } as never).register();
    const summary = await container
      .resolve(demoServiceToken)
      .generate(actor.id);
    console.log(`Demo data generated: ${JSON.stringify(summary.counts)}`);
    // Sign-ins need the authentication and users plugins, which this bare
    // container does not assemble, so this command generates the records
    // without them. Generating from the running application (设置 →
    // 演示数据) creates the demo accounts as well.
    console.log(
      'No demo sign-ins were created: generate the demo from the running application for those.',
    );
  } finally {
    await demoDatabase.destroy();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
