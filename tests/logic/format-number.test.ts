import { expect, it } from 'vitest';

import { formatMoney, formatNumber } from '../../client/lib/itam/format.js';

// List numbers group by the interface language (2026-12-18).
it('groups a number of 1000 or more in the interface language', () => {
  expect(formatNumber(1234567, 'en-US')).toBe('1,234,567');
  expect(formatNumber('1500', 'zh-CN')).toBe('1,500');
  expect(formatNumber(1500, 'de-DE')).toBe('1.500');
  expect(formatNumber(999, 'en-US')).toBe('999');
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
