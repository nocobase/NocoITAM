import { isDemoMode } from '@nocobase/app-plugin-demo-mode/server';
import type { Application } from '@nocobase/app-server/application';
import {
  schedulerServiceToken,
  type ScheduleDefinition,
} from '@nocobase/app-plugin-scheduler/server/tokens';
import { APP_NS } from '@nocobase/i18n';
import { ServiceProvider } from '@nocobase/service-provider';

import {
  maintenanceServiceToken,
  type MaintenanceJob,
} from './itam/maintenance.js';
import { itamChangesToken } from './itam/changes.js';
import { deviceSyncServiceToken } from './itam/device-sync.js';
import { settingsServiceToken } from './itam/settings.js';

/**
 * What a task is called on 设置 → 自动化 → 定时任务: its texts under `scheduler`
 * in server/locales, which the page translates into each reader's language
 * (the deployment's language until 2026-12-22). `defineSchedule` declares
 * strings but hands them unchanged to the jobs service, which takes a key,
 * hence the cast. The jobs service's own `addJob` would register the tasks
 * in another scope, as new ones: which are paused would be lost.
 */
function labels(
  name: MaintenanceJob | 'deviceSync',
): Pick<ScheduleDefinition, 'title' | 'description'> {
  const label = (part: string) =>
    ({ key: `scheduler.${name}.${part}`, ns: APP_NS }) as unknown as string;
  return { title: label('title'), description: label('description') };
}

// Asset Steward's nightly pass over the joiners (`itam.onboarding-advice`, 02:30)
// went on 2026-10-06: Asset Steward chooses only when the 入职负责人 asks. A database
// that synchronised it keeps the definition until `scheduler sync
// --finalize` deactivates it; a firing before then finds no definition and
// runs nothing. The work agents' daily pass (`itam.agent-passes`, 02:30,
// target `app.itam.agents`) went the same way on 2026-10-17 with the agents
// it ran (离职回收, 授权续费).
const SCHEDULES: readonly {
  readonly key: string;
  readonly job: MaintenanceJob;
  readonly cron: string;
}[] = [
  { key: 'itam.mark-leavers', job: 'leavers', cron: '50 1 * * *' },
  { key: 'itam.daily-maintenance', job: 'daily', cron: '0 2 * * *' },
  { key: 'itam.monthly-depreciation', job: 'monthly', cron: '0 3 1 * *' },
];

const TARGET_TYPE = 'app.itam.maintenance';

/**
 * Device sync (2026-10-14): its own target, because a pull talks to a
 * platform over the network rather than recomputing from the register.
 * 01:30, before 人员在职状态更新 at 01:50, so a leaver is judged on that
 * night's data.
 */
const SYNC_TARGET_TYPE = 'app.itam.device-sync';
const SYNC_SCHEDULE = { key: 'itam.device-sync', cron: '30 1 * * *' };

/**
 * The ITAM maintenance jobs, scheduled through the scheduler plugin so an
 * administrator sees each execution — when it ran, whether it succeeded,
 * what it did — at 设置 → 自动化 → 定时任务, and can disable one there (replaced the
 * application's own cron and `jobRuns` table on 2026-09-28). The target runs
 * the job inside `start()`: each is a few queries, short enough for the
 * schedule worker, and re-running one repeats nothing (renewals roll only
 * passed dates, reminders and depreciation are recomputed from the data).
 *
 * The time zone is the ITAM setting read at start-up, so a changed zone
 * takes effect after a restart, when the definitions are synchronised again.
 */
export default class ItamSchedulesProvider extends ServiceProvider<Application> {
  public readonly name: string = 'itam/schedules';

  public override async boot(): Promise<void> {
    const container = this.app.container;
    // The test harness and the CLI load no scheduler.
    if (!container.has(schedulerServiceToken)) return;
    const scheduler = container.resolve(schedulerServiceToken);

    scheduler.registerTarget<{ job: MaintenanceJob }>({
      type: TARGET_TYPE,
      title: 'ITAM maintenance',
      validate: (config) =>
        config !== null &&
        typeof config === 'object' &&
        !Array.isArray(config) &&
        SCHEDULES.some(
          (schedule) => schedule.job === (config as { job?: unknown }).job,
        )
          ? { valid: true }
          : { valid: false, reason: 'unknown-maintenance-job' },
      async start(config) {
        if (isDemoMode(container))
          return {
            state: 'completed',
            outcome: 'succeeded',
            result: { demoMode: true },
          };
        try {
          const summary = await container
            .resolve(maintenanceServiceToken)
            .runJob(config.job);
          // A leaver marked at 01:50 or a loan now overdue reaches pages
          // left open overnight.
          if (container.has(itamChangesToken))
            container.resolve(itamChangesToken).touched();
          return {
            state: 'completed',
            outcome: 'succeeded',
            result: resultOf(summary),
          };
        } catch (error) {
          return {
            state: 'failed',
            reason: error instanceof Error ? error.message : String(error),
          };
        }
      },
    });

    scheduler.registerTarget<Record<string, never>>({
      type: SYNC_TARGET_TYPE,
      title: 'ITAM device sync',
      validate: () => ({ valid: true }),
      async start() {
        if (isDemoMode(container))
          return {
            state: 'completed',
            outcome: 'succeeded',
            result: { demoMode: true },
          };
        try {
          const runs = await container
            .resolve(deviceSyncServiceToken)
            .runAll('schedule');
          const failed = runs.filter((run) => run.status !== 'succeeded');
          // A platform that could not be read fails the execution, so the
          // task page shows it; its run on 设置 → MDM says why.
          if (failed.length > 0)
            return {
              state: 'failed',
              reason: failed
                .map(
                  (run) => `${String(run.source)}: ${String(run.failureCode)}`,
                )
                .join('; '),
            };
          return {
            state: 'completed',
            outcome: 'succeeded',
            result: Object.fromEntries(
              runs.map((run) => [
                String(run.source),
                {
                  seen: Number(run.seen),
                  added: Number(run.added),
                  linked: Number(run.linked),
                  gone: Number(run.gone),
                },
              ]),
            ),
          };
        } catch (error) {
          return {
            state: 'failed',
            reason: error instanceof Error ? error.message : String(error),
          };
        }
      },
    });

    // Settings live in a table, so a database whose migrations have not run
    // yet has none; the tasks then keep UTC until the next start.
    let timezone = 'UTC';
    try {
      timezone = (await container.resolve(settingsServiceToken).get('general'))
        .timeZone;
    } catch {
      // Keep UTC.
    }
    for (const schedule of SCHEDULES) {
      scheduler.defineSchedule({
        key: schedule.key,
        ...labels(schedule.job),
        schedule: { cron: schedule.cron, timezone },
        target: { type: TARGET_TYPE, config: { job: schedule.job } },
      });
    }
    scheduler.defineSchedule({
      key: SYNC_SCHEDULE.key,
      ...labels('deviceSync'),
      schedule: { cron: SYNC_SCHEDULE.cron, timezone },
      target: { type: SYNC_TARGET_TYPE, config: {} },
    });
  }
}

/**
 * The execution's result as the task page shows it: counts only. A
 * reminder list becomes its count per kind.
 */
function resultOf(
  summary: Readonly<Record<string, unknown>>,
): Record<string, number | Record<string, number>> {
  const result: Record<string, number | Record<string, number>> = {};
  for (const [key, value] of Object.entries(summary)) {
    if (typeof value === 'number') result[key] = value;
    else if (Array.isArray(value))
      result[key] = Object.fromEntries(
        (value as { kind: string; count: number }[])
          .filter((entry) => entry.count > 0)
          .map((entry) => [entry.kind, entry.count]),
      );
  }
  return result;
}
