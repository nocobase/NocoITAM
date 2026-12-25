import { randomBytes } from 'node:crypto';
import { afterAll, expect, vi } from 'vitest';
import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';

import { addDays } from '../../server/providers/itam/dates.js';
import { createStandaloneServer } from '../../server/standalone.js';

// Before 08:00 in Shanghai the UTC date is still yesterday's: every date of
// the dataset, from seed.ts and supplement.ts alike, counts from the local
// day. The clock is set before the application starts and builds it.
const TODAY = '2026-12-25';
const zone = process.env.TZ;
process.env.TZ = 'Asia/Shanghai';
vi.setSystemTime(new Date(`${TODAY}T01:30:00+08:00`));
afterAll(() => {
  vi.useRealTimers();
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

const test = createAppTest({
  createServer: createStandaloneServer,
  connections: ['main'],
  server: { env: { APP_TEST_DATA: 'quality' } },
  config: {
    secrets: { keys: [{ version: 1, key: randomBytes(32).toString('hex') }] },
    ...(!process.env.NOCOBASE_TEST_DB_DIALECT ||
    process.env.NOCOBASE_TEST_DB_DIALECT === 'sqlite'
      ? { database: { connections: { main: { filename: ':memory:' } } } }
      : {}),
    app: {
      publicOrigin: 'http://127.0.0.1:13997',
      testDataPassword: 'quality-test-password',
    },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

test('dates the quality dataset by the local day before 08:00 in UTC+8', async ({
  app,
}) => {
  expect(new Date().toISOString().slice(0, 10)).toBe(addDays(TODAY, -1));
  const query = app.container.resolve(databaseManagerToken).query();
  const dates = async (table: string, column: string, marker: string) =>
    [
      ...new Set(
        (
          await query
            .selectFrom(table)
            .select([column])
            .where(marker, 'like', 'QUALITY-%')
            .where(column, 'is not', null)
            .execute<Record<string, unknown>>()
        ).map((row) => String(row[column]).slice(0, 10)),
      ),
    ].sort();
  const from = (...days: number[]) => days.map((n) => addDays(TODAY, n));
  // Written by seed.ts.
  expect(await dates('auditTasks', 'plannedStart', 'name')).toEqual(from(0));
  expect(await dates('auditTasks', 'plannedEnd', 'name')).toEqual(from(7));
  expect(
    await dates('repairs', 'expectedReturnAt', 'faultDescription'),
  ).toEqual(from(14));
  // Written by both, and by supplement.ts.
  expect(await dates('purchaseOrders', 'neededBy', 'description')).toEqual(
    from(14, 30),
  );
  expect(await dates('people', 'hireDate', 'name')).toEqual(from(7));
  expect(await dates('entitlements', 'expiryDate', 'name')).toEqual(from(30));
});
