import { parseCsv } from './csv.js';
import type {
  RecordImportDefinition,
  RecordImportField,
  RecordImportGroup,
  RecordImportLabels,
  RecordImportMapping,
  RecordImportPreview,
  RecordImportProblem,
  RecordImportReport,
  RecordImportRow,
} from './tokens.js';

/**
 * CSV import in three steps: preview (columns, sample rows, a suggested
 * mapping), validate (every row checked: required, unique match values,
 * names resolved to references, then the application's own rules), commit
 * (rows written through the application's hooks, so its rules and history
 * apply). Rows that fail are reported with their line and a problem the
 * client words in the reader's language.
 */

/** Names compare without case, spaces or punctuation, in any script. */
const normalise = (value: string): string =>
  value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

const asText = (value: unknown): string | undefined => {
  if (typeof value === 'string') return value.trim() || undefined;
  if (typeof value === 'number' || typeof value === 'bigint')
    return String(value);
  return undefined;
};

/** Only explicit application issues may supply public text. */
const rejected = (issue: {
  readonly writeFailed?: boolean;
  readonly message: string;
  readonly field?: unknown;
}): RecordImportProblem =>
  issue.writeFailed
    ? writeFailed()
    : {
        code: 'rejected',
        ...(typeof issue.field === 'string' ? { field: issue.field } : {}),
        message: issue.message,
      };

const writeFailed = (): RecordImportProblem => ({
  code: 'writeFailed',
  message:
    'The database could not save this row. Check the values and try again.',
});

const problem = (
  code: RecordImportProblem['code'],
  message: string,
  field?: string,
  params?: RecordImportProblem['params'],
): RecordImportProblem => ({
  code,
  message,
  ...(field ? { field } : {}),
  ...(params ? { params } : {}),
});

/** One record built from the rows that share a group key. */
interface GroupedRecord {
  readonly key: string;
  readonly header: Record<string, unknown>;
  readonly lines: Record<string, unknown>[];
  readonly linesOf: number[];
}

const lineOf = (
  group: RecordImportGroup,
  values: Readonly<Record<string, unknown>>,
): Record<string, unknown> => {
  const line: Record<string, unknown> = {};
  for (const [field, key] of Object.entries(group.lines))
    if (values[field] !== undefined) line[key] = values[field];
  return line;
};

// Analysis keeps one row per CSV record in input order. The header is line 1.
const rowIndex = (line: number) => line - 2;

/** Adds problems to the rows on `line`, which then fail. */
const fail = (
  rows: RecordImportRow[],
  line: number,
  problems: readonly RecordImportProblem[],
): void => {
  // Most rows have nothing to add; a large file calls this once per record.
  if (problems.length === 0) return;
  const index = rowIndex(line);
  const row = rows[index];
  if (row)
    rows[index] = {
      ...row,
      status: 'error',
      problems: [...row.problems, ...problems],
    };
};

/**
 * Folds the parsed rows into one record per group key, every row
 * contributing a line. A document column takes the first value a row of its
 * group states, so the first row may leave it empty; a row that states
 * another value fails. The definition's defaults fill only what no row
 * states, once the group is assembled.
 */
function assemble(
  group: RecordImportGroup,
  fields: readonly RecordImportField[],
  rows: RecordImportRow[],
  stated: ReadonlyMap<number, Readonly<Record<string, unknown>>>,
  defaults: Readonly<Record<string, unknown>> | undefined,
  rowPerRecord: boolean,
): GroupedRecord[] {
  const headerFields = fields.filter(
    (field) => field.key !== group.by && !(field.key in group.lines),
  );
  // Where each group's document value was stated, for the `differs` report.
  const statedOn = new Map<string, Map<string, number>>();
  const groups = new Map<string, GroupedRecord>();
  for (const row of [...rows]) {
    const explicit = stated.get(row.line) ?? {};
    // Without a grouping column every row is a record of one line, keyed
    // by its line so the report can still name it.
    const key = rowPerRecord ? `#${row.line}` : asText(explicit[group.by]);
    if (!key) {
      // A row without its key belongs to no document; it fails rather than
      // vanish from the import, unless its key cell already failed to read.
      if (!row.problems.some((entry) => entry.field === group.by))
        fail(rows, row.line, [
          problem('required', `${group.by}: required`, group.by),
        ]);
      continue;
    }
    const problems: RecordImportProblem[] = [];
    let entry = groups.get(key);
    if (!entry) {
      entry = { key, header: {}, lines: [], linesOf: [] };
      groups.set(key, entry);
      statedOn.set(key, new Map());
    }
    const lines = statedOn.get(key) ?? new Map<string, number>();
    for (const field of headerFields) {
      const value = explicit[field.key];
      if (value === undefined) continue;
      const first = lines.get(field.key);
      if (first === undefined) {
        entry.header[field.key] = value;
        lines.set(field.key, row.line);
      } else if (
        // Header cells are text, numbers or dates; JSON compares them all.
        JSON.stringify(entry.header[field.key]) !== JSON.stringify(value)
      )
        problems.push(
          problem(
            'differs',
            `${field.key}: differs from line ${first} of "${key}"`,
            field.key,
            { group: key, line: first },
          ),
        );
    }
    entry.lines.push(lineOf(group, row.values));
    entry.linesOf.push(row.line);
    fail(rows, row.line, problems);
  }
  for (const entry of groups.values()) {
    for (const [field, value] of Object.entries(defaults ?? {}))
      if (
        field !== group.by &&
        !(field in group.lines) &&
        entry.header[field] === undefined &&
        value !== undefined
      )
        entry.header[field] = value;
    // A cell that could not be read was filled in: its own problem says why,
    // and "required" beside it would be wrong.
    const unread = new Set(
      entry.linesOf.flatMap((line) =>
        (rows[rowIndex(line)]?.problems ?? []).map((item) => item.field),
      ),
    );
    const missing = headerFields.filter(
      (field) =>
        field.required &&
        entry.header[field.key] === undefined &&
        !unread.has(field.key),
    );
    fail(
      rows,
      entry.linesOf[0] ?? 0,
      missing.map((field) =>
        problem('required', `${field.key}: required`, field.key),
      ),
    );
  }
  return [...groups.values()];
}

/**
 * A group stands or falls whole: every other line of a group with a failing
 * line fails too, since a document missing one of its lines is wrong in a
 * way nobody would notice.
 */
function settleGroups(
  rows: RecordImportRow[],
  groups: readonly GroupedRecord[],
): void {
  // A group's lines belong to it alone, so statuses read up front stay
  // right for every other group.
  const statusOf = new Map(rows.map((row) => [row.line, row.status]));
  for (const entry of groups) {
    const failed = entry.linesOf.find((line) => statusOf.get(line) === 'error');
    if (failed === undefined) continue;
    for (const line of entry.linesOf) {
      const status = statusOf.get(line);
      if (status === undefined || status === 'error') continue;
      fail(rows, line, [
        problem(
          'groupFailed',
          `"${entry.key}" not imported: line ${failed} failed`,
          undefined,
          { group: entry.key, line: failed },
        ),
      ]);
    }
  }
}

/** The option a cell names, by the option itself or the reader's label for it. */
const optionOf = (
  field: RecordImportField,
  cell: string,
  labels: RecordImportLabels | undefined,
): string | undefined => {
  if (field.options?.includes(cell)) return cell;
  const wanted = normalise(cell);
  for (const [option, label] of Object.entries(
    labels?.options?.[field.key] ?? {},
  ))
    if (normalise(label) === wanted && (field.options ?? []).includes(option))
      return option;
  return field.options?.find((option) => normalise(option) === wanted);
};

/**
 * The records a reference field may name: ids as written, and every name
 * and id compared normalised, each with all the records it may mean.
 */
interface ReferenceIndex {
  readonly ids: ReadonlyMap<string, string>;
  readonly normalised: ReadonlyMap<string, ReadonlySet<string>>;
}

function referenceIndex(
  entries: readonly {
    readonly id: string;
    readonly names: readonly string[];
  }[],
): ReferenceIndex {
  const ids = new Map<string, string>();
  const normalised = new Map<string, Set<string>>();
  for (const entry of entries) {
    ids.set(entry.id, entry.id);
    for (const name of [...entry.names, entry.id]) {
      const key = normalise(name);
      if (!key) continue;
      const found = normalised.get(key) ?? new Set<string>();
      found.add(entry.id);
      normalised.set(key, found);
    }
  }
  return { ids, normalised };
}

/** Whether `YYYY-MM-DD` names a day that exists (no 2026-02-30). */
function isCalendarDate(iso: string): boolean {
  const [year, month, day] = iso.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Reads one cell by its field's type, or says why it cannot. */
function readCell(
  field: RecordImportField,
  cell: string,
  references: ReadonlyMap<string, ReferenceIndex>,
  labels: RecordImportLabels | undefined,
): { value: unknown } | { problem: RecordImportProblem } {
  switch (field.type) {
    case 'text':
      return { value: cell };
    case 'number': {
      // Separators alone are no number, though `Number('')` is 0.
      const digits = cell.replace(/[, ]/g, '').trim();
      const parsed = Number(digits);
      return digits && Number.isFinite(parsed)
        ? { value: parsed }
        : {
            problem: problem(
              'notANumber',
              `${field.key}: not a number (${cell})`,
              field.key,
              { value: cell },
            ),
          };
    }
    case 'boolean': {
      const wanted = normalise(cell);
      const named = labels?.options?.[field.key];
      if (named?.true && normalise(named.true) === wanted)
        return { value: true };
      if (named?.false && normalise(named.false) === wanted)
        return { value: false };
      return {
        value: ['1', 'true', 'yes', 'y', '是'].includes(cell.toLowerCase()),
      };
    }
    case 'date': {
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(cell)
        ? cell
        : /^\d{4}\/\d{1,2}\/\d{1,2}$/.test(cell)
          ? cell
              .split('/')
              .map((part, i) => (i === 0 ? part : part.padStart(2, '0')))
              .join('-')
          : undefined;
      // The shape alone lets 2026-13-45 through to the database, whose
      // refusal names no row; the date has to exist on the calendar.
      return iso && isCalendarDate(iso)
        ? { value: iso }
        : {
            problem: problem(
              'notADate',
              `${field.key}: expected YYYY-MM-DD (${cell})`,
              field.key,
              { value: cell },
            ),
          };
    }
    case 'enum': {
      const option = optionOf(field, cell, labels);
      return option
        ? { value: option }
        : {
            problem: problem(
              'notAnOption',
              `${field.key}: expected one of ${(field.options ?? []).join(' / ')} (${cell})`,
              field.key,
              { value: cell, options: field.options ?? [] },
            ),
          };
    }
    case 'list': {
      const items = cell
        .split(/[;|,]/)
        .map((item) => item.trim())
        .filter(Boolean);
      if (!field.options) return { value: items };
      const values = items.map((item) => optionOf(field, item, labels));
      const bad = items.filter((_, index) => !values[index]);
      return bad.length > 0
        ? {
            problem: problem(
              'unknownItems',
              `${field.key}: unknown ${bad.join(', ')}`,
              field.key,
              { value: bad.join(', ') },
            ),
          }
        : { value: values };
    }
    case 'reference': {
      // An id matches as written, the way an export writes it; a name, or an
      // id retyped with other case or punctuation, matches normalised, and
      // only when it names one record.
      const index = references.get(field.key);
      const exact = index?.ids.get(cell);
      if (exact) return { value: exact };
      const candidates = index?.normalised.get(normalise(cell));
      if (candidates?.size === 1) return { value: [...candidates][0] };
      return candidates && candidates.size > 1
        ? {
            problem: problem(
              'ambiguous',
              `${field.key}: more than one ${field.reference ?? ''} named "${cell}"`,
              field.key,
              { value: cell, collection: field.reference ?? '' },
            ),
          }
        : {
            problem: problem(
              'noMatch',
              `${field.key}: no ${field.reference ?? ''} named "${cell}"`,
              field.key,
              { value: cell, collection: field.reference ?? '' },
            ),
          };
    }
  }
}

/**
 * Suggests a column for every field whose key, alias or label in the
 * reader's language names one.
 */
export function previewImport<Access>(
  definition: RecordImportDefinition<Access>,
  csv: string,
  labels?: RecordImportLabels,
): RecordImportPreview {
  const { fields, group } = definition;
  const table = parseCsv(csv);
  const mapping: Record<string, string> = {};
  const taken = new Set<string>();
  for (const field of fields) {
    const label = labels?.fields?.[field.key];
    const candidates = [
      field.key,
      ...(field.aliases ?? []),
      ...(label ? [label] : []),
    ]
      .map(normalise)
      .filter(Boolean);
    const column = table.columns.find(
      (name) => !taken.has(name) && candidates.includes(normalise(name)),
    );
    if (column) {
      mapping[field.key] = column;
      taken.add(column);
    }
  }
  return {
    columns: table.columns,
    sample: fields.some((field) => field.writeOnly)
      ? []
      : table.rows.slice(0, 20),
    total: table.rows.length,
    fields,
    mapping,
    ...(group ? { groupBy: group.by } : {}),
  };
}

interface Analysis {
  readonly rows: RecordImportRow[];
  readonly groups?: readonly GroupedRecord[];
}

async function analyse<Access>(
  definition: RecordImportDefinition<Access>,
  csv: string,
  mapping: RecordImportMapping,
  access: Access,
  labels: RecordImportLabels | undefined,
  options: { readonly check: boolean },
): Promise<Analysis> {
  const { fields, match, defaults, group } = definition;
  // In a grouped file the document's own columns may be stated by any row
  // of the group and left empty on the others; what they require is checked
  // once the group is assembled.
  const perGroup = (key: string) =>
    Boolean(group) && key !== group?.by && !(key in (group?.lines ?? {}));
  // A file without the grouping column holds one record per row
  // (2026-12-10): the key is then not asked for.
  const rowPerRecord = Boolean(group && !mapping[group.by]);
  const table = parseCsv(csv);
  async function loadReferences() {
    const references = new Map<string, ReferenceIndex>();
    // Fields naming the same collection share one lookup and one index.
    const indexes = new Map<string, ReferenceIndex>();
    for (const field of fields) {
      if (field.type !== 'reference' || !field.reference || !mapping[field.key])
        continue;
      let index = indexes.get(field.reference);
      if (!index) {
        index = referenceIndex(
          await definition.lookup(field.reference, access),
        );
        indexes.set(field.reference, index);
      }
      references.set(field.key, index);
    }
    return references;
  }
  const references = await loadReferences();

  async function loadExisting() {
    const existing = new Map<string, string>();
    if (match && match.length > 0 && definition.existing) {
      for (const row of await definition.existing(match, access))
        for (const key of match) {
          const value = asText(row[key]);
          const id = asText(row.id);
          const normalized = value && normalise(value);
          if (normalized && id) existing.set(`${key}:${normalized}`, id);
        }
    }
    return existing;
  }
  const existing = await loadExisting();

  const seen = new Map<string, number>();
  const rows: RecordImportRow[] = [];
  // What each row's cells state, apart from the defaults: a grouped import
  // reads its documents from these alone.
  const stated = new Map<number, Record<string, unknown>>();
  function readValues(
    raw: (typeof table.rows)[number],
    problems: RecordImportProblem[],
  ) {
    const explicit: Record<string, unknown> = {};
    for (const field of fields) {
      const column = mapping[field.key];
      // parseCsv already trims ordinary cells. Keep restored leading tabs and line breaks.
      const cell =
        column && Object.hasOwn(raw, column) ? (raw[column] ?? '') : '';
      if (!cell) {
        if (
          field.required &&
          !perGroup(field.key) &&
          !(rowPerRecord && field.key === group?.by)
        )
          problems.push(
            problem('required', `${field.key}: required`, field.key),
          );
        continue;
      }
      const read = readCell(field, cell, references, labels);
      if ('problem' in read) problems.push(read.problem);
      else explicit[field.key] = read.value;
    }
    return explicit;
  }
  table.rows.forEach((raw, index) => {
    const line = index + 2;
    const problems: RecordImportProblem[] = [];
    const explicit = readValues(raw, problems);
    stated.set(line, explicit);

    let existingId: string | undefined;
    for (const key of match ?? []) {
      const value = asText(explicit[key]);
      if (!value) continue;
      const normalized = normalise(value);
      if (!normalized) continue;
      const token = `${key}:${normalized}`;
      const duplicateLine = seen.get(token);
      if (duplicateLine)
        problems.push(
          problem(
            'duplicate',
            `${key}: duplicated in the file (line ${duplicateLine})`,
            key,
            { value, line: duplicateLine },
          ),
        );
      seen.set(token, line);
      const found = existing.get(token);
      if (found && existingId && found !== existingId)
        problems.push(
          problem('conflict', 'The identifiers match different records.', key),
        );
      existingId ??= found;
    }
    const values = existingId ? explicit : { ...defaults, ...explicit };
    // What the collection cannot do is known before anything is written.
    if (existingId && !definition.update)
      problems.push(problem('exists', 'This record already exists'));
    if (!existingId && !group && !definition.create)
      problems.push(
        problem(
          'cannotCreate',
          'An import without a create hook cannot add records',
        ),
      );
    rows.push({
      line,
      status: problems.length > 0 ? 'error' : existingId ? 'update' : 'create',
      problems,
      values,
      ...(existingId ? { id: existingId } : {}),
    });
  });

  if (group) return analyseGroups(group);
  async function analyseGroups(group: NonNullable<typeof definition.group>) {
    const groups = assemble(
      group,
      fields,
      rows,
      stated,
      defaults,
      rowPerRecord,
    );
    settleGroups(rows, groups);
    await checkGroups();
    async function checkGroups() {
      if (!options.check || !definition.checkGroup) return;
      for (const entry of groups) {
        if (failedGroup(rows, entry)) continue;
        for (const issue of await definition.checkGroup(
          entry.header,
          entry.lines,
          access,
        )) {
          const line =
            issue.line === undefined
              ? entry.linesOf[0]
              : entry.linesOf[issue.line];
          if (line !== undefined) fail(rows, line, [rejected(issue)]);
        }
      }
    }
    settleGroups(rows, groups);
    return { rows, groups };
  }
  if (options.check && definition.check)
    for (const row of [...rows]) {
      if (row.status === 'error') continue;
      const issues = await definition.check(row.values, access, row.id);
      fail(rows, row.line, issues.map(rejected));
    }
  return { rows };
}

const failedGroup = (
  rows: readonly RecordImportRow[],
  entry: GroupedRecord,
): boolean =>
  entry.linesOf.some((line) => rows[rowIndex(line)]?.status === 'error');

/** Counts records: a document of a grouped import once, however many rows it spans. */
const summarise = (
  fields: readonly RecordImportField[],
  rows: readonly RecordImportRow[],
  groups?: readonly GroupedRecord[],
): RecordImportReport => {
  const hidden = fields.filter((field) => field.writeOnly);
  const statusOf = (line: number | undefined) =>
    line === undefined ? undefined : rows[rowIndex(line)]?.status;
  const records = groups
    ? groups.map((entry) => statusOf(entry.linesOf[0]))
    : rows.map((row) => row.status);
  return {
    total: rows.length,
    creates: records.filter(
      (status) => status === 'create' || status === 'created',
    ).length,
    updates: records.filter(
      (status) => status === 'update' || status === 'updated',
    ).length,
    errors: rows.filter((row) => row.status === 'error').length,
    rows: hidden.length
      ? rows.map((row) => {
          const values = { ...row.values };
          for (const field of hidden) delete values[field.key];
          return { ...row, values };
        })
      : rows,
  };
};

/** Checks every row, by the plugin's rules and the application's, without writing anything. */
export async function validateImport<Access>(
  definition: RecordImportDefinition<Access>,
  csv: string,
  mapping: RecordImportMapping,
  access: Access,
  labels?: RecordImportLabels,
): Promise<RecordImportReport> {
  const { rows, groups } = await analyse(
    definition,
    csv,
    mapping,
    access,
    labels,
    { check: true },
  );
  return summarise(definition.fields, rows, groups);
}

/** Writes every row that passes, and reports each one. */
export async function commitImport<Access>(
  definition: RecordImportDefinition<Access>,
  csv: string,
  mapping: RecordImportMapping,
  access: Access,
  labels?: RecordImportLabels,
): Promise<RecordImportReport> {
  const writeProblem = (error: unknown) => {
    const issue = definition.writeIssue?.(error);
    if (issue) return rejected(issue);
    console.error('Unexpected import write failure', error);
    return writeFailed();
  };
  // The application's rules are checked by the writes themselves here.
  const { rows, groups } = await analyse(
    definition,
    csv,
    mapping,
    access,
    labels,
    { check: false },
  );
  if (groups) {
    if (!definition.createGroup)
      throw new Error('A grouped import needs a createGroup hook');
    const done = new Map<number, RecordImportRow>(
      rows.map((row) => [row.line, row]),
    );
    for (const entry of groups) {
      if (entry.linesOf.some((line) => done.get(line)?.status === 'error'))
        continue;
      let outcome: Partial<RecordImportRow>;
      try {
        const created = await definition.createGroup(
          entry.header,
          entry.lines,
          access,
        );
        outcome = { status: 'created', id: String(created.id) };
      } catch (error) {
        outcome = { status: 'error', problems: [writeProblem(error)] };
      }
      for (const line of entry.linesOf) {
        const row = done.get(line);
        if (row) done.set(line, { ...row, ...outcome });
      }
    }
    return summarise(
      definition.fields,
      [...done.values()].sort((a, b) => a.line - b.line),
      groups,
    );
  }
  const done: RecordImportRow[] = [];
  for (const row of rows) {
    if (row.status === 'error') {
      done.push(row);
      continue;
    }
    try {
      if (row.status === 'update' && row.id && definition.update) {
        await definition.update(row.id, row.values, access);
        done.push({ ...row, status: 'updated' });
      } else if (definition.create) {
        const created = await definition.create(row.values, access);
        done.push({ ...row, status: 'created', id: String(created.id) });
      }
    } catch (error) {
      done.push({ ...row, status: 'error', problems: [writeProblem(error)] });
    }
  }
  return summarise(definition.fields, done);
}
