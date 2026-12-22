import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { expect, it } from 'vitest';

/**
 * `client/pages/itam/inbox.tsx` hides the in-app plugin's 待处理 tab, which
 * nothing in ITAM fills, as the first child of the tabs' list it finds by
 * test id (2026-12-22). This fails when a plugin update moves either: open
 * 站内信 then and fit the CSS to it.
 */
const manifest = createRequire(import.meta.url).resolve(
  '@nocobase/app-plugin-notification-in-app/package.json',
);
const read = (path: string) =>
  readFileSync(join(dirname(manifest), 'client/inbox-page', path), 'utf8');

it('finds the pending tab first in the tabs the inbox CSS names', () => {
  const list = read('inbox-list.tsx').replace(/\s+/gu, ' ');
  expect(list).toContain("idPrefix = 'nocobase-inbox'");
  expect(list).toMatch(
    /<TabsList [^>]*data-testid=\{`\$\{idPrefix\}-views`\}[^>]*> \{views\.map\(\(item\) => \( <TabsTrigger /u,
  );
  // The views in order, the pending one first.
  expect(list).toMatch(/\[\] = \[ \{ view: 'todo',/u);
});
