import { useSettingErrors } from './use-setting-errors';
import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useItamSettings, type ItamSettings } from '@/lib/itam/api';

import { SettingError, SettingsCard } from './settings-parts';
import { useSave } from './use-settings-save';
import { SettingsModulePage } from '../../settings/settings-module-page.js';

/** 设置 → 编号规则: how records are numbered, a tab since 2026-12-22. */
export default function NumberingSettingsPage(): ReactElement {
  const settings = useItamSettings();
  return (
    <SettingsModulePage>
      {settings.data ? <NumberingCard value={settings.data.numbering} /> : null}
    </SettingsModulePage>
  );
}

function NumberingCard({
  value,
}: {
  readonly value: ItamSettings['numbering'];
}): ReactElement {
  const { t } = useTranslation();
  const save = useSave('numbering');
  const [draft, setDraft] = useState(value);
  const { errors, warning } = useSettingErrors('numbering', draft);
  return (
    <SettingsCard
      invalid={Object.keys(errors).length > 0}
      description={t('settings.numbering.description')}
      onSave={() => save.mutate(draft)}
      saving={save.isPending}
      error={save.error}
      saved={save.isSuccess}
    >
      <div className='space-y-3'>
        {Object.entries(draft).map(([kind, rule]) => (
          <div
            key={kind}
            className='grid items-start gap-2 sm:grid-cols-[8rem_1fr_7rem_9rem]'
          >
            <span className='text-sm font-medium'>
              {t(`settings.numbering.kinds.${kind}`)}
            </span>
            <div className='grid gap-1'>
              <Label htmlFor={`numbering-${kind}-prefix`} className='text-xs'>
                {t('settings.numbering.prefix')}
              </Label>
              <Input
                id={`numbering-${kind}-prefix`}
                aria-invalid={!!errors[kind + '.prefix']}
                value={rule.prefix}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    [kind]: { ...rule, prefix: event.target.value },
                  })
                }
              />
              <SettingError
                message={errors[kind + '.prefix']}
                warning={warning(kind + '.prefix')}
              />
            </div>
            <div className='grid gap-1'>
              <Label htmlFor={`numbering-${kind}-width`} className='text-xs'>
                {t('settings.numbering.width')}
              </Label>
              <Input
                id={`numbering-${kind}-width`}
                type='number'
                min={1}
                max={12}
                aria-invalid={!!errors[kind + '.width']}
                value={Number.isFinite(rule.width) ? rule.width : ''}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    [kind]: { ...rule, width: event.target.valueAsNumber },
                  })
                }
              />
              <SettingError
                message={errors[kind + '.width']}
                warning={warning(kind + '.width')}
              />
            </div>
            <div className='grid gap-1'>
              <Label htmlFor={`numbering-${kind}-start`} className='text-xs'>
                {t('settings.numbering.start')}
              </Label>
              <Input
                id={`numbering-${kind}-start`}
                type='number'
                min={1}
                aria-invalid={!!errors[kind + '.start']}
                value={Number.isFinite(rule.start) ? rule.start : ''}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    [kind]: { ...rule, start: event.target.valueAsNumber },
                  })
                }
              />
              <SettingError
                message={errors[kind + '.start']}
                warning={warning(kind + '.start')}
              />
            </div>
          </div>
        ))}
      </div>
    </SettingsCard>
  );
}
