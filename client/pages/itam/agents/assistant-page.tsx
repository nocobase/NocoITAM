import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Page, PageHeader } from '@/components/itam/page-header';
import { QueryState } from '@/components/itam/query-state';
import { DiscardScope } from '#components/discard-guard';
import { FeedbackForm } from '#components/feedback-form';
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
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useItamSettings, type ItamSettings } from '@/lib/itam/api';
import {
  useAssistantModels,
  useCanManageModels,
  type AssistantModels,
} from '@/lib/itam/assistant-models';

import { useSave } from '../settings/use-settings-save.js';
import { useCanSetUpAi } from './lib.js';
import { AssistantControls } from './shared.js';

/**
 * Asset Steward's page (`/agents/assistant`, 2026-12-11, after NocoCRM's
 * assistant page): its switch beside its name; for whoever may set up the
 * AI, whether pages show the ask box at their foot (the `ai.assistantDock`
 * setting); and for whoever manages the plugin's agents, the models its
 * conversations may answer with and the one a new conversation starts on,
 * which are the plugin's Chat Agents (`useAssistantModels`, 2026-12-21).
 */
export function AssistantPage(): ReactElement {
  const { t } = useTranslation();
  const admin = useCanSetUpAi();
  const manages = useCanManageModels() && admin;
  const models = useAssistantModels(manages);
  const settings = useItamSettings();
  const [error, setError] = useState<Error | null>(null);
  const ready = settings.data && (models.data || !manages);
  // The form is filled from both; either failing is said, and asked again.
  const read = {
    data: ready ? true : undefined,
    error: settings.error ?? models.error,
    isFetching: settings.isFetching || models.isFetching,
    refetch: () => {
      if (settings.error) void settings.refetch();
      if (models.error) void models.refetch();
    },
  };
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
        <QueryState query={read}>
          {settings.data && ready ? (
            <AssistantSettings
              ai={settings.data.ai}
              models={models.data}
              saveModels={models.save}
            />
          ) : (
            <Skeleton className='h-64 w-full rounded-xl' />
          )}
        </QueryState>
      ) : null}
    </Page>
  );
}

// The default model's value in the select: the first one available.
const AUTO = '';

const same = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((key) => b.includes(key));

function AssistantSettings({
  ai,
  models,
  saveModels,
}: {
  readonly ai: ItamSettings['ai'];
  /** Absent for whoever may not manage the plugin's agents. */
  readonly models: AssistantModels | undefined;
  readonly saveModels: ReturnType<typeof useAssistantModels>['save'];
}): ReactElement {
  const { t } = useTranslation();
  const saveDock = useSave('ai');
  const savedDock = ai.assistantDock !== false;
  const [dock, setDock] = useState(savedDock);
  // What was changed here; null until then, so what is saved shows.
  const [changed, setChanged] = useState<readonly string[] | null>(null);
  const [changedStart, setChangedStart] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const anchor = useComboboxAnchor();
  const savedModels = models?.picked ?? [];
  const picked = changed ?? savedModels;
  const savedStart = models?.start ?? AUTO;
  // A default no longer among those picked goes back to automatic.
  const wantedStart = changedStart ?? savedStart;
  const start = picked.includes(wantedStart) ? wantedStart : AUTO;
  const modelsDirty = !same(picked, savedModels) || start !== savedStart;
  const none = models !== undefined && !picked.length;
  const dirty = modelsDirty || dock !== savedDock;
  const edit = () => setSaved(false);
  const label = (key: string): string =>
    models?.choices.find((choice) => choice.key === key)?.label ?? key;
  const save = async (): Promise<void> => {
    setPending(true);
    setError(null);
    try {
      if (dock !== savedDock)
        await saveDock.mutateAsync({ ...ai, assistantDock: dock });
      if (modelsDirty) await saveModels(picked, start || null);
      setChanged(null);
      setChangedStart(null);
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error(String(cause)));
    } finally {
      setPending(false);
    }
  };
  return (
    // Asks before leaving with unsaved changes, as the overlays' forms do.
    <DiscardScope containerRef={null} dirty={dirty}>
      <Card>
        <CardHeader>
          <CardTitle className='text-base'>
            {t('agentsPage.settings')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <FeedbackForm
            className='grid gap-5'
            values={() => ({ picked: [...picked].sort(), start, dock })}
            savedValues={{
              picked: [...savedModels].sort(),
              start: savedStart,
              dock: savedDock,
            }}
            submitting={pending}
            onSubmit={(event) => {
              event.preventDefault();
              return save();
            }}
          >
            {error ? (
              <p className='text-sm text-destructive'>{error.message}</p>
            ) : null}
            {/* The fields two to a row (2026-12-11); the ask box
            is the `ai.assistantDock` setting (in 设置 until then), saved
            by the same button. */}
            <div className='grid gap-5 md:grid-cols-2 md:items-start'>
              {models ? (
                <>
                  <Field data-invalid={none ? true : undefined}>
                    <FieldLabel>{t('agentsPage.assistant.models')}</FieldLabel>
                    <Combobox
                      multiple
                      items={models.choices.map((choice) => choice.key)}
                      value={[...picked]}
                      itemToStringLabel={(key: string) => label(key)}
                      onValueChange={(next: string[]) => {
                        setChanged(next);
                        edit();
                      }}
                    >
                      <ComboboxChips ref={anchor}>
                        <ComboboxValue>
                          {(values: string[]) => (
                            <>
                              {values.map((key) => (
                                <ComboboxChip key={key}>
                                  {label(key)}
                                </ComboboxChip>
                              ))}
                              <ComboboxChipsInput
                                aria-label={t('agentsPage.assistant.models')}
                                aria-invalid={none ? true : undefined}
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
                    {none ? (
                      <FieldError>
                        {t('agentsPage.assistant.modelsRequired')}
                      </FieldError>
                    ) : null}
                    <FieldDescription>
                      {t('agentsPage.assistant.modelsHint')}
                    </FieldDescription>
                  </Field>
                  <Field>
                    <FieldLabel>
                      {t('agentsPage.assistant.defaultModel')}
                    </FieldLabel>
                    <Select
                      value={start}
                      onValueChange={(next) => {
                        if (typeof next !== 'string') return;
                        setChangedStart(next);
                        edit();
                      }}
                    >
                      <SelectTrigger
                        className='w-full'
                        aria-label={t('agentsPage.assistant.defaultModel')}
                      >
                        <SelectValue>
                          {start === AUTO
                            ? t('agentsPage.assistant.auto')
                            : label(start)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={AUTO}>
                          {t('agentsPage.assistant.auto')}
                        </SelectItem>
                        {picked.map((key) => (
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
                </>
              ) : null}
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
              <Button type='submit' disabled={!dirty || none || pending}>
                {t(
                  pending ? 'agentsPage.setup.saving' : 'agentsPage.setup.save',
                )}
              </Button>
            </div>
          </FeedbackForm>
        </CardContent>
      </Card>
    </DiscardScope>
  );
}
