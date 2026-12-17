import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import { Download, FileUp, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ReactElement } from 'react';

import { Badge } from './ui/badge.js';
import { Button } from './ui/button.js';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu.js';
import { Label } from './ui/label.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select.js';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table.js';

import { toCsv } from '../../shared/csv.js';
import type {
  RecordExportData,
  RecordImportField,
  RecordImportLabels,
  RecordImportPreview,
  RecordImportProblem,
  RecordImportReport,
} from '../../shared/import-export.js';

const NAMESPACE = '@nocobase/app-plugin-import-export';
const NONE = '__none__';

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
  /** Shows the export button. The server checks again. */
  readonly canExport?: boolean;
  /** Shows the import button. The server checks again. */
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
 * Saves CSV text as a file, starting with a byte order mark: Excel reads a
 * CSV without one in the system's legacy encoding, which garbles every
 * non-Latin name. The server's file has one, but reading the response as
 * text drops it, so it is put back here.
 */
function download(text: string, fileName: string): void {
  const url = URL.createObjectURL(
    new Blob([text.startsWith('\uFEFF') ? text : `\uFEFF${text}`], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

const textOf = (value: unknown): string =>
  value === null || value === undefined
    ? ''
    : typeof value === 'string'
      ? value
      : typeof value === 'number' || typeof value === 'boolean'
        ? String(value)
        : JSON.stringify(value);

/** What the reader calls the fields and options, for the server to read their file by. */
function labelsFor(
  fields: readonly RecordImportField[],
  fieldLabel: (key: string) => string,
  valueLabel: ImportExportProps['valueLabel'],
): RecordImportLabels {
  const labels: Record<string, string> = {};
  const options: Record<string, Record<string, string>> = {};
  for (const field of fields) {
    const label = fieldLabel(field.key);
    if (label && label !== field.key) labels[field.key] = label;
    if (!valueLabel) continue;
    const values =
      field.type === 'boolean'
        ? ([true, false] as const)
        : field.type === 'enum' || field.type === 'list'
          ? (field.options ?? [])
          : [];
    const named: Record<string, string> = {};
    for (const value of values) {
      const text = valueLabel(field.key, value);
      if (text && text !== String(value)) named[String(value)] = text;
    }
    if (Object.keys(named).length > 0) options[field.key] = named;
  }
  return { fields: labels, options };
}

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
            : (valueLabel?.(column, row[column]) ?? textOf(row[column])),
        ]),
      ),
    );
    download(
      toCsv(data.columns, rows, data.columns.map(fieldLabel)),
      `${data.fileName}.csv`,
    );
  };
  const exportWith = (only: readonly string[] | 'lines' | undefined) => {
    setExporting(true);
    setExportError(undefined);
    void runExport(only)
      .catch((failure: unknown) => setExportError(failure))
      .finally(() => setExporting(false));
  };
  return (
    <>
      {canExport ? (
        columns || lineExport ? (
          // The list's columns are what the reader sees; every field is
          // what a file meant for another system needs; by line is a
          // document's lines, the file its grouped import reads.
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant='outline'
                  size='icon'
                  aria-label={t('export')}
                  title={t('export')}
                  disabled={exporting}
                >
                  <Download />
                </Button>
              }
            />
            <DropdownMenuContent align='end'>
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
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button
            variant='outline'
            size='icon'
            aria-label={t('export')}
            title={t('export')}
            disabled={exporting}
            onClick={() => exportWith(undefined)}
          >
            <Download />
          </Button>
        )
      ) : null}
      {exportError ? (
        <span role='alert' className='text-sm text-destructive'>
          {errorMessage(exportError)}
        </span>
      ) : null}
      {canImport ? (
        <>
          <Button
            variant='outline'
            size='icon'
            aria-label={t('import')}
            title={t('import')}
            onClick={() => setOpen(true)}
          >
            <Upload />
          </Button>
          {open ? (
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
          ) : null}
        </>
      ) : null}
    </>
  );
}

function ImportWizard({
  collection,
  fieldLabel,
  collectionLabel,
  valueLabel,
  problemLabel,
  errorMessage,
  onImported,
  onClose,
}: {
  readonly collection: string;
  readonly fieldLabel: (key: string) => string;
  readonly collectionLabel: (collection: string) => string;
  readonly valueLabel: ImportExportProps['valueLabel'];
  readonly problemLabel: ImportExportProps['problemLabel'];
  readonly errorMessage: (error: unknown) => string;
  readonly onImported?: () => void;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation(NAMESPACE);
  const api = useApiClient();
  // The import's fields, read when the wizard opens: what the reader calls
  // them and their options goes with every step.
  const [fields, setFields] = useState<readonly RecordImportField[]>();
  const [csv, setCsv] = useState<string>();
  const [fileName, setFileName] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<RecordImportPreview>();
  const [mapping, setMapping] = useState<Record<string, string | undefined>>(
    {},
  );
  const [report, setReport] = useState<RecordImportReport>();
  const [committed, setCommitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const step = !preview ? 1 : !committed ? 2 : 3;

  useEffect(() => {
    let current = true;
    void api
      .request<{ data: { fields: RecordImportField[] } }>({
        path: `importExport/imports/${collection}`,
      })
      .then(({ data }) => {
        if (current) setFields(data.fields);
      })
      .catch((failure: unknown) => {
        if (current) setError(failure);
      });
    return () => {
      current = false;
    };
  }, [api, collection]);

  /** A problem in the reader's language. */
  const describe = (problem: RecordImportProblem): string => {
    if (problem.code === 'rejected')
      return problemLabel?.(problem) ?? problem.message;
    const params = problem.params ?? {};
    const field = problem.field;
    const options = params.options;
    return t(`problems.${problem.code}`, {
      field: field ? fieldLabel(field) : '',
      value: typeof params.value === 'string' ? params.value : '',
      line: params.line ?? '',
      group: params.group ?? '',
      collection:
        typeof params.collection === 'string'
          ? collectionLabel(params.collection)
          : '',
      options:
        typeof options === 'object'
          ? options
              .map((option) =>
                field ? (valueLabel?.(field, option) ?? option) : option,
              )
              .join(' / ')
          : '',
    });
  };

  const run = async <T,>(
    name: 'preview' | 'validate' | 'commit',
    input: { csv: string; mapping?: Record<string, string | undefined> },
  ): Promise<T | undefined> => {
    setBusy(true);
    setError(undefined);
    try {
      const result = await api.request<{ data: T }>({
        path: `importExport/imports/${collection}/${name}`,
        method: 'POST',
        json: {
          ...input,
          ...(fields
            ? { labels: labelsFor(fields, fieldLabel, valueLabel) }
            : {}),
        },
      });
      return result.data;
    } catch (failure) {
      setError(failure);
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  // Each file chosen gets the next number; a read or preview that answers
  // after another file was chosen belongs to a file no longer shown.
  const loading = useRef(0);
  const load = (file: File) => {
    const current = ++loading.current;
    // What was read from the last file goes at once, so nothing validates
    // or imports one file under another's mapping while this one is read.
    setCsv(undefined);
    setFileName(file.name);
    setPreview(undefined);
    setMapping({});
    setReport(undefined);
    setCommitted(false);
    setError(undefined);
    const reader = new FileReader();
    reader.onload = () => {
      if (current !== loading.current) return;
      const content = typeof reader.result === 'string' ? reader.result : '';
      setCsv(content);
      void run<RecordImportPreview>('preview', { csv: content }).then(
        (result) => {
          if (!result || current !== loading.current) return;
          setPreview(result);
          setMapping({ ...result.mapping });
        },
      );
    };
    // A file the browser cannot read says so; choosing it, or another,
    // again starts over.
    reader.onerror = () => {
      if (current !== loading.current) return;
      setFileName(undefined);
      setError(new Error(t('readFailed')));
    };
    reader.readAsText(file);
  };

  const errorRowsCsv = () => {
    if (!report) return;
    const rows = report.rows
      .filter((row) => row.status === 'error')
      .map((row) => ({
        line: row.line,
        problem: row.problems.map(describe).join('; '),
      }));
    download(
      toCsv(['line', 'problem'], rows, [t('line'), t('problem')]),
      `${collection}-errors.csv`,
    );
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className='max-h-[90svh] overflow-y-auto sm:max-w-3xl'>
        <DialogHeader>
          <DialogTitle>
            {t('importTitle', { object: collectionLabel(collection) })}
          </DialogTitle>
          <DialogDescription>{t(`step${step}`)}</DialogDescription>
        </DialogHeader>
        <div className='space-y-4'>
          {/* The browser's own file input shows its own words in its own
              language; a drop zone in the reader's language replaces it. */}
          <label
            htmlFor='record-import-file'
            className={cn(
              'flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-6 text-center transition-colors hover:bg-muted/50',
              dragging && 'border-primary bg-muted/50',
              // While the server works on a file, it stays the file.
              (!fields || busy) && 'pointer-events-none opacity-50',
            )}
            onDragOver={(event) => {
              event.preventDefault();
              if (fields && !busy) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const file = event.dataTransfer.files[0];
              if (file && fields && !busy) load(file);
            }}
          >
            <FileUp className='mb-1 size-5 text-muted-foreground' />
            <span className='text-sm font-medium'>
              {fileName && preview
                ? t('fileLoaded', { name: fileName, rows: preview.total })
                : t('chooseFile')}
            </span>
            <span className='text-xs text-muted-foreground'>
              {fileName ? t('replaceFile') : t('dropHint')}
            </span>
            <input
              id='record-import-file'
              type='file'
              accept='.csv,text/csv'
              aria-label={t('file')}
              className='sr-only'
              disabled={!fields || busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file && !busy) load(file);
                // The same file chosen again, after it was edited, loads again.
                event.target.value = '';
              }}
            />
          </label>
          {preview?.groupBy ? (
            // A document import: the reader has to know that repeating the
            // key is how a second line is added, not a second record.
            <p className='text-xs text-muted-foreground'>
              {t('groupedRows', { field: fieldLabel(preview.groupBy) })}
            </p>
          ) : null}
          {preview ? (
            <div className='space-y-2'>
              <h3 className='text-sm font-medium'>{t('mapping')}</h3>
              {/* One field per row, the field on the left and the file's
                  column it reads on the right (2026-12-10). */}
              <div className='divide-y rounded-lg border'>
                <div className='grid grid-cols-2 gap-3 bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground'>
                  <span>{t('mappingField')}</span>
                  <span>{t('mappingColumn')}</span>
                </div>
                {preview.fields.map((field) => (
                  <div
                    key={field.key}
                    className='grid grid-cols-2 items-center gap-3 px-3 py-2'
                  >
                    <Label
                      htmlFor={`map-${field.key}`}
                      className='flex min-w-0 flex-col items-start gap-0.5'
                    >
                      <span>
                        {fieldLabel(field.key)}
                        {/* The grouping column may be left out: each row
                            is then a record of its own. */}
                        {field.required && field.key !== preview.groupBy ? (
                          <span className='text-destructive'> *</span>
                        ) : null}
                      </span>
                      {field.reference ? (
                        <span className='text-xs font-normal text-muted-foreground'>
                          {t('byName', {
                            collection: collectionLabel(field.reference),
                          })}
                        </span>
                      ) : null}
                    </Label>
                    <Select
                      items={[
                        { value: NONE, label: t('notMapped') },
                        ...preview.columns.map((column) => ({
                          value: column,
                          label: column,
                        })),
                      ]}
                      value={mapping[field.key] ?? NONE}
                      onValueChange={(value) => {
                        setMapping((current) => ({
                          ...current,
                          [field.key]:
                            value === NONE ? undefined : String(value),
                        }));
                        // The report was for the old mapping; importing
                        // under the new one needs a new validation.
                        setReport(undefined);
                      }}
                    >
                      <SelectTrigger id={`map-${field.key}`} className='w-full'>
                        {/* A field no column feeds reads as empty. */}
                        <SelectValue
                          className={cn(
                            !mapping[field.key] && 'text-muted-foreground',
                          )}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>{t('notMapped')}</SelectItem>
                        {preview.columns.map((column) => (
                          <SelectItem key={column} value={column}>
                            {column}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {report ? (
            <div className='space-y-2'>
              <div className='flex flex-wrap items-center gap-2 text-sm'>
                <Badge variant='secondary'>
                  {t('creates', { count: report.creates })}
                </Badge>
                <Badge variant='secondary'>
                  {t('updates', { count: report.updates })}
                </Badge>
                <Badge variant={report.errors > 0 ? 'destructive' : 'outline'}>
                  {t('errors', { count: report.errors })}
                </Badge>
                {report.errors > 0 ? (
                  <Button variant='ghost' onClick={errorRowsCsv}>
                    <Download data-icon='inline-start' />
                    {t('downloadErrors')}
                  </Button>
                ) : null}
              </div>
              {report.errors > 0 ? (
                <div className='max-h-60 min-w-0 overflow-auto rounded-md border border-border bg-card'>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('line')}</TableHead>
                        <TableHead>{t('problem')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.rows
                        .filter((row) => row.status === 'error')
                        .map((row) => (
                          <TableRow key={row.line}>
                            <TableCell className='tabular-nums'>
                              {row.line}
                            </TableCell>
                            <TableCell className='whitespace-normal'>
                              {row.problems.map(describe).join('; ')}
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </div>
              ) : null}
              {committed ? (
                <p className='text-sm text-muted-foreground'>
                  {t('committed')}
                </p>
              ) : null}
            </div>
          ) : null}
          {error ? (
            <p className='text-sm text-destructive'>{errorMessage(error)}</p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant='outline' onClick={onClose} disabled={busy}>
            {committed ? t('close') : t('cancel')}
          </Button>
          {/* Validate, then import: a report means the mapping was
              validated, and changing it clears the report. */}
          {csv && preview && !report && !committed ? (
            <Button
              disabled={busy}
              onClick={() =>
                void run<RecordImportReport>('validate', { csv, mapping }).then(
                  (result) => result && setReport(result),
                )
              }
            >
              {t('validate')}
            </Button>
          ) : null}
          {csv && report && !committed ? (
            <Button
              disabled={busy || report.creates + report.updates === 0}
              onClick={() =>
                void run<RecordImportReport>('commit', { csv, mapping }).then(
                  (result) => {
                    if (!result) return;
                    setReport(result);
                    setCommitted(true);
                    onImported?.();
                  },
                )
              }
            >
              {t('commit', { count: report.creates + report.updates })}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
