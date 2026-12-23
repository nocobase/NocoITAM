import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import { Download, FileUp } from 'lucide-react';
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

import { withinRowLimit, toCsv } from '../../shared/csv.js';
import type {
  RecordImportField,
  RecordImportLabels,
  RecordImportPreview,
  RecordImportProblem,
  RecordImportReport,
} from '../../shared/import-export.js';

import { download } from './download.js';
import type { ImportExportProps } from './import-export.js';

const NAMESPACE = '@nocobase/app-plugin-import-export';
const NONE = '__none__';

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

/** The import's three steps, in a dialog: file, mapping, validation and commit. */
export default function ImportWizard({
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

  const loading = useRef(0);
  useEffect(
    () => () => {
      loading.current++;
    },
    [collection],
  );
  const run = async <T,>(
    name: 'preview' | 'validate' | 'commit',
    input: { csv: string; mapping?: Record<string, string | undefined> },
  ): Promise<T | undefined> => {
    const current = loading.current;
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
      return current === loading.current ? result.data : undefined;
    } catch (failure) {
      if (current === loading.current) setError(failure);
      return undefined;
    } finally {
      if (current === loading.current) setBusy(false);
    }
  };

  // Each file chosen gets the next number; a read or preview that answers
  // after another file was chosen belongs to a file no longer shown.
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
      if (!withinRowLimit(content)) {
        setError(new Error(t('rowLimit')));
        return;
      }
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
                      disabled={busy || committed}
                      items={[
                        { value: NONE, label: t('notMapped') },
                        ...preview.columns.map((column) => ({
                          value: column,
                          label: column,
                        })),
                      ]}
                      value={mapping[field.key] ?? NONE}
                      onValueChange={(value) => {
                        if (busy || committed) return;
                        loading.current++;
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
