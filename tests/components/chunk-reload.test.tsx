import { render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ChunkBoundary } from '../../client/components/chunk-boundary.js';
import {
  lazyChunk,
  reloadForNewRelease,
  reloadOnPreloadError,
} from '../../client/lib/chunk-reload.js';

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) =>
      options?.defaultValue ?? key,
  }),
}));

const reload = vi.fn();
const location = window.location;

beforeEach(() => {
  sessionStorage.clear();
  reload.mockReset();
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...location, reload },
  });
});

afterEach(() => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: location,
  });
});

const missing = () =>
  Promise.reject(
    new TypeError('Failed to fetch dynamically imported module: /old.js'),
  );

/**
 * A tab left open across a release asks for chunks the release removed
 * (2026-12-18): it reloads once for the new release's names, and never
 * again within a few minutes, so a chunk that keeps failing cannot set the
 * page reloading in a loop.
 */
it('reloads once for a missing chunk, and not again soon after', () => {
  const storage = new Map<string, string>();
  const store = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  };
  const now = 1_000_000;
  expect(reloadForNewRelease(now, store, reload)).toBe(true);
  expect(reloadForNewRelease(now + 1_000, store, reload)).toBe(false);
  expect(reload).toHaveBeenCalledTimes(1);
  // A later release, minutes on, reloads again.
  expect(reloadForNewRelease(now + 10 * 60_000, store, reload)).toBe(true);
  expect(reload).toHaveBeenCalledTimes(2);
  // Without storage there is no guard, so no reload either.
  expect(reloadForNewRelease(now, null, reload)).toBe(false);
});

it('answers vite:preloadError with the same one reload', () => {
  const stop = reloadOnPreloadError();
  const first = new Event('vite:preloadError', { cancelable: true });
  window.dispatchEvent(first);
  // Reloading: the failed import is not thrown.
  expect(first.defaultPrevented).toBe(true);
  const second = new Event('vite:preloadError', { cancelable: true });
  window.dispatchEvent(second);
  // Refused: the import fails, for the boundary around it.
  expect(second.defaultPrevented).toBe(false);
  expect(reload).toHaveBeenCalledTimes(1);
  stop();
});

it('waits for the reload, then shows the failure in place rather than a blank page', async () => {
  const consoleError = vi
    .spyOn(console, 'error')
    .mockImplementation(() => undefined);
  const First = lazyChunk(missing);
  const { unmount } = render(
    <>
      <p>The page around it</p>
      <ChunkBoundary>
        <Suspense fallback={<p>Loading</p>}>
          <First />
        </Suspense>
      </ChunkBoundary>
    </>,
  );
  // The first failure reloads and keeps waiting for it.
  await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  expect(screen.getByText('Loading')).toBeTruthy();
  unmount();

  // After the reload the chunk is still missing: the boundary says so and
  // offers a reload; the rest of the page stays.
  const Second = lazyChunk(missing);
  render(
    <>
      <p>The page around it</p>
      <ChunkBoundary>
        <Suspense fallback={<p>Loading</p>}>
          <Second />
        </Suspense>
      </ChunkBoundary>
    </>,
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Unable to load page',
  );
  expect(screen.getByText('The page around it')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Reload page' })).toBeTruthy();
  expect(reload).toHaveBeenCalledTimes(1);
  consoleError.mockRestore();
});

it('leaves out a quiet part that cannot load, such as the dock', async () => {
  sessionStorage.setItem('itam:chunk-reload-at', String(Date.now()));
  const consoleError = vi
    .spyOn(console, 'error')
    .mockImplementation(() => undefined);
  const Dock = lazyChunk(missing);
  const { container } = render(
    <main>
      <p>The page</p>
      <ChunkBoundary variant='quiet'>
        <Suspense fallback={null}>
          <Dock />
        </Suspense>
      </ChunkBoundary>
    </main>,
  );
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(container.querySelector('main')).toHaveTextContent('The page');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(reload).not.toHaveBeenCalled();
  consoleError.mockRestore();
});
