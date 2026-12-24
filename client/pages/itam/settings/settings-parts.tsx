import { useTranslation } from '@nocobase/i18n/client';
import { Save } from 'lucide-react';
import type { ReactElement } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import { apiErrorBody } from '@/lib/itam/api';
import { isDemoReadOnlyError } from '@/lib/itam/demo-errors';
import { errorMessage } from '@/lib/itam/format';

export function SettingError({
  message,
  warning,
}: {
  readonly message?: string;
  readonly warning?: string;
}) {
  return message ? (
    <p role='alert' className='text-xs text-destructive'>
      {message}
    </p>
  ) : warning ? (
    <p role='status' className='text-xs text-muted-foreground'>
      {warning}
    </p>
  ) : null;
}

/**
 * What the settings tabs that edit ITAM's settings documents share: the card
 * a document is edited on, and a number with what it decides. Saving one
 * is `useSave` (use-settings-save.ts).
 */
export function SettingsCard({
  title,
  description,
  children,
  onSave,
  invalid,
  saving,
  error,
  saved,
}: {
  /** Left out where the tab already names the card. */
  readonly title?: string;
  readonly description?: string;
  readonly children: ReactElement | ReactElement[];
  readonly onSave: () => void;
  readonly invalid?: boolean;
  readonly saving: boolean;
  readonly error: unknown;
  readonly saved: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <Card>
      {title || description ? (
        <CardHeader>
          {title ? <CardTitle>{title}</CardTitle> : null}
          {description ? (
            <p className='text-sm text-muted-foreground'>{description}</p>
          ) : null}
        </CardHeader>
      ) : null}
      <CardContent className='space-y-4'>
        {children}
        <div className='flex items-center gap-3'>
          <Button disabled={saving || invalid} onClick={onSave}>
            <Save data-icon='inline-start' />
            {t('actions.save')}
          </Button>
          {error && !isDemoReadOnlyError(error) ? (
            <span className='text-sm text-destructive'>
              {apiErrorBody(error)?.message ?? errorMessage(error)}
            </span>
          ) : !invalid && !error && saved ? (
            <span className='text-sm text-muted-foreground'>
              {t('settings.saved')}
            </span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function NumberField({
  id,
  label,
  value,
  onChange,
  step,
  hint,
  invalidMessage,
  warning,
  unit,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly step?: number;
  /** What the number decides, in a line. A threshold's name rarely says. */
  readonly hint?: string;
  /** A unit after the number, such as %. */
  readonly invalidMessage?: string;
  readonly warning?: string;
  readonly unit?: string;
}): ReactElement {
  return (
    <div className='grid gap-1.5'>
      <Label htmlFor={id}>{label}</Label>
      {unit ? (
        <InputGroup>
          <InputGroupInput
            id={id}
            type='number'
            aria-invalid={!!invalidMessage}
            step={step ?? 1}
            value={Number.isFinite(value) ? value : ''}
            onChange={(event) => onChange(event.target.valueAsNumber)}
          />
          <InputGroupAddon align='inline-end'>
            <InputGroupText>{unit}</InputGroupText>
          </InputGroupAddon>
        </InputGroup>
      ) : (
        <Input
          id={id}
          type='number'
          aria-invalid={!!invalidMessage}
          step={step ?? 1}
          value={Number.isFinite(value) ? value : ''}
          onChange={(event) => onChange(event.target.valueAsNumber)}
        />
      )}
      <SettingError message={invalidMessage} warning={warning} />
      {hint ? <p className='text-xs text-muted-foreground'>{hint}</p> : null}
    </div>
  );
}
