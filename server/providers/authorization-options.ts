import { authorizationOptions } from '@nocobase/app-plugin-authorization/server/route-kit';

type Host = Parameters<typeof authorizationOptions>[0];
type Options = Awaited<ReturnType<typeof authorizationOptions>>;

/**
 * How long one reading of the authorization catalogue answers the routes
 * that list it, at most.
 */
export const AUTHORIZATION_OPTIONS_TTL_MS = 5 * 60_000;

interface Entry {
  readonly expires: number;
  readonly options: Promise<Options>;
}

const cache = new WeakMap<Host, Map<'all' | 'rules', Entry>>();

/**
 * The Authorization plugin's catalogue (`authorizationOptions`), read once
 * and kept for the routes that list it: the Permission Set, inspector,
 * grantable and rule settings pages' `options`.
 *
 * Application change (ITAM, 2026-12-18): reading it described every
 * registered Collection on its own, four metadata and catalogue queries
 * each, so every one of those requests ran some 119 SQL statements. What it
 * answers is the same for every reader — the resources, sections and record
 * access registered at startup, and the fields of the application's
 * Collections, which change only with a migration — so one reading serves
 * them all. It is read again after `AUTHORIZATION_OPTIONS_TTL_MS`, for a
 * migration run by another process while this one keeps serving, and at
 * once after a failed reading.
 */
export function cachedAuthorizationOptions(
  host: Host,
  options: { readonly rules?: boolean } = {},
  now: number = Date.now(),
): Promise<Options> {
  const key = options.rules ? 'rules' : 'all';
  let entries = cache.get(host);
  if (!entries) {
    entries = new Map();
    cache.set(host, entries);
  }
  const cached = entries.get(key);
  if (cached && cached.expires > now) return cached.options;
  const reading = authorizationOptions(host, options);
  const entry: Entry = {
    expires: now + AUTHORIZATION_OPTIONS_TTL_MS,
    options: reading,
  };
  entries.set(key, entry);
  const owner = entries;
  reading.catch(() => {
    if (owner.get(key) === entry) owner.delete(key);
  });
  return reading;
}
