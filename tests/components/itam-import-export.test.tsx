import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';

import { ImportExport } from '../../client/components/itam/import-export.js';

const permissions = vi.hoisted(() => ({
  read: true,
  export: false,
  create: false,
  update: false,
}));
vi.mock('../../client/lib/itam/permissions.js', () => ({
  useCollectionPermissions: () => permissions,
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@nocobase/app-client', async (original) => ({
  ...(await original<object>()),
  useApiClient: () => ({}),
}));

it('shows Export only with the grant and keeps update-only imports available', () => {
  const controls = () => (
    <QueryClientProvider client={new QueryClient()}>
      <ImportExport collection='devices' exportQuery={{}} />
    </QueryClientProvider>
  );
  const { rerender } = render(controls());
  expect(screen.queryByRole('button')).toBeNull();
  permissions.export = true;
  rerender(controls());
  expect(screen.getByRole('button', { name: 'export' })).toBeVisible();
  permissions.export = false;
  permissions.update = true;
  rerender(controls());
  expect(screen.queryByRole('button', { name: 'export' })).toBeNull();
  expect(screen.getByRole('button', { name: 'import' })).toBeVisible();
});
