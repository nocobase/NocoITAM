import { useTranslation } from '@nocobase/i18n/client';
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

export function ApprovalDialog({
  comment,
  setComment,
  onDecide,
  children,
  ...props
}: ApprovalDialogProps) {
  const { t } = useTranslation();
  const decide = (decision: 'approved' | 'rejected') =>
    onDecide({
      operation: 'decide',
      body: { decision, comment: comment || undefined },
    });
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
          id='decide-comment'
          rows={3}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
        />
      </div>
    </ConfirmDialog>
  );
}
