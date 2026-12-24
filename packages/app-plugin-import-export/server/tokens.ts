import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';
import type { Context } from 'hono';

import type {
  RecordImportField,
  RecordImportGroup,
} from '../shared/import-export.js';

export type * from '../shared/import-export.js';

/** One record a reference may name: its id and every name it goes by. */
export interface RecordLookupEntry {
  readonly id: string;
  readonly names: readonly string[];
}

/**
 * A rule of the application's that a row breaks: its English message, which
 * the application's client words (the row's problem is `rejected`), and the
 * field it concerns. Thrown write errors are private.
 */
export interface RecordImportIssue {
  readonly writeFailed?: boolean;
  readonly message: string;
  readonly field?: string;
}

/** An issue of one document of a grouped import; `line` is the index of the line it concerns. */
export interface RecordImportGroupIssue extends RecordImportIssue {
  readonly line?: number;
}

/**
 * The import of one collection. The plugin reads and checks the file; the
 * application writes each record through its own services, so its rules
 * and history apply. Only explicitly classified write errors are public.
 */
export interface RecordImportDefinition<Access> {
  /** Return a public business refusal for a known write error. Other errors stay private. */
  writeIssue?(error: unknown): RecordImportIssue | undefined;
  readonly fields: readonly RecordImportField[];
  /**
   * Fields whose value must be unique in the file; an existing record with
   * the same value is updated rather than created.
   */
  readonly match?: readonly string[];
  /** Initial values for newly created records only. */
  readonly defaults?: Readonly<Record<string, unknown>>;
  /** Set when one record is built from several rows; such an import only creates. */
  readonly group?: RecordImportGroup;
  /** The records a `reference` field may name, read once per import. */
  lookup(
    collection: string,
    access: Access,
  ): Promise<readonly RecordLookupEntry[]>;
  /**
   * The existing records' `match` values with their ids, read once per
   * import. Required when `match` is set.
   */
  existing?(
    match: readonly string[],
    access: Access,
  ): Promise<readonly Readonly<Record<string, unknown>>[]>;
  /**
   * Checks a row the plugin found well formed against the application's own
   * rules without writing, when the import is validated, so a file is put
   * right before anything is written. `id` is the record a `match` field
   * found. Left out, those rules show only when the row is written.
   */
  check?(
    values: Readonly<Record<string, unknown>>,
    access: Access,
    id?: string,
  ): Promise<readonly RecordImportIssue[]>;
  /** `check` for one document of a grouped import, with its lines. */
  checkGroup?(
    header: Readonly<Record<string, unknown>>,
    lines: readonly Readonly<Record<string, unknown>>[],
    access: Access,
  ): Promise<readonly RecordImportGroupIssue[]>;
  /** Writes one record of an ungrouped import. */
  create?(
    values: Readonly<Record<string, unknown>>,
    access: Access,
  ): Promise<{ readonly id: string | number }>;
  /** Updates the record a `match` field found. Without it, a matched row fails. */
  update?(
    id: string,
    values: Readonly<Record<string, unknown>>,
    access: Access,
  ): Promise<unknown>;
  /**
   * Writes one document of a grouped import with all its lines, or nothing:
   * a document missing a line is wrong in a way nobody would notice.
   */
  createGroup?(
    header: Readonly<Record<string, unknown>>,
    lines: readonly Readonly<Record<string, unknown>>[],
    access: Access,
  ): Promise<{ readonly id: string | number }>;
}

/** The rows an export writes, each cell already as people read it. */
export interface RecordExportTable {
  readonly columns: readonly string[];
  readonly truncated?: boolean;
  readonly rows: readonly Readonly<Record<string, unknown>>[];
}

export interface RecordExportDefinition<Access> {
  /**
   * The records the request's own filter selects, limited to what the
   * caller may read. `columns` is what the caller asked for, if anything;
   * the table answers only the columns it may read of them.
   */
  rows(
    request: Context,
    columns: readonly string[] | undefined,
    access: Access,
  ): Promise<RecordExportTable>;
  /**
   * One row per line of each document the filter selects (a purchase
   * order's lines), the document's own columns repeated on each: the file a
   * grouped import reads, so it can be read line by line, or edited and
   * imported as new documents. Offered when the client passes
   * `lineExport`; the table answers only what the caller may read.
   */
  lines?(request: Context, access: Access): Promise<RecordExportTable>;
  /** The downloaded file's name without `.csv`; the collection's name by default. */
  readonly fileName?: string;
}

export type ImportExportAction = 'import' | 'export';

/**
 * A collection an application offers for CSV import, export or both.
 * `authorize` runs on every request before anything is read, after the
 * session and the authorization context are set on `request`; it throws an
 * `ApiError` (or an error carrying a 4xx `status`) to refuse, and returns
 * what the other hooks need, such as the caller and their record scope.
 */
export interface ImportExportCollection<Access = unknown> {
  /** The collection's name in the routes, `/api/importExport/imports/{name}/…`. */
  readonly name: string;
  authorize(request: Context, action: ImportExportAction): Promise<Access>;
  readonly import?: RecordImportDefinition<Access>;
  readonly export?: RecordExportDefinition<Access>;
}

export interface ImportExportRegistry {
  /**
   * Adds a collection and returns the function that removes it, which the
   * application calls from its provider's `shutdown()`. A name registered
   * twice is an error until the first registration is released.
   */
  register<Access>(collection: ImportExportCollection<Access>): () => void;
  get(name: string): ImportExportCollection | undefined;
  names(): readonly string[];
}

export const importExportToken: ServiceToken<ImportExportRegistry> =
  createServiceToken<ImportExportRegistry>(
    '@nocobase/app-plugin-import-export/registry',
  );
