import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Page, PageHeader } from '@/components/itam/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from '@/components/ui/combobox';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  useAssistantSetup,
  useSaveAssistant,
  type AssistantSetup,
} from '@/lib/itam/agents';

import { useItamSettings } from '@/lib/itam/api';

import { useSave } from '../settings/use-settings-save.js';
import { useCanSetUpAi, useModelLabel } from './lib.js';
import { AssistantControls } from './shared.js';

/**
 * Asset Steward's page (`/agents/assistant`, 2026-12-11, after NocoCRM's
 * assistant page): its switch beside its name; for whoever may set up the
 * AI, the models its conversations may answer with (every one until some
 * are picked), the one a new conversation starts on, and whether pages show
 * the ask box at their foot. The plugin's Chat Agents follow the models
 * picked when saved (server ai-setup.ts, `syncChatAgents`), the default's
 * named as Asset Steward.
 */
export function AssistantPage(): ReactElement {
  const { t } = useTranslation();
  const admin = useCanSetUpAi();
  const setup = useAssistantSetup(admin);
  const [error, setError] = useState<Error | null>(null);
  return (
    <Page>
      <PageHeader
        back
        title={t('ai.assistantName')}
        description={t('ai.assistantDescription')}
        actions={
          <span className='flex items-center gap-2'>
            <AssistantControls onError={setError} />
          </span>
        }
      />
      {error ? (
        <p className='text-sm text-destructive'>{error.message}</p>
      ) : null}
      {admin ? (
        setup.data ? (
          <>
            <AssistantSettings setup={setup.data} />
            <DockCard />
          </>
        ) : setup.error ? (
          <p className='text-sm text-destructive'>{setup.error.message}</p>
        ) : (
          <Skeleton className='h-64 w-full rounded-xl' />
        )
      ) : null}
    </Page>
  );
}

// The default model's value in the select: the first offered.
const AUTO = '';

function AssistantSettings({
  setup,
}: {
  readonly setup: AssistantSetup;
}): ReactElement {
  const { t } = useTranslation();
  const label = useModelLabel();
  const save = useSaveAssistant();
  const [models, setModels] = useState<readonly string[]>(setup.models);
  const [defaultModel, setDefaultModel] = useState<string>(
    setup.defaultModel ?? AUTO,
  );
  const [saved, setSaved] = useState(false);
  const anchor = useComboboxAnchor();
  const all = setup.catalog.map((model) => model.key);
  // The default is one of those picked, or of every model while none is.
  const choices = models.length
    ? all.filter((key) => models.includes(key))
    : all;
  const chosenDefault = choices.includes(defaultModel) ? defaultModel : AUTO;
  const dirty =
    models.length !== setup.models.length ||
    models.some((key) => !setup.models.includes(key)) ||
    chosenDefault !== (setup.defaultModel ?? AUTO);
  const edit = () => setSaved(false);
  const auto = setup.offered[0];
  return (
    <Card>
      <CardHeader>
        <CardTitle className='text-base'>{t('agentsPage.settings')}</CardTitle>
      </CardHeader>
      <CardContent className='grid max-w-2xl gap-5'>
        {save.error ? (
          <p className='text-sm text-destructive'>{save.error.message}</p>
        ) : null}
        <Field>
          <FieldLabel>{t('agentsPage.assistant.models')}</FieldLabel>
          <Combobox
            multiple
            items={all}
            value={[...models]}
            itemToStringLabel={(key: string) => label(key)}
            onValueChange={(next: string[]) => {
              setModels(next);
              edit();
            }}
          >
            <ComboboxChips ref={anchor}>
              <ComboboxValue>
                {(values: string[]) => (
                  <>
                    {values.map((key) => (
                      <ComboboxChip key={key}>{label(key)}</ComboboxChip>
                    ))}
                    <ComboboxChipsInput
                      aria-label={t('agentsPage.assistant.models')}
                      placeholder={
                        values.length
                          ? undefined
                          : t('agentsPage.assistant.modelsAll')
                      }
                    />
                  </>
                )}
              </ComboboxValue>
            </ComboboxChips>
            <ComboboxContent anchor={anchor}>
              <ComboboxEmpty>
                {t('agentsPage.assistant.noModels')}
              </ComboboxEmpty>
              <ComboboxList>
                {(key: string) => (
                  <ComboboxItem key={key} value={key}>
                    <span className='truncate'>{label(key)}</span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          <FieldDescription>
            {t('agentsPage.assistant.modelsHint')}
          </FieldDescription>
        </Field>
        <Field>
          <FieldLabel>{t('agentsPage.assistant.defaultModel')}</FieldLabel>
          <Select
            value={chosenDefault}
            onValueChange={(next) => {
              if (typeof next !== 'string') return;
              setDefaultModel(next);
              edit();
            }}
          >
            <SelectTrigger
              className='w-full'
              aria-label={t('agentsPage.assistant.defaultModel')}
            >
              <SelectValue>
                {chosenDefault === AUTO
                  ? t('agentsPage.assistant.auto', { model: label(auto) })
                  : label(chosenDefault)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AUTO}>
                {t('agentsPage.assistant.auto', { model: label(auto) })}
              </SelectItem>
              {choices.map((key) => (
                <SelectItem key={key} value={key}>
                  {label(key)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>
            {t('agentsPage.assistant.defaultHint')}
          </FieldDescription>
        </Field>
        <div className='flex items-center justify-end gap-3'>
          {saved && !dirty ? (
            <span role='status' className='text-xs text-muted-foreground'>
              {t('agentsPage.setup.saved')}
            </span>
          ) : null}
          <Button
            disabled={!dirty || save.isPending}
            onClick={() =>
              save.mutate(
                {
                  models,
                  defaultModel: chosenDefault === AUTO ? null : chosenDefault,
                  name: t('ai.assistantName'),
                  description: t('ai.assistantDescription'),
                },
                { onSuccess: () => setSaved(true) },
              )
            }
          >
            {t(
              save.isPending
                ? 'agentsPage.setup.saving'
                : 'agentsPage.setup.save',
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * The ask box at the foot of pages, for everyone: the `ai.assistantDock`
 * setting (设置 → 通用 until 2026-12-11), switched and saved at once.
 */
function DockCard(): ReactElement | null {
  const { t } = useTranslation();
  const settings = useItamSettings();
  const save = useSave('ai');
  const ai = settings.data?.ai;
  if (!ai) return null;
  return (
    <Card>
      <CardContent className='flex items-start justify-between gap-4'>
        <div className='grid gap-1'>
          <p className='text-sm font-medium'>
            {t('settings.ai.assistantDock')}
          </p>
          <p className='text-xs text-muted-foreground'>
            {t('settings.ai.assistantDockHint')}
          </p>
          {save.error ? (
            <p className='text-xs text-destructive'>{save.error.message}</p>
          ) : null}
        </div>
        <Switch
          aria-label={t('settings.ai.assistantDock')}
          checked={ai.assistantDock !== false}
          disabled={save.isPending}
          onCheckedChange={(assistantDock) =>
            save.mutate({ ...ai, assistantDock })
          }
        />
      </CardContent>
    </Card>
  );
}
