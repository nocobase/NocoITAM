import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { aiLanguageToken } from '../../server/providers/itam/ai-language.js';
import { shippedGuidance } from '../../server/providers/itam/business-guidance.js';
import { settingsRoutes } from '../../server/routes/itam/settings.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

// What Restore default on the business guidance page puts back.
let app: TestApp;

beforeEach(async () => {
  app = await createTestApp();
  await app.mount(settingsRoutes);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await app.destroy();
});

const read = (who: Record<string, string> = {}) =>
  app.request('/api/itam/settings/defaultGuidance', who);

it('gives the shipped guidance in the AI language to whoever sets ITAM up', async () => {
  expect((await read()).status).toBe(401);
  expect((await read({ user: 'eve', role: 'employee' })).status).toBe(403);
  const admin = { user: 'mia', role: 'manager' };
  for (const locale of ['zh-CN', 'en-US']) {
    vi.spyOn(app.container.resolve(aiLanguageToken), 'current').mockReturnValue(
      locale,
    );
    expect(await (await read(admin)).json()).toEqual({
      data: { guidance: shippedGuidance(locale) },
    });
  }
  expect(shippedGuidance('zh-CN')).not.toBe(shippedGuidance('en-US'));
});
