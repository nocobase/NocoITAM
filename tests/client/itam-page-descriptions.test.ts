import { describe, expect, it } from 'vitest';

import locales from '../../client/locales/index.ts';
import { MASTER_DATA } from '../../client/lib/itam/master-data.ts';
import { STOCK_I18N } from '../../client/lib/itam/stock.ts';

/**
 * Every ITAM list page and workbench says in one line, under its title, what
 * it is for: the generic list reads `${domain.i18n}.description`, and the
 * pages with their own header read the keys named here. A missing key would
 * show the raw key or, in another language, the English line.
 */
const pageKeys = [
  ...MASTER_DATA.map((collection) => `${collection.i18n}.description`),
  ...Object.values(STOCK_I18N).map((prefix) => `${prefix}.description`),
  'devices.description',
  'entitlements.description',
  'procurement.description',
  'audits.description',
  'disposals.description',
  'repairs.description',
  'workbench.description',
  'inbox.description',
  'masterData.overviewDescription',
];

function lookup(resource: Record<string, unknown>, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object'
          ? (node as Record<string, unknown>)[part]
          : undefined,
      resource,
    );
}

async function load(locale: string): Promise<Record<string, unknown>> {
  const module = (await locales[locale]!()) as {
    default: Record<string, unknown>;
  };
  return module.default;
}

describe('ITAM page header descriptions', () => {
  it('cover all twelve interface languages', () => {
    expect(Object.keys(locales)).toHaveLength(12);
  });

  it.each(Object.keys(locales))('are written in %s', async (locale) => {
    const english = await load('en-US');
    const resource = await load(locale);
    for (const key of pageKeys) {
      const text = lookup(resource, key);
      expect(typeof text === 'string' && text.trim().length > 0, key).toBe(
        true,
      );
      if (locale !== 'en-US') {
        expect(text, `${locale} ${key} is still English`).not.toBe(
          lookup(english, key),
        );
      }
    }
  });
});
