import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { ReferenceSelect } from '@/components/itam/reference-select';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { periodRange, type ReportPeriod } from '@/lib/itam/report-charts';
import type { ReportFilters, ReportName } from '@/lib/itam/workbench';
import { DateField } from './date-field.js';

const PERIODS: readonly ReportPeriod[] = ['month', 'quarter', 'year', 'custom'];

/** Which preset a range is, or custom when it is none of them. */
function periodOf(value: ReportFilters): ReportPeriod {
  for (const period of ['month', 'quarter', 'year'] as const) {
    const range = periodRange(period);
    if (value.from === range.from && value.to === range.to) return period;
  }
  // No range at all is the server's default: this month so far.
  return value.from || value.to ? 'custom' : 'month';
}

/**
 * Every report except the fixed expiry forecast offers a period — this month, quarter or year,
 * or dates of one's own — and location, department and category.
 */
export function ReportFilterBar({
  report,
  value,
  onChange,
}: {
  readonly report: ReportName;
  readonly value: ReportFilters;
  readonly onChange: (next: ReportFilters) => void;
}): ReactElement {
  const { t } = useTranslation();
  // Kept here as well as derived: 自定义 may start on a preset's dates.
  const [period, setPeriod] = useState<ReportPeriod>(() => periodOf(value));
  const set = (patch: Partial<ReportFilters>) =>
    onChange({ ...value, ...patch });
  const items = PERIODS.map((entry) => ({
    value: entry,
    label: t(`reports.periods.${entry}`),
  }));
  return (
    <div className='flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-3'>
      {report !== 'expiry' ? (
        <div className='grid gap-1.5'>
          <Label htmlFor='report-period'>{t('reports.period')}</Label>
          <Select
            items={items}
            value={period}
            onValueChange={(next) => {
              const chosen = String(next) as ReportPeriod;
              setPeriod(chosen);
              if (chosen !== 'custom') set(periodRange(chosen));
            }}
          >
            <SelectTrigger id='report-period' className='w-32'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {report !== 'expiry' && period === 'custom' ? (
        <>
          <div className='grid gap-1.5'>
            <Label htmlFor='report-from'>{t('reports.from')}</Label>
            <DateField
              id='report-from'
              value={value.from}
              onChange={(next) => set({ from: next || undefined })}
            />
          </div>
          <div className='grid gap-1.5'>
            <Label htmlFor='report-to'>{t('reports.to')}</Label>
            <DateField
              id='report-to'
              value={value.to}
              onChange={(next) => set({ to: next || undefined })}
            />
          </div>
        </>
      ) : null}
      <div className='grid min-w-44 flex-1 gap-1.5 sm:flex-none'>
        <Label htmlFor='report-location'>{t('fields.location')}</Label>
        <ReferenceSelect
          id='report-location'
          reference={{ collection: 'locations' }}
          value={value.locationId ?? null}
          onChange={(next) => set({ locationId: next ?? undefined })}
        />
      </div>
      <div className='grid min-w-44 flex-1 gap-1.5 sm:flex-none'>
        <Label htmlFor='report-department'>{t('fields.department')}</Label>
        <ReferenceSelect
          id='report-department'
          reference={{ collection: 'departments' }}
          value={value.departmentId ?? null}
          onChange={(next) => set({ departmentId: next ?? undefined })}
        />
      </div>
      <div className='grid min-w-44 flex-1 gap-1.5 sm:flex-none'>
        <Label htmlFor='report-category'>{t('fields.category')}</Label>
        <ReferenceSelect
          id='report-category'
          reference={{
            collection: 'categories',
            filter: { appliesTo: 'device' },
          }}
          value={value.categoryId ?? null}
          onChange={(next) => set({ categoryId: next ?? undefined })}
        />
      </div>
    </div>
  );
}
