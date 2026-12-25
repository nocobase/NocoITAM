import { useTranslation } from '@nocobase/i18n/client';
import { Download } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useSearchParams } from 'react-router';

import { ReportInsight } from '@/components/itam/ai/report-insight';
import { Page, PageHeader } from '@/components/itam/page-header';
import { QueryState } from '@/components/itam/query-state';
import { failureText } from '@/lib/itam/failure-text';
import { ReportFilterBar } from '@/components/itam/report-filters';
import { ReportSectionCard } from '@/components/itam/report-section';
import { StatCards } from '@/components/itam/stat-cards';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useApi, useItamSettings } from '@/lib/itam/api';
import { formatMoney, formatNumber } from '@/lib/itam/format';
import { REPORT_GROUPS, reportChartOf } from '@/lib/itam/report-charts';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import {
  downloadReportCsv,
  REPORT_NAMES,
  useReport,
  type ReportFilters,
  type ReportName,
} from '@/lib/itam/workbench';

/** Enum groups for columns whose meaning differs per section. */
const SECTION_ENUMS: Readonly<
  Record<string, Readonly<Record<string, string>>>
> = {
  licenseCompliance: { status: 'complianceStatus' },
  byStatus: { status: 'deviceStatus' },
  tasks: { status: 'auditStatus' },
  summary: { type: 'historyType' },
  events: { type: 'historyType' },
};

const MONEY = new Set([
  'bookValue',
  'purchaseSpend',
  'repairSpend',
  'disposalProceeds',
  'periodDepreciation',
  'subscriptionAnnualCost',
  'annualTotal',
  'perHead',
  'repairCost',
]);
const RATIOS = new Set(['utilization']);

/**
 * The preset reports. A side list groups them (assets, cost, software and
 * expiry, operations); the chosen one shows its key numbers, then each
 * section as a chart with its table one click away — a section that is a
 * list of records stays a table. The filters are shared by every report.
 */
export default function ReportsPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const phone = useIsMobile();
  const requested = params.get('report');
  const name: ReportName = (REPORT_NAMES as readonly string[]).includes(
    requested ?? '',
  )
    ? (requested as ReportName)
    : 'overview';
  const [filters, setFilters] = useState<ReportFilters>({});
  const settings = useItamSettings();
  const currency = settings.data?.general.currency;
  const report = useReport(name, filters);
  // The export that failed, said while that report and its filters show.
  const shown = JSON.stringify([name, filters]);
  const [exportFailure, setExportFailure] = useState<{
    readonly of: string;
    readonly error: unknown;
  }>();
  const exportError =
    exportFailure?.of === shown ? failureText(exportFailure.error) : undefined;
  const [downloading, setDownloading] = useState(false);

  const totals = Object.entries(report.data?.totals ?? {}).filter(
    ([key, value]) => key !== 'currency' && value !== null,
  );
  const sections = report.data?.sections ?? [];

  return (
    <Page>
      <PageHeader title={t('reports.title')} />
      <div className='grid gap-6 @3xl:grid-cols-[11rem_minmax(0,1fr)]'>
        {/* A phone chooses from a menu (2026-11-04, as NocoCRM's settings):
            a report is a page opened now and then, and the open one sat off
            the edge of a row scrolling sideways. */}
        {phone ? (
          <Select
            items={REPORT_GROUPS.flatMap((group) =>
              group.reports.map((entry) => ({
                value: entry,
                label: t(`reports.names.${entry}`),
              })),
            )}
            value={name}
            onValueChange={(entry) => {
              if (entry) setParams({ report: entry }, { replace: true });
            }}
          >
            <SelectTrigger aria-label={t('reports.title')} className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REPORT_GROUPS.map((group) => (
                <SelectGroup key={group.key}>
                  <SelectLabel>{t(`reports.groups.${group.key}`)}</SelectLabel>
                  {group.reports.map((entry) => (
                    <SelectItem key={entry} value={entry}>
                      {t(`reports.names.${entry}`)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <nav
            aria-label={t('reports.title')}
            className='flex gap-4 overflow-x-auto @3xl:flex-col @3xl:gap-5 @3xl:overflow-visible'
          >
            {REPORT_GROUPS.map((group) => (
              <div key={group.key} className='min-w-max space-y-1 @3xl:min-w-0'>
                <p className='px-2 text-xs font-medium text-muted-foreground'>
                  {t(`reports.groups.${group.key}`)}
                </p>
                <ul className='flex gap-1 @3xl:flex-col'>
                  {group.reports.map((entry) => (
                    <li key={entry}>
                      {/* ui-component-exception: an entry of the report picker list, highlighted as the current page */}
                      <button
                        type='button'
                        aria-current={entry === name ? 'page' : undefined}
                        className={cn(
                          'w-full rounded-md px-2 py-1.5 text-left text-sm whitespace-nowrap hover:bg-muted',
                          entry === name && 'bg-muted font-medium',
                        )}
                        onClick={() =>
                          setParams({ report: entry }, { replace: true })
                        }
                      >
                        {t(`reports.names.${entry}`)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        )}

        <div className='min-w-0 space-y-4'>
          <div className='flex flex-wrap items-start justify-between gap-3'>
            <div className='space-y-1'>
              <h2 className='font-heading text-lg font-semibold'>
                {t(`reports.names.${name}`)}
              </h2>
              <p className='text-sm text-muted-foreground'>
                {t(`reports.descriptions.${name}`)}
              </p>
            </div>
            <div className='flex items-center gap-4'>
              {report.data ? <ReportInsight report={report.data} /> : null}
              <Button
                variant='outline'
                disabled={!report.data || downloading}
                onClick={() => {
                  setDownloading(true);
                  setExportFailure(undefined);
                  downloadReportCsv(api, name, filters)
                    .catch((error: unknown) =>
                      setExportFailure({ of: shown, error }),
                    )
                    .finally(() => setDownloading(false));
                }}
              >
                <Download data-icon='inline-start' />
                {t('reports.exportCsv')}
              </Button>
            </div>
          </div>

          {exportError ? (
            <p role='alert' className='text-sm text-destructive'>
              {t('reports.exportFailed', { reason: exportError })}
            </p>
          ) : null}

          <ReportFilterBar
            report={name}
            value={filters}
            onChange={setFilters}
          />

          <QueryState query={report}>
            {report.isLoading ? (
              <div className='space-y-3'>
                <Skeleton className='h-20 w-full' />
                <Skeleton className='h-56 w-full' />
              </div>
            ) : null}

            {report.data ? (
              <>
                {totals.length > 0 ? (
                  <StatCards
                    cards={totals.map(([key, value]) => ({
                      key,
                      label: t(`reports.totals.${key}`, { defaultValue: key }),
                      value: MONEY.has(key)
                        ? formatMoney(value, currency)
                        : RATIOS.has(key)
                          ? `${Math.round(Number(value) * 100)}%`
                          : formatNumber(value),
                    }))}
                  />
                ) : null}
                <div className='grid gap-4 @5xl:grid-cols-2'>
                  {sections.map((section) => {
                    const chart = reportChartOf(name, section.key);
                    return (
                      <ReportSectionCard
                        key={section.key}
                        section={section}
                        chart={chart}
                        currency={currency}
                        enumGroups={SECTION_ENUMS[section.key]}
                        // A list of records needs the width; a chart pairs up.
                        className={chart ? undefined : '@5xl:col-span-2'}
                      />
                    );
                  })}
                </div>
              </>
            ) : null}
          </QueryState>
        </div>
      </div>
    </Page>
  );
}
