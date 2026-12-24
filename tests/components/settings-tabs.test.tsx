import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import BasicSettingsPage from '../../client/pages/itam/settings/itam-settings.js';
import NumberingSettingsPage from '../../client/pages/itam/settings/numbering.js';
import ReminderSettingsPage from '../../client/pages/itam/settings/reminders.js';

// 提醒阈值 and 编号规则, tabs of their own since 2026-12-22: each still edits
// and saves its whole settings document.
const THRESHOLDS = {
  warrantyDays: 30,
  maintenanceExpiryDays: 31,
  subscriptionExpiryDays: 7,
  idleDays: 90,
  auditDays: 365,
  idleSeatRatio: 0.3,
  defaultStockMinimum: 5,
  onboardingPrepDays: 3,
  purchaseLeadDays: 8,
};
const NUMBERING = {
  device: { prefix: 'DE-', width: 6, start: 1 },
  repair: { prefix: 'RP-', width: 6, start: 1 },
};
const GENERAL = {
  currency: 'CNY',
  timeZone: 'Asia/Shanghai',
  dateFormat: 'YYYY-MM-DD',
  aiLanguage: 'en-US',
};
const fallbackFields = vi.hoisted(() => [] as string[]);
const saves = vi.hoisted(() => [] as unknown[]);

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../client/pages/settings/settings-module-page.js', () => ({
  SettingsModulePage: ({ children }: { children: unknown }) => (
    <div>{children as never}</div>
  ),
}));
vi.mock('../../client/lib/itam/api.js', async (original) => ({
  ...(await original<object>()),
  useItamSettings: () => ({
    data: {
      fallbackFields,
      thresholds: THRESHOLDS,
      numbering: NUMBERING,
      general: GENERAL,
    },
  }),
}));
vi.mock('../../client/pages/itam/settings/use-settings-save.js', () => ({
  useSave: (key: string) => ({
    mutate: (value: unknown) => saves.push([key, value]),
    isPending: false,
    isSuccess: false,
    error: null,
  }),
}));
// The approver ranges are cards of their own (approver-range-card.test.tsx).
vi.mock('../../client/pages/itam/settings/approver-range-card.js', () => ({
  ApproverRangeCard: ({ title }: { title: string }) => <div>{title}</div>,
}));
beforeEach(() => {
  saves.length = 0;
  fallbackFields.length = 0;
});

it('gives each group of reminder numbers a card that saves only its own', () => {
  render(<ReminderSettingsPage />, { wrapper: MemoryRouter });
  for (const key of Object.keys(THRESHOLDS))
    expect(screen.getByLabelText(`settings.thresholds.${key}`)).toBeVisible();
  for (const group of Object.keys(enUS.settings.thresholdGroups))
    expect(screen.getByText(`settings.thresholdGroups.${group}`)).toBeVisible();
  const type = (key: string, value: string) =>
    fireEvent.change(screen.getByLabelText(`settings.thresholds.${key}`), {
      target: { value },
    });
  type('warrantyDays', '10');
  type('idleDays', '60');
  // Edited as a percentage, stored as a fraction.
  type('idleSeatRatio', '45');
  const buttons = screen.getAllByRole('button', { name: 'actions.save' });
  expect(buttons).toHaveLength(3);
  fireEvent.click(buttons[1] as HTMLElement);
  // The edit in the first card is not saved with the second.
  expect(saves).toEqual([
    ['thresholds', { ...THRESHOLDS, idleDays: 60, idleSeatRatio: 0.45 }],
  ]);
});

it('saves the numbering rules whole', () => {
  render(<NumberingSettingsPage />, { wrapper: MemoryRouter });
  fireEvent.change(
    screen.getAllByLabelText('settings.numbering.prefix')[1] as HTMLElement,
    { target: { value: 'FIX-' } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
  expect(saves).toEqual([
    [
      'numbering',
      { ...NUMBERING, repair: { ...NUMBERING.repair, prefix: 'FIX-' } },
    ],
  ]);
});

it('sets the currency, the dates and the AI language, but no Agent', async () => {
  render(<BasicSettingsPage />, { wrapper: MemoryRouter });
  expect(screen.queryByRole('switch')).toBeNull();
  fireEvent.change(screen.getByLabelText('settings.general.currency'), {
    target: { value: 'USD' },
  });
  const user = userEvent.setup();
  await user.click(screen.getByLabelText('settings.general.aiLanguage'));
  await user.click(
    await screen.findByRole('option', {
      name: 'settings.general.aiLanguages.zh-CN',
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'actions.save' }));
  expect(saves).toEqual([
    ['general', { ...GENERAL, currency: 'USD', aiLanguage: 'zh-CN' }],
  ]);
});

it('blocks invalid general settings until both fields are corrected', () => {
  render(<BasicSettingsPage />, { wrapper: MemoryRouter });
  const type = (key: string, value: string) =>
    fireEvent.change(screen.getByLabelText('settings.general.' + key), {
      target: { value },
    });
  type('currency', ' ');
  type('timeZone', 'Not/AZone');
  const button = screen.getByRole('button', { name: 'actions.save' });
  expect(button).toBeDisabled();
  expect(screen.getAllByRole('alert')).toHaveLength(2);
  type('currency', 'USD');
  expect(button).toBeDisabled();
  type('timeZone', 'UTC');
  fireEvent.click(button);
  expect(saves).toEqual([
    ['general', { ...GENERAL, currency: 'USD', timeZone: 'UTC' }],
  ]);
});
it('blocks only the reminder cards with invalid numbers', () => {
  render(<ReminderSettingsPage />, { wrapper: MemoryRouter });
  for (const [key, value] of [
    ['warrantyDays', '-5'],
    ['idleSeatRatio', '700'],
  ]) {
    fireEvent.change(screen.getByLabelText('settings.thresholds.' + key), {
      target: { value },
    });
  }
  const buttons = screen.getAllByRole('button', { name: 'actions.save' });
  expect(buttons[0]).toBeDisabled();
  expect(buttons[1]).toBeDisabled();
  expect(buttons[2]).toBeEnabled();
});
it('rejects excessive numbering widths', () => {
  render(<NumberingSettingsPage />, { wrapper: MemoryRouter });
  fireEvent.change(screen.getAllByLabelText('settings.numbering.width')[0]!, {
    target: { value: '13' },
  });
  expect(screen.getByRole('button', { name: 'actions.save' })).toBeDisabled();
  expect(screen.getByRole('alert')).toBeVisible();
});

it('marks a defaulted threshold without blocking its correction', () => {
  fallbackFields.push('thresholds.auditDays');
  render(<ReminderSettingsPage />, { wrapper: MemoryRouter });
  const input = screen.getByLabelText('settings.thresholds.auditDays');
  expect(input.parentElement).toHaveTextContent('settings.validation.fallback');
  expect(screen.getAllByText('settings.validation.fallback')).toHaveLength(1);
  fireEvent.change(input, { target: { value: '90' } });
  fireEvent.click(screen.getAllByRole('button', { name: 'actions.save' })[1]!);
  expect(saves).toEqual([['thresholds', { ...THRESHOLDS, auditDays: 90 }]]);
});
