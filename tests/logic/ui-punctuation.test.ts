import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, it } from 'vitest';

// Full-width punctuation belongs to the languages that use it, so it is a
// locale's to write (`common.listSeparator`, `common.colon`, …).
const FULL_WIDTH = /[、，。；：（）]/;
/** Lines that read text or name a language rather than show the page's. */
const ALLOWED = [
  // The languages' own names.
  /^\s*'zh-(?:CN|TW)': /,
  // How a stored note may start.
  /\.startsWith\(/,
  // Reading what a person or a document wrote.
  /\.(?:split|replace)\(\/|\? Number\(value\.replace/,
];

const files = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const at = path.join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === 'locales' ? [] : files(at);
    return /\.tsx?$/.test(entry.name) && !entry.name.startsWith('zh-CN')
      ? [at]
      : [];
  });

it('leaves full-width punctuation to the locales', () => {
  const found = files('client').flatMap((file) =>
    readFileSync(file, 'utf8')
      // Comments may say it in any language; line breaks stay for the count.
      .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ''))
      .replace(/(^|\s)\/\/.*$/gm, '')
      .split('\n')
      .flatMap((line, index) =>
        FULL_WIDTH.test(line) && !ALLOWED.some((allowed) => allowed.test(line))
          ? [`${file}:${index + 1}: ${line.trim()}`]
          : [],
      ),
  );
  expect(found).toEqual([]);
});
