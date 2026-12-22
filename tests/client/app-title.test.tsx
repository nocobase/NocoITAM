import { createApp } from '../../client/app.js';
import { createAppClientConfig } from '@nocobase/app-client';
import { defineClientPlugins } from '@nocobase/app-client/plugins';
import {
  defineAppRuntime,
  resolveAppRuntime,
} from '@nocobase/app-client/runtime';
import notificationInApp from '@nocobase/app-plugin-notification-in-app/client';
import { describe, expect, it } from 'vitest';

import { DefaultClientServiceProvider } from '../../client/service-provider.ts';

describe('application title', () => {
  it('uses the configured title during the application lifecycle', async () => {
    const previousTitle = 'Host title';
    document.title = previousTitle;
    const app = await createTestApp('Configured application');

    await app.start();

    expect(document.title).toBe('Configured application');

    await app.shutdown();
    expect(document.title).toBe(previousTitle);
  });

  it('falls back to NocoITAM for a blank configured title', async () => {
    const previousTitle = 'Host title';
    document.title = previousTitle;
    const app = await createTestApp('   ');

    await app.start();

    expect(document.title).toBe('NocoITAM');

    await app.shutdown();
    expect(document.title).toBe(previousTitle);
  });
});

async function createTestApp(title: string) {
  const runtime = await resolveAppRuntime(
    defineAppRuntime({
      packageName: '@example/app',
      createAppConfig: createAppClientConfig,
      serviceProviders: [DefaultClientServiceProvider],
      reactProviders: [],
      routes: [],
      // The provider adds ITAM's notices to this plugin's inbox when it boots.
      plugins: defineClientPlugins([notificationInApp()]),
    }),
    { rawConfig: { app: { title } } },
  );
  return createApp(runtime);
}
