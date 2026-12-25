import { accessSync, constants } from 'node:fs';
import { userInfo } from 'node:os';
import { fileURLToPath } from 'node:url';

import { createNodeVitestConfig } from '@nocobase/dev-config/vitest/node';
import { createReactVitestConfig } from '@nocobase/dev-config/vitest/react';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));

// Share only Node's compiled bytecode. Each Vitest fork still evaluates its
// own modules and has its own globals. Leave coverage runs unmodified because
// V8 can report imprecise coverage for deserialized functions.
if (!process.argv.some((arg) => arg.startsWith('--coverage'))) {
  process.env.NODE_COMPILE_CACHE ??= fileURLToPath(
    new URL('./node_modules/.cache/vitest-node', import.meta.url),
  );
}

// Application change (ITAM, 2026-10-25): NOCOBASE_TEST_DB_DIALECT=postgres or
// mysql runs the database tests on a server (tests/support/test-database.ts),
// which applies the application's two hundred migrations far slower than an
// in-memory SQLite, for each test that starts the application: longer than
// the preset's 30 seconds.
const dialect = process.env.NOCOBASE_TEST_DB_DIALECT?.trim();
const serverDatabase = !!dialect && dialect !== 'sqlite';
const timeouts = serverDatabase
  ? { testTimeout: 300_000, hookTimeout: 300_000 }
  : {};

// Application change (ITAM, 2026-12-18): SQLite test databases live in
// memory-backed /dev/shm where the machine has one, unless
// NOCOBASE_TEST_DB_SQLITE_DIRECTORY says otherwise. On a disk every committed
// write waits for the disk to flush it, which was most of each database
// test's time; the databases are thrown away after the run anyway. Set here,
// before the workers start, so every worker shares one template directory.
if (!serverDatabase && !process.env.NOCOBASE_TEST_DB_SQLITE_DIRECTORY) {
  try {
    accessSync('/dev/shm', constants.W_OK);
    process.env.NOCOBASE_TEST_DB_SQLITE_DIRECTORY = `/dev/shm/nocobase-test-databases-${userInfo().uid}`;
  } catch {
    // No memory-backed directory: the system's temporary directory.
  }
}

// Application change (ITAM): the application's code imports through `@/`.
const resolve = {
  alias: [
    {
      find: '@',
      replacement: fileURLToPath(new URL('./client', import.meta.url)),
    },
  ],
};

// Keep the fixture, application and plugin clients in the same React/router context.
// Server and shared modules stay external to preserve their service identities.
const inline = [
  /@nocobase\/app-testing\/(?:dist\/)?src\/client\//u,
  /@nocobase\/app-client\//u,
  /@[^/]+\/app-plugin-[^/]+\/(?:dist\/)?client\//u,
];

// Application change (ITAM): every project also gives each worker a temporary
// file store (tests/support/setup.ts).
const itamSetup = 'tests/support/setup.ts';

export default defineConfig({
  test: {
    root,
    projects: [
      createNodeVitestConfig({
        resolve,
        test: {
          root,
          name: 'node',
          include: ['tests/{server,database,cli,project}/**/*.test.{ts,tsx}'],
          setupFiles: [itamSetup],
          ...timeouts,
        },
      }),
      createReactVitestConfig({
        resolve,
        test: {
          root,
          name: 'client',
          environment: './tests/setup/application-environment.ts',
          include: ['tests/client/**/*.test.{ts,tsx}'],
          setupFiles: ['./tests/setup/client-config.ts', itamSetup],
          server: { deps: { inline } },
          ...timeouts,
        },
      }),
      // Application change (ITAM): this application's own tests, kept apart
      // from the template's directories so an upgrade can replace those. They
      // run in parallel in jsdom as they did before template beta.83; a file
      // that needs Node says so with `// @vitest-environment node`.
      createReactVitestConfig({
        resolve,
        test: {
          root,
          name: 'itam',
          include: ['tests/{logic,components}/**/*.test.{ts,tsx}'],
          setupFiles: ['./tests/setup/client-config.ts', itamSetup],
          server: { deps: { inline } },
          ...timeouts,
        },
      }),
      // Application change (ITAM, 2026-12-17): the local packages' own tests,
      // so `pnpm test` and CI run them too. Split as each package's own
      // vitest.config.ts splits them: tests/client/ in jsdom, the rest in Node.
      // Referencing those configs here does not work: Vitest ignores a
      // referenced config's own `projects`, so client tests would run in Node.
      createNodeVitestConfig({
        test: {
          root,
          name: 'packages',
          include: ['packages/*/tests/**/*.test.{ts,tsx}'],
          exclude: ['packages/*/tests/client/**'],
        },
      }),
      createReactVitestConfig({
        test: {
          root,
          name: 'packages-client',
          include: ['packages/*/tests/client/**/*.test.{ts,tsx}'],
        },
      }),
    ],
    // Test files run in parallel: every test application gets its own temporary directory and database from @nocobase/app-testing, and each file runs in its own process.
    // Only the directories above contain Vitest suites. Playwright has its own runner.
    // Keep the command usable if an application intentionally removes all scaffold tests.
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      reportsDirectory: './coverage',
      reporter: ['text', 'html'],
    },
  },
});
