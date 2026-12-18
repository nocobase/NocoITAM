import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { apiErrorBody } from '@/lib/itam/api';
import { isDemoReadOnlyError } from '@/lib/itam/demo-errors';
import { errorMessage } from '@/lib/itam/format';
import { cn } from '@/lib/utils';

import { useDiscardConfirm } from './discard-confirm.js';

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: ReactNode;
  /** Right after the title, on its row (the purchase order's tabs). */
  readonly titleAside?: ReactNode;
  readonly description?: ReactNode;
  readonly children?: ReactNode;
  readonly busy?: boolean;
  readonly error?: unknown;
  readonly disabled?: boolean;
  /** Blocks only the main action; the secondary one (a draft) stays open. */
  readonly confirmDisabled?: boolean;
  readonly confirmLabel?: ReactNode;
  readonly destructive?: boolean;
  readonly onConfirm: () => void;
  /** A second, less prominent way to finish (e.g. save a draft, reject). */
  readonly secondaryLabel?: ReactNode;
  readonly onSecondary?: () => void;
  /**
   * Marks the second action as the negative outcome (rejecting an approval).
   * It stays an outline button — two filled buttons beside each other read as
   * two main actions — and only its label carries the destructive colour.
   */
  readonly secondaryDestructive?: boolean;
  /**
   * False drops the footer, 取消 included — the corner's close button is
   * enough — for a step that finishes nothing yet (the purchase order's
   * AI 整理 tab, before there is a form to save).
   */
  readonly actions?: boolean;
  /**
   * `wide` for a form that carries a table, such as an order's lines;
   * `wider` for that form with a column beside it (AI 整理's result).
   */
  readonly size?: 'default' | 'form' | 'wide' | 'wider';
  /**
   * Everything the dialog's inputs hold — ids for references, the chosen ids
   * of a multiple choice, a dropped file. Closing without saving asks first
   * once they differ from what they were when the reader started; without
   * them only the dialog's native fields count (see `useDiscardConfirm`).
   */
  readonly values?: unknown;
}

/** A small dialog with optional inputs and one confirming action. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  titleAside,
  description,
  children,
  busy,
  error,
  disabled,
  confirmDisabled,
  confirmLabel,
  destructive,
  onConfirm,
  secondaryLabel,
  onSecondary,
  secondaryDestructive,
  actions = true,
  size = 'default',
  values,
}: ConfirmDialogProps): ReactElement {
  const { t } = useTranslation();
  const message =
    error && !isDemoReadOnlyError(error)
      ? (apiErrorBody(error)?.message ?? errorMessage(error))
      : undefined;
  // Guideline T3.6: the failure stands above the inputs, in view.
  const messageRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message) {
      // Centred rather than scrolled just into view, so the title above it
      // stays visible in a form that scrolls.
      messageRef.current?.focus({ preventScroll: true });
      messageRef.current?.scrollIntoView({ block: 'center' });
    }
  }, [error, message]);
  // Guideline T3.9: input typed into the dialog is not lost unasked.
  const discard = useDiscardConfirm({
    open,
    onClose: () => onOpenChange(false),
    values,
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (next) onOpenChange(true);
        else discard.requestClose();
      }}
    >
      {/* A dialog that asks for more than a sentence can outgrow a short
          window — the disposal's create form does — so it scrolls at the
          same height the record form dialog uses. */}
      <DialogContent
        {...discard.contentProps}
        className={cn(
          'max-h-[90svh] overflow-y-auto',
          size === 'wider'
            ? 'sm:max-w-5xl'
            : size === 'wide'
              ? 'sm:max-w-3xl'
              : // Two fields to a row, as a longer record form (2026-10-16).
                size === 'form'
                ? 'sm:max-w-2xl'
                : 'sm:max-w-md',
        )}
      >
        <DialogHeader>
          {titleAside ? (
            // Right after the title, and clear of the close button when it
            // wraps.
            <div className='flex flex-wrap items-center gap-x-3 gap-y-2 pr-9'>
              <DialogTitle>{title}</DialogTitle>
              {titleAside}
            </div>
          ) : (
            <DialogTitle>{title}</DialogTitle>
          )}
          {description ? (
            <DialogDescription>{description}</DialogDescription>
          ) : null}
        </DialogHeader>
        {message ? (
          <p
            ref={messageRef}
            role='alert'
            tabIndex={-1}
            className='text-sm text-destructive outline-none'
          >
            {message}
          </p>
        ) : null}
        {children ? <div className='grid gap-3'>{children}</div> : null}
        {actions ? (
          <DialogFooter>
            <Button
              variant='outline'
              disabled={busy}
              onClick={discard.requestClose}
            >
              {t('actions.cancel')}
            </Button>
            {onSecondary ? (
              <Button
                variant='outline'
                className={
                  secondaryDestructive
                    ? 'text-destructive hover:text-destructive'
                    : undefined
                }
                disabled={busy || disabled}
                onClick={onSecondary}
              >
                {secondaryLabel}
              </Button>
            ) : null}
            <Button
              variant={destructive ? 'destructive' : 'default'}
              disabled={busy || disabled || confirmDisabled}
              onClick={onConfirm}
            >
              {confirmLabel ?? t('actions.confirm')}
            </Button>
          </DialogFooter>
        ) : null}
        {discard.confirmation}
      </DialogContent>
    </Dialog>
  );
}
