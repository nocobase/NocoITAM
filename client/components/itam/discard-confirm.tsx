import { useTranslation } from '@nocobase/i18n/client';
import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type SyntheticEvent,
} from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/**
 * Where a dialog gives no `values`: its native fields, whose value is what
 * is saved. A picker's or a select's trigger text is a label that may still
 * be loading, not a value, so it never counts here.
 */
const CONTROLS = 'input, textarea, select';

function controlValue(control: Element): string {
  if (control instanceof HTMLInputElement) {
    if (control.type === 'checkbox' || control.type === 'radio')
      return String(control.checked);
    if (control.type === 'file')
      return [...(control.files ?? [])]
        .map((file) => `${file.name}:${file.size}`)
        .join('|');
    return control.value;
  }
  return (control as HTMLTextAreaElement | HTMLSelectElement).value;
}

/**
 * A stable reading of what a dialog would save, for comparing two of them.
 * An emptied field reads as one never filled: '' and null are no value.
 */
function snapshot(values: unknown): string {
  return JSON.stringify(values, (_key, value: unknown) =>
    value === '' || value === null
      ? undefined
      : value instanceof File
        ? `file:${value.name}:${value.size}:${value.lastModified}`
        : value instanceof Set
          ? [...(value as Set<unknown>)]
          : value instanceof Map
            ? [...(value as Map<unknown, unknown>)]
            : value,
  );
}

export interface DiscardConfirm {
  /** Spread on the dialog's content: it watches the reader's input there. */
  readonly contentProps: {
    readonly ref: (element: HTMLElement | null) => void;
    readonly onKeyDownCapture: (event: SyntheticEvent) => void;
    readonly onPointerDownCapture: (event: SyntheticEvent) => void;
    readonly onInputCapture: (event: SyntheticEvent) => void;
    readonly onChangeCapture: (event: SyntheticEvent) => void;
    readonly onDragEnterCapture: (event: SyntheticEvent) => void;
  };
  /** Every way out but a save: 取消, ×, Esc and a click outside. */
  readonly requestClose: () => void;
  /**
   * The "Discard changes?" question, rendered inside the dialog's content so
   * it is a dialog nested in that one: answering it is no press outside.
   */
  readonly confirmation: ReactElement;
}

/**
 * Guideline T3.9 for an in-page dialog (a route overlay has `DiscardScope`):
 * once the reader has changed something in it, closing it without saving asks
 * "Discard changes?" first, and 继续编辑 keeps the dialog and its input.
 *
 * A dialog that holds its input in state passes it as `values` — ids for a
 * reference, the chosen ids for a multiple choice, a dropped file — and is
 * changed when they differ from what they were just before the reader first
 * touched the dialog after it appeared (a key, a pointer or a drag, not
 * focus): a value the dialog fills in itself before then is not the reader's
 * input, and a value changed back again is not a change.
 *
 * Without `values` the dialog's native fields stand in, each taken with its
 * value when the reader touches the dialog; a field that appears later (a
 * tab, a line added) is taken at the next touch. `dirty` adds what neither
 * shows (uploaded files). A save closes the dialog through its caller, never
 * through here.
 */
export function useDiscardConfirm({
  open,
  onClose,
  values,
  dirty,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  /** What the dialog would save; compared, not read, so any shape will do. */
  readonly values?: unknown;
  readonly dirty?: boolean;
}): DiscardConfirm {
  const { t } = useTranslation();
  const contentRef = useRef<HTMLElement | null>(null);
  const baselineRef = useRef(new Map<Element, string>());
  const valuesBaselineRef = useRef<string | undefined>(undefined);
  const byValues = values !== undefined;
  const editedRef = useRef(false);
  const [asking, setAsking] = useState(false);
  // A dialog its caller closed or opened meanwhile asks nothing.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setAsking(false);
  }
  useEffect(() => {
    // A new session starts clean.
    baselineRef.current = new Map();
    valuesBaselineRef.current = undefined;
    editedRef.current = false;
  }, [open]);

  const inside = (event: SyntheticEvent): boolean =>
    event.target instanceof Node &&
    Boolean(contentRef.current?.contains(event.target));
  const touch = (event: SyntheticEvent): void => {
    const content = contentRef.current;
    if (!content || !inside(event)) return;
    if (byValues) {
      valuesBaselineRef.current ??= snapshot(values);
      return;
    }
    for (const control of content.querySelectorAll(CONTROLS))
      if (!baselineRef.current.has(control))
        baselineRef.current.set(control, controlValue(control));
  };
  const edit = (event: SyntheticEvent): void => {
    // A change with no touch before it (the browser's autofill): this
    // capture runs before the field's own handler, so `values` is still what
    // the dialog held before it.
    if (byValues) {
      if (inside(event)) valuesBaselineRef.current ??= snapshot(values);
      return;
    }
    if (
      inside(event) &&
      event.target instanceof Element &&
      !baselineRef.current.has(event.target)
    )
      editedRef.current = true;
  };
  const isDirty = (): boolean =>
    Boolean(dirty) ||
    (byValues
      ? valuesBaselineRef.current !== undefined &&
        snapshot(values) !== valuesBaselineRef.current
      : editedRef.current ||
        // A control gone since (a tab switched away) still counts with what the
        // reader left in it.
        [...baselineRef.current].some(
          ([control, before]) => controlValue(control) !== before,
        ));

  const confirmation = (
    <AlertDialog open={asking} onOpenChange={setAsking}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('routeOverlay.discardTitle', {
              defaultValue: 'Discard changes?',
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('routeOverlay.discardDescription', {
              defaultValue:
                'Your changes have not been saved and will be lost.',
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            {t('routeOverlay.keepEditing', { defaultValue: 'Keep editing' })}
          </AlertDialogCancel>
          <AlertDialogAction
            variant='destructive'
            onClick={() => {
              setAsking(false);
              onClose();
            }}
          >
            {t('routeOverlay.discard', { defaultValue: 'Discard' })}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return {
    contentProps: {
      ref: (element) => {
        contentRef.current = element;
      },
      onKeyDownCapture: touch,
      onPointerDownCapture: touch,
      onInputCapture: edit,
      onChangeCapture: edit,
      onDragEnterCapture: touch,
    },
    requestClose: () => {
      if (open && isDirty()) setAsking(true);
      else onClose();
    },
    confirmation,
  };
}
