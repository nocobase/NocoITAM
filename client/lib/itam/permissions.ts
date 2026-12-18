import type { ApiClient } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useQuery } from '@tanstack/react-query';

import { useApi } from './api.js';

/** The most actions the server checks in one request. */
const MAX_ACTIONS = 32;

interface PendingCheck {
  readonly actions: Set<string>;
  readonly waiters: {
    readonly actions: readonly string[];
    readonly resolve: (result: Record<string, boolean>) => void;
    readonly reject: (error: unknown) => void;
  }[];
}

const pendingChecks = new WeakMap<ApiClient, Map<string, PendingCheck>>();

/**
 * Which of `actions` the reader holds on `collection`, asked together with
 * every other check of the same collection the page makes at the same
 * moment: one request per collection rather than one per component
 * (2026-12-18; a device's page asked six times, the same actions twice).
 */
function checkPermissions(
  api: ApiClient,
  collection: string,
  actions: readonly string[],
): Promise<Record<string, boolean>> {
  return new Promise((resolve, reject) => {
    let byCollection = pendingChecks.get(api);
    if (!byCollection) {
      byCollection = new Map();
      pendingChecks.set(api, byCollection);
    }
    let pending = byCollection.get(collection);
    if (!pending) {
      const created: PendingCheck = { actions: new Set(), waiters: [] };
      pending = created;
      byCollection.set(collection, created);
      // The components of one page mount in the same task: wait for it to
      // end, then ask once.
      setTimeout(() => {
        byCollection.delete(collection);
        void flushChecks(api, collection, created);
      }, 0);
    }
    for (const action of actions) pending.actions.add(action);
    pending.waiters.push({ actions, resolve, reject });
  });
}

async function flushChecks(
  api: ApiClient,
  collection: string,
  pending: PendingCheck,
): Promise<void> {
  const all = [...pending.actions];
  try {
    const held: Record<string, boolean> = {};
    for (let start = 0; start < all.length; start += MAX_ACTIONS) {
      const { data } = await api.request<{ data: Record<string, boolean> }>({
        path: 'itam/settings/permissions',
        query: {
          collection,
          actions: all.slice(start, start + MAX_ACTIONS).join(','),
        },
      });
      Object.assign(held, data);
    }
    for (const waiter of pending.waiters)
      waiter.resolve(
        Object.fromEntries(
          waiter.actions.map((action) => [action, held[action] === true]),
        ),
      );
  } catch (error) {
    for (const waiter of pending.waiters) waiter.reject(error);
  }
}

/**
 * Which actions the signed-in user holds on a collection. Database grants
 * carry policies and are absent from the client permission snapshot, so the
 * server answers. Buttons hide when a grant is missing; every request is
 * still authorized on its own.
 */
export function useCollectionPermissions(
  collection: string,
  actions: readonly string[],
): Readonly<Record<string, boolean>> {
  const api = useApi();
  const query = useQuery({
    queryKey: ['itam', 'permissions', collection, actions],
    queryFn: () => checkPermissions(api, collection, actions),
    staleTime: 60_000,
  });
  return query.data ?? {};
}

/**
 * The signed-in user's id, for "mine" decisions in the UI (the server
 * re-checks). Read from the authentication session: no plugin in this
 * application implements Refine's `getIdentity`, so `useGetIdentity` answers
 * undefined and every "is this me?" silently said no.
 */
export function useCurrentUserId(): string | undefined {
  const { session } = useAuthentication();
  return session?.user?.id === undefined ? undefined : String(session.user.id);
}
