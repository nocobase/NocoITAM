import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';
import {
  validateAppJobsConfig,
  type AppJobsConfig,
} from '@nocobase/app-server/jobs';

/** Single-process persistence. Without default, the built-in local configuration remains selected. */
const jobs: AppConfigFactory<AppJobsConfig> = defineAppConfig({
  fields: {
    default: { type: 'string', references: 'jobs.backends' },
    'backends.*.concurrency': { type: 'number' },
    'backends.*.attempts': { type: 'number' },
    'backends.*.persistence.path': { type: 'string' },
  },
  variants: {
    'backends.*': {
      by: 'adapter',
      fields: {
        memory: ['namespace', 'concurrency', 'attempts', 'persistence'],
      },
    },
  },
  secret: ['backends.*.connection.password', 'backends.*.connection.url'],
  defaults: ({ paths }) => ({
    backends: {
      memory: {
        adapter: 'memory',
        persistence: { path: paths.storage('jobs') },
      },
      // ITAM's work agents' runs (an application addition,
      // server/providers/itam/agent-jobs.ts): two at a time, each a model call
      // of up to minutes. A deployment raises `concurrency` in config.yml, or
      // moves them to Redis (`adapter: redis` and a connection, with the
      // commercial @nocobase/app-plugin-jobs-redis Server plugin registered) to
      // run them across instances; a failure is the run's own, so one attempt.
      itamAgentRuns: {
        adapter: 'memory',
        concurrency: 2,
        attempts: 1,
        persistence: { path: paths.storage('jobs') },
      },
    },
  }),
  validate: validateAppJobsConfig,
});

export default jobs;
