import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { expect, it } from 'vitest';

/**
 * `client/pages/itam/inbox.tsx` hides the in-app plugin's tabs and kind filter
 * with CSS that names their place in the list's bar. An update that moved
 * them drew two rows of tabs (2026-12-21), so this fails when they move again:
 * open 收件箱 then, with and without AI suggestions, and fit the CSS to it.
 */
const manifest = createRequire(import.meta.url).resolve(
  '@nocobase/app-plugin-notification-in-app/package.json',
);
const read = (path: string) =>
  readFileSync(join(dirname(manifest), 'client/inbox-page', path), 'utf8');

it('finds the plugin tabs and the footer where the inbox CSS expects them', () => {
  const list = read('inbox-list.tsx').replace(/\s+/gu, ' ');
  // The bar holds the plugin's tabs, then the row of the kind filter and the
  // footer.
  expect(list).toMatch(
    /<div className='[^']*border-b[^']*'> <Tabs .*data-testid=\{`\$\{idPrefix\}-views`\}.*<\/Tabs> \{showTypeFilter \|\| footer \? \( <div className='[^']*'> \{showTypeFilter .*\{footer\} <\/div>/u,
  );
  expect(list).toContain("idPrefix = 'nocobase-inbox'");
});
