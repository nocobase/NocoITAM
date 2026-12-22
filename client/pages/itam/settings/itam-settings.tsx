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
import { Switch } from '@/components/ui/switch';
import { useItamSettings, type ItamSettings } from '@/lib/itam/api';

import { SettingsCard } from './settings-parts';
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
 * 设置 → 通用: the basics and what Asset Steward does in the background, each
 * card saved by its own button (after NocoCRM's General tab, 2026-10-16).
 * 提醒阈值 and 编号规则 are tabs of their own since 2026-12-22.
 */
export default function ItamSettingsPage(): ReactElement {
  const settings = useItamSettings();
  const [params] = useSearchParams();
  const moved = MOVED[params.get('tab') ?? ''];
  if (moved) return <Navigate to={moved} replace />;
  return (
    <SettingsModulePage>
      {settings.data ? (
        <div className='flex flex-col gap-6'>
          <GeneralCard value={settings.data.general} />
          <AiCard value={settings.data.ai} />
        </div>
      ) : null}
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
  return (
    <SettingsCard
      title={t('settings.general.title')}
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
              value={draft[key]}
              onChange={(event) =>
                setDraft({ ...draft, [key]: event.target.value })
              }
            />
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
          <p className='text-xs text-muted-foreground'>
            {t('settings.general.aiLanguageHint')}
          </p>
        </div>
      </div>
    </SettingsCard>
  );
}

function AiCard({
  value,
}: {
  readonly value: ItamSettings['ai'];
}): ReactElement {
  const { t } = useTranslation();
  const save = useSave('ai');
  const [draft, setDraft] = useState(value);
  return (
    <SettingsCard
      title={t('settings.ai.title')}
      description={t('settings.ai.description')}
      onSave={() => save.mutate(draft)}
      saving={save.isPending}
      error={save.error}
      saved={save.isSuccess}
    >
      {/* 业务说明 moved to its own page, AI → 业务说明 (2026-10-16). */}
      <div className='flex items-start justify-between gap-4'>
        <div className='grid gap-1'>
          <Label htmlFor='ai-onboarding-advice'>
            {t('settings.ai.onboardingAdvice')}
          </Label>
          <p className='text-xs text-muted-foreground'>
            {t('settings.ai.onboardingAdviceHint')}
          </p>
        </div>
        <Switch
          id='ai-onboarding-advice'
          checked={draft.onboardingAdvice !== false}
          onCheckedChange={(checked) =>
            setDraft({ ...draft, onboardingAdvice: checked })
          }
        />
      </div>
      {/* The ask box at the bottom of pages is on Asset Steward's page of
          the Agents page since 2026-12-11. */}
    </SettingsCard>
  );
}
