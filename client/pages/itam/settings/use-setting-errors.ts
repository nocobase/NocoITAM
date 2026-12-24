import { settingsSchemas } from '../../../../server/providers/itam/settings-schema.js';
import { useItamSettings } from '@/lib/itam/api';
import { useTranslation } from '@nocobase/i18n/client';
export function useSettingErrors(
  key: keyof typeof settingsSchemas,
  draft: unknown,
) {
  const { t } = useTranslation();
  const result = settingsSchemas[key].safeParse(draft);
  const errors: Record<string, string> = {};
  for (const issue of result.error?.issues ?? []) {
    const path = issue.path.join('.');
    const field = String(issue.path.at(-1));
    const chars = (range: string) =>
      t('settings.validation.characters', { range });
    const integer = (range: string) =>
      t('settings.validation.integer', { range });
    switch (field) {
      case 'currency':
        errors[path] = chars('1–8');
        break;
      case 'dateFormat':
        errors[path] = chars('1–64');
        break;
      case 'timeZone':
        errors[path] = t('settings.validation.zone');
        break;
      case 'prefix':
        errors[path] = chars('0–32');
        break;
      case 'width':
        errors[path] = integer('1–12');
        break;
      case 'start':
        errors[path] = integer('1–999999999');
        break;
      case 'defaultStockMinimum':
        errors[path] = integer('0–1000000');
        break;
      case 'idleSeatRatio':
        errors[path] = t('settings.validation.percent');
        break;
      default:
        if (key === 'deviceSync' && issue.path[0] === 'managedCategoryIds')
          errors.managedCategoryIds = t('settings.validation.categories');
        else errors[path] = integer(key === 'deviceSync' ? '1–3650' : '0–3650');
    }
  }
  const fallbackFields = useItamSettings().data?.fallbackFields;
  const warning = (field: string) =>
    fallbackFields?.includes(key + '.' + field)
      ? t('settings.validation.fallback')
      : undefined;
  return { errors, warning };
}
