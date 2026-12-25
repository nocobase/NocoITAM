import { expect, it, vi } from 'vitest';

import { formatMoney, formatNumber } from '../../client/lib/itam/format.js';

// List numbers group by the interface language (2026-12-18).
it('groups a number of 1000 or more in the interface language', () => {
  expect(formatNumber(1234567, 'en-US')).toBe('1,234,567');
  expect(formatNumber('1500', 'zh-CN')).toBe('1,500');
  expect(formatNumber(1500, 'de-DE')).toBe('1.500');
  expect(formatNumber(999, 'en-US')).toBe('999');
});

// Spanish leaves four digits ungrouped by default; lists group from 1000 up.
it('groups four digits in Spanish too', () => {
  expect(formatNumber(999, 'es-ES')).toBe('999');
  expect(formatNumber(1000, 'es-ES')).toBe('1.000');
  expect(formatNumber(9999, 'es-ES')).toBe('9.999');
  expect(formatMoney(1250.5, 'EUR', 'es-ES')).toBe('EUR 1.250,50');
  expect(formatMoney(999.5, 'EUR', 'es-ES')).toBe('EUR 999,50');
});

it('keeps what is not a number as it was stored', () => {
  expect(formatNumber('', 'en-US')).toBe('');
  expect(formatNumber(null, 'en-US')).toBe('');
  expect(formatNumber('ACC-0001', 'en-US')).toBe('ACC-0001');
});

it('formats an amount for the interface language', () => {
  expect(formatMoney(12345.5, 'USD', 'en-US')).toBe('USD 12,345.50');
  expect(formatMoney(12345.5, 'EUR', 'de-DE')).toBe('EUR 12.345,50');
});

// Called without a language, a formatter follows the page's rather than the
// browser's (2026-12-25).
it('takes the page’s language when none is named', () => {
  vi.stubGlobal('document', { documentElement: { lang: 'de-DE' } });
  expect(formatMoney(12345.5, 'EUR')).toBe('EUR 12.345,50');
  expect(formatNumber(1500)).toBe('1.500');
  vi.stubGlobal('document', { documentElement: { lang: 'en-US' } });
  expect(formatMoney(12345.5, 'EUR')).toBe('EUR 12,345.50');
  vi.unstubAllGlobals();
});
