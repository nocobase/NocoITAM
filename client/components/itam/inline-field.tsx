import { useTranslation } from '@nocobase/i18n/client';
import { useRef, useState, type ReactElement, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { invalidWebsite, type FieldDefinition } from '@/lib/itam/fields';
import { isDemoReadOnlyError } from '@/lib/itam/demo-errors';
import { errorMessage, text } from '@/lib/itam/format';
import { cn } from '@/lib/utils';

import { FieldActions } from './field-actions.js';
import { FieldInput } from './field-input.js';
import { LongTextField } from './long-text-field.js';

export interface InlineFieldProps {
  readonly field: FieldDefinition;
  readonly value: unknown;
  readonly display: ReactNode;
  readonly onSave: (value: unknown) => Promise<void>;
  readonly editable?: boolean;
  readonly recordId?: string;
  /**
   * An editor of the page's own for a value no generic input fits (an audit's
   * scope, a list of people). It is finished by hand like any composite
   * control: 保存 commits the draft, 取消 puts it back.
   */
  readonly renderInput?: (
    draft: unknown,
    onChange: (next: unknown) => void,
  ) => ReactNode;
}

/**
 * Hover hints editability, double-click edits in place, blur or Enter saves.
 * A single click still selects text as the spec requires.
 */
export function InlineField({
  field,
  value,
  display,
  onSave,
  editable = true,
  recordId,
  renderInput,
}: InlineFieldProps): ReactElement {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<unknown>(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  // Set in the same moment a save starts, before `saving` has rendered: a
  // second Enter saves nothing again, and a dismiss that follows a change
  // does not close the editor mid-save.
  const savingRef = useRef(false);

  const saveFailed = (caught: unknown) => {
    if (isDemoReadOnlyError(caught)) {
      setDraft(value);
      setError(undefined);
      setEditing(false);
    } else {
      setError(errorMessage(caught));
    }
  };

  const startEditing = () => {
    // A write-only field shows a mask, never its value: the editor starts
    // empty so a save can never write the mask back.
    setDraft(field.writeOnly ? '' : value);
    setError(undefined);
    setEditing(true);
  };

  const commit = async () => {
    if (savingRef.current) return;
    // Leaving a write-only field empty means "unchanged", not "clear it".
    if (field.writeOnly && (draft === '' || draft === undefined)) {
      setEditing(false);
      return;
    }
    if (JSON.stringify(draft ?? null) === JSON.stringify(value ?? null)) {
      setEditing(false);
      return;
    }
    if (invalidWebsite(field, draft)) {
      setError(t('serverErrors.messages.Enter a valid HTTP or HTTPS URL'));
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await onSave(draft);
      setEditing(false);
    } catch (caught) {
      saveFailed(caught);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // A long text reads and edits in a pop-up beside the column, as NocoCRM's
  // record pages do, rather than unfolding into the column.
  if (field.type === 'textarea' && !renderInput && !field.writeOnly)
    return (
      <LongTextField
        value={text(value)}
        label={t(field.label)}
        editable={editable}
        onSave={onSave}
      />
    );

  if (!editable)
    return (
      <FieldActions copy={!field.writeOnly}>
        <div className='min-w-0'>{display}</div>
      </FieldActions>
    );

  if (editing) {
    /**
     * A control built from several parts — a set of checkboxes, a recipient
     * named either way, an answer with the choice it calls for — is only an
     * answer once every part is given, so it is finished by hand: leaving
     * it changes nothing and 取消 puts it back. A control that edits one
     * value saves as soon as it is chosen, and a text field on blur.
     */
    const composite =
      Boolean(renderInput) ||
      field.type === 'multiselect' ||
      Boolean(field.dependent) ||
      Boolean(field.alternateField) ||
      // An amount with its currency: picking the currency opens a list in a
      // pop-up, which takes the focus, so leaving the amount cannot save.
      Boolean(field.currencyField);
    const immediate =
      !composite &&
      (field.type === 'boolean' ||
        field.type === 'select' ||
        field.type === 'reference' ||
        field.type === 'currency' ||
        // A position is picked from its department's list.
        Boolean(field.positionOf) ||
        // A date is picked from a calendar, and the pick is the answer.
        field.type === 'date');
    // A write-only field cannot be emptied by leaving the editor empty —
    // that means "unchanged" — so clearing it is its own control, beside
    // the input: an input is inline, so a control after it would flow past
    // its right edge and out of a table cell.
    const clearable = Boolean(field.writeOnly && value);
    const input = renderInput ? (
      renderInput(draft, setDraft)
    ) : (
      <FieldInput
        field={field}
        value={draft}
        onChange={(next) => {
          if (immediate) {
            // Selection controls have no meaningful blur; save on change.
            if (savingRef.current) return;
            savingRef.current = true;
            setSaving(true);
            setError(undefined);
            setDraft(next);
            void Promise.resolve()
              .then(() => onSave(next))
              .then(
                () => setEditing(false),
                (caught: unknown) => {
                  // A refused choice snaps back to the saved value so the
                  // control never shows a state the record does not have.
                  setDraft(value);
                  saveFailed(caught);
                },
              )
              .finally(() => {
                savingRef.current = false;
                setSaving(false);
              });
            return;
          }
          if (error) setError(undefined);
          setDraft(next);
        }}
        autoFocus
        disabled={saving}
        excludeId={recordId}
        onBlur={immediate || composite ? undefined : () => void commit()}
        onDismiss={
          immediate
            ? () => {
                if (savingRef.current) return;
                setDraft(value);
                setEditing(false);
              }
            : undefined
        }
      />
    );
    return (
      <div
        className='space-y-1'
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setDraft(value);
            setEditing(false);
          }
          // Enter saves from a text input only. On a picker it opens the
          // list or takes the choice, which saves by itself; on a button it
          // presses the button.
          if (
            event.key === 'Enter' &&
            !immediate &&
            event.target instanceof HTMLInputElement &&
            event.currentTarget.contains(event.target)
          ) {
            event.preventDefault();
            void commit();
          }
        }}
      >
        {clearable ? (
          <div className='flex items-center gap-1'>
            <div className='min-w-0 flex-1'>{input}</div>
            <Button
              type='button'
              variant='ghost'
              className='text-destructive'
              disabled={saving}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                savingRef.current = true;
                setSaving(true);
                void Promise.resolve()
                  .then(() => onSave(null))
                  .then(() => setEditing(false), saveFailed)
                  .finally(() => {
                    savingRef.current = false;
                    setSaving(false);
                  });
              }}
            >
              {t('actions.clear')}
            </Button>
          </div>
        ) : (
          input
        )}
        {composite ? (
          <div className='flex gap-2'>
            <Button
              type='button'
              disabled={saving}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void commit()}
            >
              {t('actions.save')}
            </Button>
            <Button
              type='button'
              variant='ghost'
              disabled={saving}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setDraft(value);
                setEditing(false);
              }}
            >
              {t('actions.cancel')}
            </Button>
          </div>
        ) : null}
        {error ? <p className='text-xs text-destructive'>{error}</p> : null}
      </div>
    );
  }

  return (
    <FieldActions onEdit={startEditing} copy={!field.writeOnly}>
      <div
        role='button'
        tabIndex={0}
        title={t('common.doubleClickToEdit')}
        className={cn(
          '-mx-1.5 -my-0.5 min-w-0 rounded-md px-1.5 py-0.5 transition-colors hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none',
        )}
        onDoubleClick={startEditing}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === 'F2') startEditing();
        }}
      >
        {display}
      </div>
    </FieldActions>
  );
}
