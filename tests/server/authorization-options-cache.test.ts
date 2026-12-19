import { beforeEach, expect, it, vi } from 'vitest';

const reads = vi.hoisted(() => ({ count: 0, fail: false }));
vi.mock('@nocobase/app-plugin-authorization/server/route-kit', () => ({
  authorizationOptions: (_host: unknown, options: { rules?: boolean } = {}) => {
    reads.count += 1;
    return reads.fail
      ? Promise.reject(new Error('down'))
      : Promise.resolve({ rules: Boolean(options.rules), read: reads.count });
  },
  // No database: the reading is answered as the plugin gave it.
  databaseHost: () => undefined,
}));

const { AUTHORIZATION_OPTIONS_TTL_MS, cachedAuthorizationOptions } =
  await import('../../server/providers/authorization-options.js');

type Host = Parameters<typeof cachedAuthorizationOptions>[0];

beforeEach(() => {
  reads.count = 0;
  reads.fail = false;
});

it('reads the catalogue once for every request of the same kind', async () => {
  const host = {} as Host;
  const first = await cachedAuthorizationOptions(host, {}, 0);
  const again = await cachedAuthorizationOptions(host, {}, 1_000);
  expect(again).toBe(first);
  // The rule pages' narrower catalogue is its own reading.
  expect(
    await cachedAuthorizationOptions(host, { rules: true }, 1_000),
  ).toEqual({ rules: true, read: 2 });
  expect(reads.count).toBe(2);
});

it('reads it again once the reading is old, or after a failed one', async () => {
  const host = {} as Host;
  await cachedAuthorizationOptions(host, {}, 0);
  await cachedAuthorizationOptions(host, {}, AUTHORIZATION_OPTIONS_TTL_MS + 1);
  expect(reads.count).toBe(2);

  const other = {} as Host;
  reads.fail = true;
  await expect(cachedAuthorizationOptions(other, {}, 0)).rejects.toThrow(
    'down',
  );
  reads.fail = false;
  expect(await cachedAuthorizationOptions(other, {}, 1)).toMatchObject({
    rules: false,
  });
});
