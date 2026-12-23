import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ArrowDownUp, Download, Upload } from 'lucide-react';
import { lazy, Suspense, useState, type ReactElement } from 'react';

import { Button } from './ui/button.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu.js';

import { toCsv } from '../../shared/csv.js';
import type {
  RecordExportData,
  RecordImportPreview,
  RecordImportProblem,
  RecordImportReport,
} from '../../shared/import-export.js';
import { download } from './download.js';

/**
 * The wizard, in a chunk of its own (2026-12-19): the toolbar's button
 * shows on every list, and the wizard's dialog, table and selects load when
 * someone starts an import.
 */
const ImportWizard = lazy(() => import('./import-wizard.js'));

const NAMESPACE = '@nocobase/app-plugin-import-export';

export type { RecordImportPreview, RecordImportProblem, RecordImportReport };

export interface ImportExportProps {
  /** The collection's name as the application registered it on the server. */
  readonly collection: string;
  /**
   * The list's current filter, sent with the export so the file holds what
   * the person sees; the application's own query parameters.
   */
  readonly exportQuery?: Readonly<Record<string, string | undefined>>;
  /**
   * The list's visible columns. Given, the export button offers them or
   * every field the caller may read; left out, it exports every field.
   */
  readonly columns?: readonly string[];
  /**
   * Adds 按明细 to the export menu: one row per line of each document, as
   * the collection's grouped import reads them. The collection registers
   * `export.lines`.
   */
  readonly lineExport?: boolean;
  /** Offers the export. The server checks again. */
  readonly canExport?: boolean;
  /** Offers the import. The server checks again. */
  readonly canImport?: boolean;
  /**
   * A field's label: the mapping step, the export's header and the problems
   * use it, and a column named by it maps to the field. Its key when left out.
   */
  readonly fieldLabel?: (key: string) => string;
  /** A collection's name in the title and the reference hints; its key when left out. */
  readonly collectionLabel?: (collection: string) => string;
  /**
   * A value as the reader reads it, such as an option's label or a date in
   * their format: the export writes it in place of the stored value, and an
   * import reads an option's (or a boolean's) label back as the option.
   * The value itself when this answers `undefined`.
   */
  readonly valueLabel?: (field: string, value: unknown) => string | undefined;
  /**
   * The wording of a refusal of the application's (a `rejected` problem),
   * from its English message; the message itself when left out.
   */
  readonly problemLabel?: (problem: RecordImportProblem) => string;
  /** The wording of a failed request, such as a refusal; its message when left out. */
  readonly errorMessage?: (error: unknown) => string;
  /** Called after rows were written, to refresh what shows them. */
  readonly onImported?: () => void;
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Import (a three-step wizard: file → mapping → validation and commit) and
 * export (the list's current filter as CSV) for one collection the
 * application registered with the plugin. The export carries only the
 * columns the caller may read; the import writes through the application's
 * own services.
 */
export function ImportExport({
  collection,
  exportQuery = {},
  columns,
  lineExport = false,
  canExport = true,
  canImport = false,
  fieldLabel = (key) => key,
  collectionLabel = (name) => name,
  valueLabel,
  problemLabel,
  errorMessage = messageOf,
  onImported,
}: ImportExportProps): ReactElement | null {
  const { t } = useTranslation(NAMESPACE);
  const api = useApiClient();
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [exportError, setExportError] = useState<unknown>();
  if (!canExport && !canImport) return null;
  /** Exports `only` these columns, every field the caller may read, or each document's lines. */
  const runExport = async (only: readonly string[] | 'lines' | undefined) => {
    const query = Object.fromEntries(
      Object.entries(exportQuery).filter((entry): entry is [string, string] =>
        Boolean(entry[1]),
      ),
    );
    const { data } = await api.request<{ data: RecordExportData }>({
      path: `importExport/exports/${collection}`,
      query: {
        ...query,
        ...(only === 'lines'
          ? { layout: 'lines' }
          : only
            ? { columns: only.join(',') }
            : {}),
      },
    });
    // Written in the reader's language: the fields by their labels, the
    // values as they read them.
    const rows = data.rows.map((row) =>
      Object.fromEntries(
        data.columns.map((column) => [
          column,
          row[column] === null || row[column] === undefined
            ? ''
            : (valueLabel?.(column, row[column]) ?? row[column]),
        ]),
      ),
    );
    setTruncated(Boolean(data.truncated));
    download(
      toCsv(data.columns, rows, data.columns.map(fieldLabel)),
      `${data.fileName}.csv`,
    );
  };
  const exportWith = (only: readonly string[] | 'lines' | undefined) => {
    setTruncated(false);
    setExporting(true);
    setExportError(undefined);
    void runExport(only)
      .catch((failure: unknown) => setExportError(failure))
      .finally(() => setExporting(false));
  };
  // The list's columns are what the reader sees; every field is what a
  // file meant for another system needs; by line is a document's lines, the
  // file its grouped import reads.
  const exportChoices = columns || lineExport;
  const exportItems = exportChoices ? (
    <>
      {columns ? (
        <DropdownMenuItem onClick={() => exportWith(columns)}>
          {t('exportVisible', { count: columns.length })}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem onClick={() => exportWith(undefined)}>
        {t('exportAll')}
      </DropdownMenuItem>
      {lineExport ? (
        <DropdownMenuItem onClick={() => exportWith('lines')}>
          {t('exportLines')}
        </DropdownMenuItem>
      ) : null}
    </>
  ) : null;
  const iconButton = (
    label: string,
    icon: ReactElement,
    onClick?: () => void,
  ): ReactElement => (
    <Button
      variant='outline'
      size='icon'
      aria-label={label}
      title={label}
      disabled={exporting}
      onClick={onClick}
    >
      {icon}
    </Button>
  );
  return (
    <>
      {canExport && canImport ? (
        // One button for both (2026-12-22): a list's toolbar is short of
        // room, and import and export are seldom used.
        <DropdownMenu>
          <DropdownMenuTrigger
            render={iconButton(t('importExport'), <ArrowDownUp />)}
          />
          <DropdownMenuContent align='end'>
            {exportChoices ? (
              <DropdownMenuGroup>
                <DropdownMenuLabel>{t('export')}</DropdownMenuLabel>
                {exportItems}
              </DropdownMenuGroup>
            ) : (
              <DropdownMenuItem onClick={() => exportWith(undefined)}>
                <Download />
                {t('export')}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setOpen(true)}>
              <Upload />
              {t('import')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : canExport ? (
        exportChoices ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={iconButton(t('export'), <Download />)}
            />
            <DropdownMenuContent align='end'>{exportItems}</DropdownMenuContent>
          </DropdownMenu>
        ) : (
          iconButton(t('export'), <Download />, () => exportWith(undefined))
        )
      ) : canImport ? (
        <Button
          variant='outline'
          size='icon'
          aria-label={t('import')}
          title={t('import')}
          onClick={() => setOpen(true)}
        >
          <Upload />
        </Button>
      ) : null}
      {truncated ? (
        <span role='status' className='text-sm'>
          {t('truncated')}
        </span>
      ) : null}
      {exportError ? (
        <span role='alert' className='text-sm text-destructive'>
          {errorMessage(exportError)}
        </span>
      ) : null}
      {canImport && open ? (
        <Suspense fallback={null}>
          <ImportWizard
            collection={collection}
            fieldLabel={fieldLabel}
            collectionLabel={collectionLabel}
            valueLabel={valueLabel}
            problemLabel={problemLabel}
            errorMessage={errorMessage}
            onImported={onImported}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      ) : null}
    </>
  );
}
