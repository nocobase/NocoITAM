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
    'JaVaScript:123',
    'data:123',
    'ftp:21',
    'custom://server',
    'custom:',
    'mailto:123',
    'javascript:123@example.org',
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

it.each([
  ['http://license_server:8080', 'http://license_server:8080/'],
  ['https://license_server', 'https://license_server/'],
  ['http://intranet', 'http://intranet/'],
  ['intranet', 'https://intranet/'],
  ['vcenter:9443', 'https://vcenter:9443/'],
])('links internal websites and license consoles for %s', (value, href) => {
  for (const key of ['website', 'supportUrl', 'consoleUrl']) {
    const { getByRole, unmount } = render(
      <FieldValue
        field={{ key, label: 'fields.' + key, type: 'url' }}
        value={value}
      />,
    );
    expect(getByRole('link')).toHaveAttribute('href', href);
    unmount();
  }
});
