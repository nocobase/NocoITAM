// @vitest-environment node
import { databaseManagerToken } from '@nocobase/db';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { masterDataRoutes } from '../../server/routes/itam/master-data.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

let app: TestApp;
const manager = { user: 'mia', role: 'manager' as const };

beforeEach(async () => {
  app = await createTestApp({ seeds: true });
  await app.mount(masterDataRoutes);
});

afterEach(async () => {
  await app.destroy();
});

const names = async (q: string) =>
  (
    (await (
      await app.request(
        `/api/itam/master/models?q=${encodeURIComponent(q)}`,
        manager,
      )
    ).json()) as { data: { name: string }[] }
  ).data
    .map((row) => row.name)
    .sort();

it('matches literal punctuation in a model and its manufacturer', async () => {
  const db = app.container.resolve(databaseManagerToken);
  const model = 'MacBook Air 13 M3';
  const row = await db
    .query()
    .selectFrom('models')
    .select('manufacturerId')
    .where('name', '=', model)
    .executeTakeFirstOrThrow<{ manufacturerId: string }>();
  await db
    .query()
    .updateTable('models')
    .set({ code: 'Ab%_!\\' })
    .where('name', '=', model)
    .execute();
  await db
    .query()
    .updateTable('manufacturers')
    .set({ name: 'Maker%_!\\' })
    .where('id', '=', row.manufacturerId)
    .execute();
  for (const word of ['%', '_', '\\', 'ab%_!\\', 'maker%_!\\']) {
    const found = await names(word);
    expect(found).toContain(model);
    expect(found).not.toContain('ThinkPad T14 Gen 5');
  }
  expect(await names('mac%book')).toEqual([]);
  expect(await names('m_ker')).toEqual([]);
});
it('finds records whatever the case of the words searched for', async () => {
  const exact = await names('MacBook Air');
  expect(exact).toContain('MacBook Air 13 M3');
  expect(await names('macbook air')).toEqual(exact);
  expect(await names('MACBOOK AIR')).toEqual(exact);
  // Words with no case, and words that match nothing, as before.
  expect(await names('13')).toContain('MacBook Air 13 M3');
  expect(await names('nothing-like-this')).toEqual([]);
});
