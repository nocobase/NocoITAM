import { mkdtempSync } from 'node:fs';
import { flushCompileCache } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll } from 'vitest';

// Vitest terminates its forks before Node's normal exit-time cache write.
// Flush after the file so later forks can reuse compiled dependencies.
afterAll(() => flushCompileCache());

// Seeds write pictures to the file store (`APP_STORAGE_DIR`, else the
// application's storage/ directory). Every test worker gets its own temporary
// store so a test run never touches the developer's storage/objects.
process.env.APP_STORAGE_DIR ??= mkdtempSync(
  path.join(tmpdir(), 'itam-test-storage-'),
);

// jsdom lays nothing out and has no scrollIntoView; a component that brings
// a message into view (a form's save failure) calls it as a browser has it.
if (
  typeof Element !== 'undefined' &&
  typeof Element.prototype.scrollIntoView !== 'function'
)
  Element.prototype.scrollIntoView = () => undefined;
