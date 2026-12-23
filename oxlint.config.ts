import { createApplicationConfig } from '@nocobase/dev-config/oxlint';

export default createApplicationConfig({
  ignores: [
    '.extension-state/**',
    'client-old/**',
    'public/r/**',
    'storage/**',
    // Application change (ITAM): the NocoSolution clone is another
    // repository's content: this one neither lints nor reformats it.
    'nocosolution/**',
    // Application change (ITAM): an approval's hooks import types the
    // Approvals plugin generates; `nocobase approvals check` checks them.
    'approvals/**',
    // Internal workspace packages own their lint and TypeScript configurations.
    'packages/**',
  ],
});
