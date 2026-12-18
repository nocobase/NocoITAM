import { createApp } from './app.js';
import {
  AppClientRoot,
  resolveAppBase,
  type ClientApplication,
} from '@nocobase/app-client';
import { resolveAppRuntime } from '@nocobase/app-client/runtime';
import { createRoot } from 'react-dom/client';

import { reloadOnPreloadError } from './lib/chunk-reload';
import { revealScrollbarsWhileScrolling } from './lib/scrollbar';
import appRuntime from './runtime';
import { AppStartupError } from './startup';
import './styles.css';
import { initializeTheme } from './theme/theme-preferences';
import { themePresets } from './theme/theme-presets';

const container = document.getElementById('root');

if (!container) {
  throw new Error('Missing application root element.');
}

// Scrollbars show only while their element scrolls (client/styles.css).
revealScrollbarsWhileScrolling();

// Application change (ITAM, 2026-12-18): the shell, the search box, the
// assistant's dock and the record drawer load after the first page, so a tab
// left open across a release asks for chunks the release removed. Vite's
// report of one it could not preload reloads the page once
// (client/lib/chunk-reload.ts); the template has no such handler.
reloadOnPreloadError();

const root = createRoot(container);
let app: ClientApplication | undefined;
let applicationStarted = false;

async function start(): Promise<void> {
  try {
    // Restore preferences at normal client startup; first-paint theme matching is deferred.
    initializeTheme(
      resolveAppBase(),
      themePresets.map((preset) => preset.id),
    );

    const runtime = await resolveAppRuntime(appRuntime);

    app = createApp(runtime);
    await app.start();
    applicationStarted = true;

    root.render(<AppClientRoot app={app} />);
  } catch (startupError) {
    let error: unknown = startupError;

    if (app && applicationStarted) {
      try {
        await app.shutdown();
      } catch (shutdownError) {
        error = new AggregateError(
          [startupError, shutdownError],
          'Client Application startup and shutdown both failed.',
          { cause: startupError },
        );
      }
    }

    root.render(<AppStartupError error={error} />);
  }
}

void start();
