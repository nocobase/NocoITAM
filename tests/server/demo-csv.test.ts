// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { createAppTest } from '@nocobase/app-testing/server';
import { createStandaloneServer } from '../../server/standalone.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: randomUUID() },
    secrets: { keys: [{ version: 1, key: randomUUID() + randomUUID() }] },
    demoMode: { enabled: true },
  },
});
test('demo mode refuses every CSV import step before parsing', async ({
  testApp,
}) => {
  for (const step of ['preview', 'validate', 'commit']) {
    const response = await testApp.fetch(
      new Request(
        `http://localhost${testApp.application.publicBasePath}/api/importExport/imports/devices/${step}`,
        {
          method: 'POST',
          headers: { origin: 'http://localhost' },
          body: 'invalid',
        },
      ),
    );
    expect(response.status).toBe(400);
    expect(await response.text()).toContain('DEMO_READ_ONLY');
  }
});
