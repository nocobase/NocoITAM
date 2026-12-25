import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ExtendedFields } from '../../client/components/itam/extended-fields.js';

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    i18n: { language: 'en-US' },
    t: (key: string) => key,
  }),
}));
vi.mock('../../client/lib/itam/api.js', () => ({
  masterDataPath: (collection: string) => `itam/master/${collection}`,
  useItamRecord: () => ({
    data: {
      fieldTemplate: [
        { key: 'touch', label: 'Touch screen', type: 'boolean' },
        { key: 'esim', label: 'eSIM', type: 'boolean' },
        { key: 'nfc', label: 'NFC', type: 'boolean' },
      ],
    },
  }),
}));

it('says yes or no for a boolean extended field', () => {
  render(
    <ExtendedFields
      record={{
        id: 'd1',
        categoryId: 'c1',
        attributes: { touch: true, esim: false },
      }}
      editable={false}
      onSave={vi.fn()}
    />,
  );
  expect(screen.getByText('common.yes')).toBeInTheDocument();
  expect(screen.getByText('common.no')).toBeInTheDocument();
  expect(screen.getByText('—')).toBeInTheDocument();
  expect(screen.queryByText(/true|false/)).toBeNull();
});
