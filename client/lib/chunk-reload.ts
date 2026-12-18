import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * When the page last reloaded itself for a chunk it could not load, kept
 * for the tab (sessionStorage) so a chunk that keeps failing does not
 * reload it over and over.
 */
const RELOADED_AT = 'itam:chunk-reload-at';
/** How long after one such reload another is refused. */
const RELOAD_GUARD_MS = 5 * 60_000;

/**
 * Reloads the page once for a chunk that failed to load, and says whether
 * it did (2026-12-18).
 *
 * A release replaces the hashed chunks, so a tab left open on the previous
 * one finds the layout, the search box, the dock or the drawer missing the
 * first time it asks for them. A reload brings the new release's names; a
 * second failure within a few minutes is something a reload does not cure,
 * and is left to the boundary around the chunk (`ChunkBoundary`).
 */
export function reloadForNewRelease(
  now: number = Date.now(),
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage(),
  reload: () => void = () => window.location.reload(),
): boolean {
  const last = Number(storage?.getItem(RELOADED_AT) ?? 0);
  if (Number.isFinite(last) && now - last < RELOAD_GUARD_MS) return false;
  // Without storage there is no guard against a loop: no reload either.
  if (!storage) return false;
  storage.setItem(RELOADED_AT, String(now));
  reload();
  return true;
}

function safeStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * `React.lazy` for a chunk loaded after the first page: a failed import
 * reloads the page once (`reloadForNewRelease`), waiting for the reload
 * rather than failing; a failure after that reaches the nearest error
 * boundary.
 */
// React's own `lazy` takes any component type.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyChunk<T extends ComponentType<any>>(
  load: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(() =>
    load().catch((error: unknown) => {
      if (reloadForNewRelease()) return new Promise<never>(() => undefined);
      throw error;
    }),
  );
}

/**
 * Vite reports a dependency of a dynamic import it could not preload as
 * `vite:preloadError`; the same one reload answers it, and the event is
 * left to fail the import when the reload is refused.
 */
export function reloadOnPreloadError(target: Window = window): () => void {
  const handle = (event: Event): void => {
    if (reloadForNewRelease()) event.preventDefault();
  };
  target.addEventListener('vite:preloadError', handle);
  return () => target.removeEventListener('vite:preloadError', handle);
}
