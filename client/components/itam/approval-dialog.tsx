import { useTranslation } from '@nocobase/i18n/client';
import { useRef, useState } from 'react';

import { Label } from '#components/ui/label';
import { Textarea } from '#components/ui/textarea';
import { ConfirmDialog, type ConfirmDialogProps } from './confirm-dialog.js';

interface ApprovalDialogProps extends Pick<
  ConfirmDialogProps,
  'open' | 'onOpenChange' | 'description' | 'busy' | 'error' | 'children'
> {
  readonly comment: string;
  readonly setComment: (value: string) => void;
  readonly onDecide: (input: {
    operation: 'decide';
    body: { decision: 'approved' | 'rejected'; comment: string | undefined };
  }) => void;
}

/** 同意 or 驳回, in the approvals plugin's words; 驳回 says why (2026-12-23). */
export function ApprovalDialog({
  comment,
  setComment,
  onDecide,
  children,
  ...props
}: ApprovalDialogProps) {
  const { t } = useTranslation();
  const field = useRef<HTMLTextAreaElement>(null);
  const [missing, setMissing] = useState(false);
  // Opened again, it has nothing to complain about yet.
  const [wasOpen, setWasOpen] = useState(props.open);
  if (wasOpen !== props.open) {
    setWasOpen(props.open);
    setMissing(false);
  }
  const showMissing = missing && !comment.trim();
  const decide = (decision: 'approved' | 'rejected') => {
    if (decision === 'rejected' && !comment.trim()) {
      setMissing(true);
      field.current?.focus();
      return;
    }
    onDecide({
      operation: 'decide',
      body: { decision, comment: comment.trim() || undefined },
    });
  };
  return (
    <ConfirmDialog
      {...props}
      title={t('procurement.decide')}
      confirmLabel={t('procurement.approve')}
      onConfirm={() => decide('approved')}
      secondaryLabel={t('procurement.reject')}
      secondaryDestructive
      onSecondary={() => decide('rejected')}
    >
      {children}
      <div className='grid gap-1.5'>
        <Label htmlFor='decide-comment'>{t('procurement.comment')}</Label>
        <Textarea
          ref={field}
          id='decide-comment'
          placeholder={t('procurement.commentHint')}
          aria-invalid={showMissing || undefined}
          aria-describedby={showMissing ? 'decide-comment-error' : undefined}
          rows={3}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
        />
        {showMissing ? (
          <p
            id='decide-comment-error'
            role='alert'
            className='text-sm text-destructive'
          >
            {t('procurement.commentRequired')}
          </p>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}
