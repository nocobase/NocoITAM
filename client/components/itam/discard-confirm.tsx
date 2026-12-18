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
 * What a reader can change in a dialog: its fields and the widgets that keep
 * their value outside one — a select's or a picker's trigger text, a
 * checkbox's or switch's checked state, a pressed toggle.
 */
const CONTROLS =
  'input, textarea, select, [role="combobox"], [role="checkbox"], [role="switch"], [role="radio"], [aria-pressed], [aria-haspopup]';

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
  if (
    control instanceof HTMLTextAreaElement ||
    control instanceof HTMLSelectElement
  )
    return control.value;
  return `${control.getAttribute('aria-checked') ?? control.getAttribute('aria-pressed') ?? ''}:${control.textContent ?? ''}`;
}

export interface DiscardConfirm {
  /** Spread on the dialog's content: it watches the reader's input there. */
  readonly contentProps: {
    readonly ref: (element: HTMLElement | null) => void;
    readonly onKeyDownCapture: (event: SyntheticEvent) => void;
    readonly onPointerDownCapture: (event: SyntheticEvent) => void;
    readonly onInputCapture: (event: SyntheticEvent) => void;
    readonly onChangeCapture: (event: SyntheticEvent) => void;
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
 * Each control counts with the value it had just before the reader first
 * touched the dialog after it appeared — a key or a pointer, not focus, so a
 * picker still loading its label or a value the dialog fills in itself is not
 * the reader's input — and a value changed back again is not a change. A
 * control that appears later (a tab, a line added) is taken when the reader
 * next touches the dialog. `dirty` adds what no control shows (uploaded
 * files). A save closes the dialog through its caller, never through here.
 */
export function useDiscardConfirm({
  open,
  onClose,
  dirty,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly dirty?: boolean;
}): DiscardConfirm {
  const { t } = useTranslation();
  const contentRef = useRef<HTMLElement | null>(null);
  const baselineRef = useRef(new Map<Element, string>());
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
    editedRef.current = false;
  }, [open]);

  const inside = (event: SyntheticEvent): boolean =>
    event.target instanceof Node &&
    Boolean(contentRef.current?.contains(event.target));
  const touch = (event: SyntheticEvent): void => {
    const content = contentRef.current;
    if (!content || !inside(event)) return;
    for (const control of content.querySelectorAll(CONTROLS))
      if (!baselineRef.current.has(control))
        baselineRef.current.set(control, controlValue(control));
  };
  const edit = (event: SyntheticEvent): void => {
    // A change with no touch before it (the browser's autofill).
    if (
      inside(event) &&
      event.target instanceof Element &&
      !baselineRef.current.has(event.target)
    )
      editedRef.current = true;
  };
  const isDirty = (): boolean =>
    Boolean(dirty) ||
    editedRef.current ||
    // A control gone since (a tab switched away) still counts with what the
    // reader left in it.
    [...baselineRef.current].some(
      ([control, before]) => controlValue(control) !== before,
    );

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
    },
    requestClose: () => {
      if (open && isDirty()) setAsking(true);
      else onClose();
    },
    confirmation,
  };
}
