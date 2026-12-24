import { useSettingErrors } from './use-setting-errors';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { useItamSettings, type ItamSettings } from '@/lib/itam/api';

import { NumberField, SettingsCard } from './settings-parts';
import { useSave } from './use-settings-save';
import { SettingsModulePage } from '../../settings/settings-module-page.js';

type Thresholds = ItamSettings['thresholds'];

/** The thresholds by what they are about, a card each. */
const GROUPS = {
  expiry: ['warrantyDays', 'maintenanceExpiryDays', 'subscriptionExpiryDays'],
  usage: ['idleDays', 'auditDays', 'idleSeatRatio', 'defaultStockMinimum'],
  onboarding: ['onboardingPrepDays', 'purchaseLeadDays'],
} as const satisfies Record<string, readonly (keyof Thresholds)[]>;

type Group = keyof typeof GROUPS;

/** 设置 → 提醒阈值: when a reminder is raised, a tab since 2026-12-22. */
export default function ReminderSettingsPage(): ReactElement {
  const settings = useItamSettings();
  return (
    <SettingsModulePage>
      {settings.data ? (
        <ThresholdCards value={settings.data.thresholds} />
      ) : null}
    </SettingsModulePage>
  );
}

/**
 * A card per group. The thresholds are one document, so a card saves its own
 * numbers over the saved ones, never another card's unsaved edits, and the
 * cards save one at a time: the next starts from what the last one stored.
 */
function ThresholdCards({
  value,
}: {
  readonly value: Thresholds;
}): ReactElement {
  const { t } = useTranslation();
  const save = useSave('thresholds');
  const [draft, setDraft] = useState(value);
  const { errors, warning } = useSettingErrors('thresholds', draft);
  const [last, setLast] = useState<Group>();
  const submit = (group: Group) => {
    setLast(group);
    save.mutate({
      ...value,
      ...Object.fromEntries(GROUPS[group].map((key) => [key, draft[key]])),
    });
  };
  return (
    <div className='flex flex-col gap-6'>
      {(Object.keys(GROUPS) as Group[]).map((group) => (
        <SettingsCard
          invalid={GROUPS[group].some((key) => !!errors[key])}
          key={group}
          title={t(`settings.thresholdGroups.${group}`)}
          onSave={() => submit(group)}
          saving={save.isPending}
          error={last === group ? save.error : null}
          saved={last === group && save.isSuccess}
        >
          <div className='grid gap-3 sm:grid-cols-2'>
            {GROUPS[group].map((key) => {
              // The idle ratio is stored as a fraction and edited as a
              // percentage (2026-10-28): 30 %, not 0.3.
              const percent = key === 'idleSeatRatio';
              return (
                <NumberField
                  key={key}
                  invalidMessage={errors[key]}
                  warning={warning(key)}
                  id={`threshold-${key}`}
                  label={t(`settings.thresholds.${key}`)}
                  hint={t(`settings.thresholdHints.${key}`, {
                    defaultValue: '',
                  })}
                  value={
                    percent
                      ? Number((draft[key] * 100).toFixed(10))
                      : draft[key]
                  }
                  step={1}
                  unit={percent ? '%' : undefined}
                  onChange={(next) =>
                    setDraft({ ...draft, [key]: percent ? next / 100 : next })
                  }
                />
              );
            })}
          </div>
        </SettingsCard>
      ))}
    </div>
  );
}
