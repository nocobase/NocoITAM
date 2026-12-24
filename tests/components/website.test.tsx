import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { FieldValue } from '../../client/components/itam/cells.js';

it('shows old addresses as plain text and links web URLs', () => {
  const field = {
    key: 'website',
    label: 'fields.website',
    type: 'url',
  } as const;
  const legacy = 'ftp://example.org';
  const { rerender } = render(<FieldValue field={field} value={legacy} />);
  expect(screen.getByText(legacy)).toBeVisible();
  expect(screen.queryByRole('link')).toBeNull();
  for (const address of [
    'javascript:void(0)',
    'data:text/plain,example',
    'mailto:support@example.org',
  ]) {
    rerender(<FieldValue field={field} value={address} />);
    expect(screen.queryByRole('link')).toBeNull();
  }
  rerender(<FieldValue field={field} value='example.com:8443' />);
  expect(screen.getByRole('link')).toHaveAttribute(
    'href',
    'https://example.com:8443/',
  );
  rerender(<FieldValue field={field} value='www.dell.com' />);
  expect(screen.getByRole('link')).toHaveAttribute(
    'href',
    'https://www.dell.com/',
  );
  rerender(<FieldValue field={field} value='https://example.org' />);
  expect(screen.getByRole('link')).toHaveAttribute(
    'href',
    'https://example.org/',
  );
});
