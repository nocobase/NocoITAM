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

import { useItamSettings, type ItamSettings } from '@/lib/itam/api';

import { useSave } from '../settings/use-settings-save.js';
import { useCanSetUpAi, useModelLabel } from './lib.js';
import { AssistantControls } from './shared.js';

/**
 * Asset Steward's page (`/agents/assistant`, 2026-12-11, after NocoCRM's
 * assistant page): its switch beside its name; for whoever may set up the
 * AI, the models its conversations may answer with (every one until some
 * are picked), the one a new conversation starts on, and whether pages show
 * the ask box at their foot (the `ai.assistantDock` setting). The models
 * reach the chat through Asset Steward's scope (server ai-setup.ts); the
 * plugin's Chat Agents are left as they are, as NocoCRM leaves them.
 */
export function AssistantPage(): ReactElement {
  const { t } = useTranslation();
  const admin = useCanSetUpAi();
  const setup = useAssistantSetup(admin);
  const settings = useItamSettings();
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
          settings.data ? (
            <AssistantSettings setup={setup.data} ai={settings.data.ai} />
          ) : null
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
  ai,
}: {
  readonly setup: AssistantSetup;
  readonly ai: ItamSettings['ai'];
}): ReactElement {
  const { t } = useTranslation();
  const label = useModelLabel();
  const saveModels = useSaveAssistant();
  const saveDock = useSave('ai');
  const savedDock = ai.assistantDock !== false;
  const [dock, setDock] = useState(savedDock);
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
  const modelsDirty =
    models.length !== setup.models.length ||
    models.some((key) => !setup.models.includes(key)) ||
    chosenDefault !== (setup.defaultModel ?? AUTO);
  const dirty = modelsDirty || dock !== savedDock;
  const pending = saveModels.isPending || saveDock.isPending;
  const failure = saveModels.error ?? saveDock.error;
  const edit = () => setSaved(false);
  const auto = setup.offered[0];
  return (
    <Card>
      <CardHeader>
        <CardTitle className='text-base'>{t('agentsPage.settings')}</CardTitle>
      </CardHeader>
      <CardContent className='grid gap-5'>
        {failure ? (
          <p className='text-sm text-destructive'>{failure.message}</p>
        ) : null}
        {/* The fields two to a row (2026-12-11); the ask box
            is the `ai.assistantDock` setting (设置 → 通用 until then), saved
            by the same button. */}
        <div className='grid gap-5 md:grid-cols-2 md:items-start'>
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
          <Field>
            <FieldLabel>{t('settings.ai.assistantDock')}</FieldLabel>
            {/* The switch and what it does on one line. */}
            <div className='flex min-h-9 items-center gap-3'>
              <Switch
                aria-label={t('settings.ai.assistantDock')}
                checked={dock}
                onCheckedChange={(next) => {
                  setDock(next);
                  edit();
                }}
              />
              <FieldDescription>
                {t('settings.ai.assistantDockHint')}
              </FieldDescription>
            </div>
          </Field>
        </div>
        <div className='flex items-center justify-end gap-3'>
          {saved && !dirty ? (
            <span role='status' className='text-xs text-muted-foreground'>
              {t('agentsPage.setup.saved')}
            </span>
          ) : null}
          <Button
            disabled={!dirty || pending}
            onClick={() =>
              void Promise.all([
                modelsDirty
                  ? saveModels.mutateAsync({
                      models,
                      defaultModel:
                        chosenDefault === AUTO ? null : chosenDefault,
                    })
                  : null,
                dock !== savedDock
                  ? saveDock.mutateAsync({ ...ai, assistantDock: dock })
                  : null,
              ])
                .then(() => setSaved(true))
                // Shown above the fields from the mutation's error.
                .catch(() => undefined)
            }
          >
            {t(pending ? 'agentsPage.setup.saving' : 'agentsPage.setup.save')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
