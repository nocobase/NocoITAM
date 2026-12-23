import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';

import { ApprovalDialog } from '../../client/components/itam/approval-dialog.js';

const onDecide = vi.fn();
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

function Dialog() {
  const [comment, setComment] = useState('');
  return (
    <ApprovalDialog
      open
      onOpenChange={() => undefined}
      comment={comment}
      setComment={setComment}
      onDecide={onDecide}
    />
  );
}

it('asks why before rejecting, and approves without a comment', () => {
  render(<Dialog />);
  fireEvent.click(screen.getByRole('button', { name: 'procurement.reject' }));
  expect(onDecide).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent(
    'procurement.commentRequired',
  );

  const comment = screen.getByLabelText('procurement.comment');
  fireEvent.change(comment, { target: { value: ' Use the stock first ' } });
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'procurement.reject' }));
  expect(onDecide).toHaveBeenLastCalledWith({
    operation: 'decide',
    body: { decision: 'rejected', comment: 'Use the stock first' },
  });

  fireEvent.change(comment, { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'procurement.approve' }));
  expect(onDecide).toHaveBeenLastCalledWith({
    operation: 'decide',
    body: { decision: 'approved', comment: undefined },
  });
});
