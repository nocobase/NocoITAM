// @vitest-environment node
import { databaseManagerToken } from '@nocobase/db';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { demoServiceToken } from '../../server/providers/itam/demo.js';
import { settingsServiceToken } from '../../server/providers/itam/settings.js';
import { createTestApp, type TestApp } from '../support/test-app.js';
import { allowDemoBuyers } from '../support/demo-buyers.js';
import { timeLimit } from '../support/test-database.js';

vi.setConfig({ testTimeout: timeLimit(120_000) });

const actor = 'mia';

/**
 * The import's claim and business settings (2026-12-09, as NocoCRM): an
 * import claims an `itamSettings` row before it writes, so another process's
 * is refused; one abandoned mid-import is taken back; a failed one leaves
 * nothing half done; and the story's time zone is set while still default.
 */
describe('the demo import’s claim', () => {
  let app: TestApp;
  const database = () => app.container.resolve(databaseManagerToken);
  const demo = () => app.container.resolve(demoServiceToken);
  const settings = () => app.container.resolve(settingsServiceToken);
  const claim = () =>
    database()
      .query()
      .selectFrom('itamSettings')
      .select('value')
      .where('key', '=', 'demoImport')
      .executeTakeFirst();
  const writeClaim = async (value: Record<string, unknown>) =>
    database()
      .query()
      .insertInto('itamSettings')
      .values({ key: 'demoImport', value, updatedAt: new Date() })
      .execute();
  const minutesAgo = (minutes: number) =>
    new Date(Date.now() - minutes * 60_000).toISOString();

  beforeEach(async () => {
    app = await createTestApp({ seeds: true });
    allowDemoBuyers(app, actor);
  });
  afterEach(async () => {
    await app.destroy();
  });

  it('sets the story’s time zone while still default, and releases its claim', async () => {
    // The settings seed wrote US Eastern for this English deployment; the
    // Chinese story is written for Shanghai.
    expect((await settings().get('general')).timeZone).toBe('America/New_York');
    await demo().generate(actor, 'zh-CN');
    expect((await settings().get('general')).timeZone).toBe('Asia/Shanghai');
    expect(await claim()).toBeUndefined();
    // An administrator's own choice stands.
    await demo().clear(actor);
    await settings().set('general', {
      ...(await settings().get('general')),
      timeZone: 'Europe/Berlin',
    });
    await demo().generate(actor, 'zh-CN');
    expect((await settings().get('general')).timeZone).toBe('Europe/Berlin');
  });

  it('refuses beside another process’s import and takes back an abandoned one', async () => {
    const now = new Date().toISOString();
    await writeClaim({
      actorId: actor,
      language: 'en-US',
      startedAt: now,
      checkpointAt: now,
    });
    await expect(demo().generate(actor, 'en-US')).rejects.toMatchObject({
      rule: 'DEMO_IMPORTING',
    });
    // The same claim, its last step eleven minutes back: a server stopped
    // mid-import, after it had set the time zone and written a vendor.
    await database()
      .query()
      .updateTable('itamSettings')
      .set({
        value: {
          actorId: actor,
          language: 'en-US',
          startedAt: minutesAgo(15),
          checkpointAt: minutesAgo(11),
          timeZone: 'Asia/Shanghai',
        },
      })
      .where('key', '=', 'demoImport')
      .execute();
    await settings().set('general', {
      ...(await settings().get('general')),
      timeZone: 'America/New_York',
    });
    await database()
      .query()
      .insertInto('vendors')
      .values({
        id: 'half-done-vendor',
        name: 'Half-done vendor',
        types: ['reseller'],
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .execute();
    await database()
      .query()
      .insertInto('demoRecords')
      .values({
        collection: 'vendors',
        recordId: 'half-done-vendor',
        createdAt: new Date(),
      })
      .execute();
    const summary = await demo().generate(actor, 'zh-CN');
    expect(summary).toMatchObject({ generated: true, language: 'zh-CN' });
    expect(
      await database()
        .query()
        .selectFrom('vendors')
        .select('id')
        .where('id', '=', 'half-done-vendor')
        .executeTakeFirst(),
    ).toBeUndefined();
    // The abandoned import's time zone went back; the Chinese story's is
    // the default.
    expect((await settings().get('general')).timeZone).toBe('Asia/Shanghai');
    expect(await claim()).toBeUndefined();
  });

  it('leaves nothing half done when an import fails', async () => {
    await expect(
      demo().generate(actor, 'zh-CN', {
        createAccount: async (spec) => `user-${spec.username}`,
        track: async () => undefined,
        progress: async (fraction) => {
          if (fraction >= 0.5) throw new Error('Test import failure');
        },
      }),
    ).rejects.toThrow('Test import failure');
    expect((await demo().status()).generated).toBe(false);
    expect(
      await database()
        .query()
        .selectFrom('demoRecords')
        .select('recordId')
        .execute(),
    ).toEqual([]);
    // Set to Shanghai for the Chinese story, and put back.
    expect((await settings().get('general')).timeZone).toBe('America/New_York');
    expect(await claim()).toBeUndefined();
    // So it can be run again.
    expect((await demo().generate(actor, 'en-US')).generated).toBe(true);
  });
});
