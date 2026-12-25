import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { QueryState } from '@/components/itam/query-state';
import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/textarea';
import {
  useAssistantSetup,
  useSaveWorkSetup,
  useWorkSetup,
  type ModelRef,
  type WorkName,
} from '@/lib/itam/agents';

import { useModelLabel } from './lib.js';
import { failureText } from '@/lib/itam/failure-text';

/**
 * How a work is set up (2026-12-11, after NocoCRM's work-agent-setup.tsx),
 * at the left of the Settings card on its page for whoever may set up the
 * AI: the model its work asks (the system's default chat model until one is
 * chosen), the skills of the library its runs follow (its method skills until
 * others are chosen; none leaves the instructions alone) and the
 * instructions every run opens with (the shipped ones until written over).
 * Restore the default goes back to the shipped skills or instructions;
 * nothing is kept until Save.
 */

// The default model's value in the select.
const DEFAULT = '';

const keyOf = (model: ModelRef | null | undefined): string =>
  model ? `${model.modelService}/${model.model}` : DEFAULT;

const same = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id) => b.includes(id));

export function WorkSetupForm({
  work,
}: {
  readonly work: WorkName;
}): ReactElement {
  const { t } = useTranslation();
  const query = useWorkSetup(work);
  const save = useSaveWorkSetup(work);
  const label = useModelLabel();
  // Every chat model of the enabled services, as `service/model`.
  const catalog =
    useAssistantSetup().data?.catalog.map((item) => item.key) ?? [];
  const [model, setModel] = useState<string | null>(null);
  const [skills, setSkills] = useState<string[] | null>(null);
  const [instructions, setInstructions] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const anchor = useComboboxAnchor();
  const setup = query.data;
  if (!setup)
    return query.error ? (
      <QueryState query={query} />
    ) : (
      <Skeleton className='h-64 w-full rounded-lg' />
    );
  const savedModel = keyOf(setup.model);
  const chosen = model ?? savedModel;
  const checked = skills ?? [...setup.skills];
  const written = instructions ?? setup.instructions;
  const dirty =
    chosen !== savedModel ||
    !same(checked, setup.skills) ||
    written !== setup.instructions;
  const edit = () => setSaved(false);
  const ownInstructions = written.trim() !== setup.defaultInstructions.trim();
  const nameOf = (id: string): string =>
    setup.library.find((skill) => skill.id === id)?.name ?? id;
  const defaultLabel = t('agentsPage.setup.defaultModel', {
    model: label(keyOf(setup.effectiveModel)),
  });
  return (
    <div className='grid gap-5'>
      {failureText(save.error) ? (
        <p className='text-sm text-destructive'>{failureText(save.error)}</p>
      ) : null}
      <Field>
        <FieldLabel>{t('agentWork.model')}</FieldLabel>
        <Select
          value={chosen}
          onValueChange={(next) => {
            if (typeof next !== 'string') return;
            setModel(next);
            edit();
          }}
        >
          <SelectTrigger className='w-full' aria-label={t('agentWork.model')}>
            <SelectValue>
              {chosen === DEFAULT ? defaultLabel : label(chosen)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={DEFAULT}>{defaultLabel}</SelectItem>
            {catalog.map((key) => (
              <SelectItem key={key} value={key}>
                {label(key)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <div className='flex items-center justify-between gap-2'>
          <FieldLabel>{t('agentWork.skill')}</FieldLabel>
          <Button
            variant='ghost'
            disabled={same(checked, setup.defaultSkills)}
            onClick={() => {
              setSkills([...setup.defaultSkills]);
              edit();
            }}
          >
            {t('agentsPage.setup.restore')}
          </Button>
        </div>
        {setup.library.length ? (
          <Combobox
            multiple
            items={setup.library.map((skill) => skill.id)}
            value={checked}
            itemToStringLabel={(id: string) => nameOf(id)}
            onValueChange={(next: string[]) => {
              setSkills(next);
              edit();
            }}
          >
            <ComboboxChips ref={anchor}>
              <ComboboxValue>
                {(values: string[]) => (
                  <>
                    {values.map((id) => (
                      <ComboboxChip key={id}>
                        <span className='font-mono'>{nameOf(id)}</span>
                      </ComboboxChip>
                    ))}
                    <ComboboxChipsInput
                      aria-label={t('agentWork.skill')}
                      placeholder={
                        values.length
                          ? undefined
                          : t('agentsPage.setup.chooseSkills')
                      }
                    />
                  </>
                )}
              </ComboboxValue>
            </ComboboxChips>
            <ComboboxContent anchor={anchor}>
              <ComboboxEmpty>
                {t('agentsPage.setup.noMatchingSkills')}
              </ComboboxEmpty>
              <ComboboxList>
                {(id: string) => (
                  <ComboboxItem key={id} value={id}>
                    <span className='truncate font-mono'>{nameOf(id)}</span>
                    {setup.defaultSkills.includes(id) ? (
                      <span className='shrink-0 rounded bg-muted px-1.5 text-xs text-muted-foreground'>
                        {t('agentsPage.setup.isDefault')}
                      </span>
                    ) : null}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        ) : (
          <p className='text-sm text-muted-foreground'>
            {t('agentsPage.setup.noSkills')}
          </p>
        )}
        <FieldDescription>
          {t(
            work === 'formCapture'
              ? 'agentsPage.setup.formSkillsHint'
              : 'agentsPage.setup.skillsHint',
          )}
        </FieldDescription>
      </Field>
      <Field>
        <div className='flex items-center justify-between gap-2'>
          <FieldLabel>{t('agentsPage.setup.instructions')}</FieldLabel>
          <Button
            variant='ghost'
            disabled={!ownInstructions}
            onClick={() => {
              setInstructions(setup.defaultInstructions);
              edit();
            }}
          >
            {t('agentsPage.setup.restore')}
          </Button>
        </div>
        <Textarea
          aria-label={t('agentsPage.setup.instructions')}
          value={written}
          onChange={(event) => {
            setInstructions(event.target.value);
            edit();
          }}
          className='max-h-[60svh] min-h-64 font-mono text-xs md:text-xs'
        />
      </Field>
      <div className='flex items-center justify-end gap-3'>
        {saved && !dirty ? (
          <span role='status' className='text-xs text-muted-foreground'>
            {t('agentsPage.setup.saved')}
          </span>
        ) : null}
        <Button
          disabled={!dirty || save.isPending}
          onClick={() => {
            const [service = '', ...rest] = chosen.split('/');
            save.mutate(
              {
                model:
                  chosen === DEFAULT
                    ? null
                    : { modelService: service, model: rest.join('/') },
                // In the library's order.
                skills: setup.library
                  .map((skill) => skill.id)
                  .filter((id) => checked.includes(id)),
                instructions:
                  written.trim() === setup.defaultInstructions.trim()
                    ? null
                    : written,
              },
              {
                onSuccess: () => {
                  setModel(null);
                  setSkills(null);
                  setInstructions(null);
                  setSaved(true);
                },
              },
            );
          }}
        >
          {t(
            save.isPending
              ? 'agentsPage.setup.saving'
              : 'agentsPage.setup.save',
          )}
        </Button>
      </div>
    </div>
  );
}
