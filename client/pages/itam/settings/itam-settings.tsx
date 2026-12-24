import { useSettingErrors } from './use-setting-errors';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { Navigate, useSearchParams } from 'react-router';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useItamSettings, type ItamSettings } from '@/lib/itam/api';
import { DISPOSALS_PATH } from '@/lib/itam/operations';
import { PURCHASE_ORDERS_PATH } from '@/lib/itam/procurement';

import { ApproverRangeCard } from './approver-range-card';
import { SettingError, SettingsCard } from './settings-parts';
import { useSave } from './use-settings-save';
import { SettingsModulePage } from '../../settings/settings-module-page.js';

/**
 * Where a link written before the settings became one page (`?tab=`) now
 * goes: each of those tabs is a tab of 设置 of its own (2026-10-16).
 */
const MOVED: Readonly<Record<string, string>> = {
  deviceSync: '/settings/mdm',
  // On the Agents page's 表单整理 since 2026-12-11.
  receiptAgent: '/agents/forms',
};

/**
 * 设置 → 基本设置 (通用 until 2026-12-22): the currency, how dates read and
 * the language every Agent but the conversations writes in, and whom a
 * submitter may ask to approve a purchase or a disposal (the 流程 tab's
 * until 2026-12-22, whose flowcharts went with it). 提醒阈值 and
 * 编号规则 are tabs of their own since then, and 入职建议 is a card on the
 * Agents page.
 */
export default function ItamSettingsPage(): ReactElement {
  const { t } = useTranslation();
  const settings = useItamSettings();
  const [params] = useSearchParams();
  const moved = MOVED[params.get('tab') ?? ''];
  if (moved) return <Navigate to={moved} replace />;
  return (
    <SettingsModulePage>
      <div className='space-y-6'>
        {settings.data ? <GeneralCard value={settings.data.general} /> : null}
        <ApproverRangeCard
          path={PURCHASE_ORDERS_PATH}
          title={t('settings.approvers.purchases')}
        />
        <ApproverRangeCard
          path={DISPOSALS_PATH}
          title={t('settings.approvers.disposals')}
        />
      </div>
    </SettingsModulePage>
  );
}

function GeneralCard({
  value,
}: {
  readonly value: ItamSettings['general'];
}): ReactElement {
  const { t } = useTranslation();
  const save = useSave('general');
  const [draft, setDraft] = useState(value);
  const { errors, warning } = useSettingErrors('general', draft);
  return (
    <SettingsCard
      invalid={Object.keys(errors).length > 0}
      onSave={() => save.mutate(draft)}
      saving={save.isPending}
      error={save.error}
      saved={save.isSuccess}
    >
      <div className='grid items-start gap-3 sm:grid-cols-2'>
        {(['currency', 'timeZone', 'dateFormat'] as const).map((key) => (
          <div key={key} className='grid gap-1.5'>
            <Label htmlFor={`general-${key}`}>
              {t(`settings.general.${key}`)}
            </Label>
            <Input
              id={`general-${key}`}
              aria-invalid={!!errors[key]}
              value={draft[key]}
              onChange={(event) =>
                setDraft({ ...draft, [key]: event.target.value })
              }
            />
            <SettingError message={errors[key]} warning={warning(key)} />
          </div>
        ))}
        {/* The language the models write in (2026-10-20): the
            deployment's by default, the same for every reader. */}
        <div className='grid gap-1.5'>
          <Label htmlFor='general-aiLanguage'>
            {t('settings.general.aiLanguage')}
          </Label>
          <Select
            value={draft.aiLanguage ?? 'auto'}
            onValueChange={(next) =>
              setDraft({
                ...draft,
                aiLanguage: next as NonNullable<
                  ItamSettings['general']['aiLanguage']
                >,
              })
            }
          >
            <SelectTrigger id='general-aiLanguage' className='w-full'>
              <SelectValue>
                {(value: string) => t(`settings.general.aiLanguages.${value}`)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(['auto', 'zh-CN', 'en-US'] as const).map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`settings.general.aiLanguages.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SettingError warning={warning('aiLanguage')} />
          <p className='text-xs text-muted-foreground'>
            {t('settings.general.aiLanguageHint')}
          </p>
        </div>
      </div>
    </SettingsCard>
  );
}
