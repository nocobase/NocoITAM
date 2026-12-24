import { inventoryTotal } from './inventory-input.js';
import { z } from 'zod';

// Shared with the settings tabs. Each document, including each numbering
// rule, accepts a patch, but unknown fields never become stored settings.
const days = z.int().min(0).max(3650);
const reviewDays = z.int().min(1).max(3650);
const rule = z
  .strictObject({
    prefix: z.string().max(32),
    width: z.int().min(1).max(12),
    start: z.int().min(1).max(999999999),
  })
  .partial();
const timeZone = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .refine((zone) => {
    if (/^[+-]/.test(zone)) return false;
    try {
      new Intl.DateTimeFormat('en', { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }, 'Unknown time zone');

export const settingsSchemas = {
  general: z
    .strictObject({
      currency: z.string().trim().min(1).max(8),
      timeZone,
      dateFormat: z.string().trim().min(1).max(64),
      aiLanguage: z.enum(['auto', 'zh-CN', 'en-US']),
    })
    .partial(),
  thresholds: z
    .strictObject({
      warrantyDays: days,
      maintenanceExpiryDays: days,
      subscriptionExpiryDays: days,
      idleDays: days,
      auditDays: days,
      idleSeatRatio: z.number().min(0).max(1),
      defaultStockMinimum: inventoryTotal,
      onboardingPrepDays: days,
      purchaseLeadDays: days,
    })
    .partial(),
  numbering: z
    .strictObject({
      device: rule,
      purchaseOrder: rule,
      disposal: rule,
      repair: rule,
    })
    .partial(),
  deviceSync: z
    .strictObject({
      staleDays: reviewDays,
      recentDays: reviewDays,
      managedCategoryIds: z.array(z.string().trim().min(1).max(64)).max(10000),
      ignorePersonal: z.boolean(),
    })
    .partial(),
  ai: z
    .strictObject({
      businessNotes: z.string().max(100000),
      onboardingAdvice: z.boolean(),
      assistantDock: z.boolean(),
      builtInEmployeesDisabled: z.boolean(),
      offeredSkills: z.array(z.string().min(1).max(255)).max(10000).nullable(),
    })
    .partial(),
};
