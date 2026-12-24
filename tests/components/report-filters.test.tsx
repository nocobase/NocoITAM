import { render, screen } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { ReportFilterBar } from '../../client/components/itam/report-filters.js';

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@/components/itam/reference-select', () => ({
  ReferenceSelect: () => null,
}));
vi.mock('@/components/itam/date-field', () => ({
  DateField: ({ id }: { id: string }) => <input id={id} />,
}));

it('hides the custom range only while the expiry report is open', () => {
  const bar = (report: 'expiry' | 'overview') => (
    <ReportFilterBar
      report={report}
      value={{ from: '2025-01-01', to: '2025-01-02' }}
      onChange={() => {}}
    />
  );
  const view = render(bar('overview'));
  expect(screen.getByText('reports.period')).toBeVisible();
  view.rerender(bar('expiry'));
  for (const key of ['period', 'from', 'to'])
    expect(screen.queryByText('reports.' + key)).toBeNull();
  expect(screen.getByText('fields.location')).toBeVisible();
  view.rerender(bar('overview'));
  expect(screen.getByLabelText('reports.from')).toBeVisible();
});
