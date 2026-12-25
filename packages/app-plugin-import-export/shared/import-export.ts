/** The import's shapes, read by the server and the client alike. */

/** How a cell is read: the import checks and converts it by this type. */
export type RecordImportFieldType =
  'text' | 'number' | 'boolean' | 'date' | 'enum' | 'reference' | 'list';

export interface RecordImportField {
  /** The key the value is written under, which the client also labels. */
  readonly key: string;
  readonly type: RecordImportFieldType;
  /** A write-only text field. Omit it from reports and skip raw file samples before mapping. */
  readonly writeOnly?: boolean;
  readonly required?: boolean;
  /**
   * For `reference`: the collection whose record the cell names. The
   * collection's `lookup` turns the names into ids.
   */
  readonly reference?: string;
  /** For `enum` and `list`: the values a cell may hold. */
  readonly options?: readonly string[];
  /** Column names that map to this field automatically, besides its key. */
  readonly aliases?: readonly string[];
}

/**
 * A collection whose record is a document with lines: several rows of the
 * file make one record. `by` names the field the rows share (the file's own
 * document number), and `lines` maps a row's own fields to the keys a line
 * is written with. Every other field describes the document: any row of the
 * group may state it, the first that does counts, and another row may repeat
 * it but not contradict it.
 */
export interface RecordImportGroup {
  readonly by: string;
  readonly lines: Readonly<Record<string, string>>;
}

/** What `preview`, `validate` and `commit` answer. */
export type RecordImportMapping = Readonly<Record<string, string | undefined>>;

export interface RecordImportPreview {
  readonly columns: readonly string[];
  readonly sample: readonly Readonly<Record<string, string>>[];
  readonly total: number;
  readonly fields: readonly RecordImportField[];
  /** Field key → the column suggested for it. */
  readonly mapping: RecordImportMapping;
  /** Set when rows group into documents: the field they group by. */
  readonly groupBy?: string;
}

/**
 * Why a row fails, as a code the client words in the reader's language.
 * Every code but `rejected` is the plugin's own; `rejected` is a refusal of
 * the application's (a check or a write threw), whose `message` the
 * application words.
 */
export type RecordImportProblemCode =
  | 'required'
  | 'notANumber'
  | 'notADate'
  | 'notAnOption'
  | 'unknownItems'
  | 'noMatch'
  | 'ambiguous'
  | 'duplicate'
  | 'differs'
  | 'groupFailed'
  | 'exists'
  | 'conflict'
  | 'writeFailed'
  | 'cannotCreate'
  | 'rejected';

export interface RecordImportProblem {
  readonly code: RecordImportProblemCode;
  /** The field it concerns, by key. */
  readonly field?: string;
  /** What the wording names: the cell's `value`, a `line`, a `group`'s key, a `collection`, the `options`. */
  readonly params?: Readonly<
    Record<string, string | number | readonly string[]>
  >;
  /** The problem in English, for a reader the client has no wording for. */
  readonly message: string;
}

/**
 * What the reader calls things, sent by the client with each import step so
 * a file written in their language reads back: a column may carry a field's
 * label instead of its key, and a cell an option's label instead of the
 * option (for a `boolean`, the labels of `true` and `false`).
 */
export interface RecordImportLabels {
  readonly fields?: Readonly<Record<string, string>>;
  readonly options?: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

export interface RecordImportRow {
  /** The row's line in the file, the header being line 1. */
  readonly line: number;
  readonly status: 'create' | 'update' | 'error' | 'created' | 'updated';
  readonly problems: readonly RecordImportProblem[];
  readonly values: Readonly<Record<string, unknown>>;
  readonly id?: string;
}

export interface RecordImportReport {
  /** The file's rows. */
  readonly total: number;
  /**
   * Records to create (or created) and to update (or updated): in a grouped
   * import a record is a document, however many rows it spans.
   */
  readonly creates: number;
  readonly updates: number;
  /** Rows with a problem. */
  readonly errors: number;
  readonly rows: readonly RecordImportRow[];
}

/**
 * An export as the server answers it: the cells as the application reads
 * them (names for references, stored values otherwise), which the client
 * labels and writes as CSV.
 */
export interface RecordExportData {
  readonly fileName: string;
  readonly columns: readonly string[];
  readonly truncated?: boolean;
  readonly rows: readonly Readonly<Record<string, unknown>>[];
}
