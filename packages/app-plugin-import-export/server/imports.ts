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

/** A refusal of the application's: a hook's issue or a thrown error. */
const rejected = (issue: {
  readonly message: string;
  readonly field?: unknown;
}): RecordImportProblem => ({
  code: 'rejected',
  ...(typeof issue.field === 'string' ? { field: issue.field } : {}),
  message: issue.message,
});

const rejectedBy = (error: unknown): RecordImportProblem =>
  error instanceof Error
    ? rejected({
        message: error.message,
        field: (error as { field?: unknown }).field,
      })
    : rejected({ message: String(error) });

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

/** Adds problems to the rows on `line`, which then fail. */
const fail = (
  rows: RecordImportRow[],
  line: number,
  problems: readonly RecordImportProblem[],
): void => {
  const index = rows.findIndex((row) => row.line === line);
  const row = rows[index];
  if (row && problems.length > 0)
    rows[index] = {
      ...row,
      status: 'error',
      problems: [...row.problems, ...problems],
    };
};

/**
 * Folds the parsed rows into one record per group key: the first row states
 * the document, every row contributes a line. A row that contradicts the
 * document fails.
 */
function assemble(
  group: RecordImportGroup,
  fields: readonly RecordImportField[],
  rows: RecordImportRow[],
  rowPerRecord: boolean,
): GroupedRecord[] {
  const headerFields = fields.filter(
    (field) => field.key !== group.by && !(field.key in group.lines),
  );
  const groups = new Map<string, GroupedRecord>();
  for (const row of [...rows]) {
    // Without a grouping column every row is a record of one line, keyed
    // by its line so the report can still name it.
    const key = rowPerRecord ? `#${row.line}` : asText(row.values[group.by]);
    if (!key) continue;
    const problems: RecordImportProblem[] = [];
    const existing = groups.get(key);
    if (existing) {
      // The document's own columns may repeat, but not disagree.
      for (const field of headerFields) {
        const value = row.values[field.key];
        if (value === undefined) continue;
        const stated = existing.header[field.key];
        // Header cells are text, numbers or dates; JSON compares them all.
        if (
          stated !== undefined &&
          JSON.stringify(stated) !== JSON.stringify(value)
        )
          problems.push(
            problem(
              'differs',
              `${field.key}: differs from the first row of "${key}" (line ${existing.linesOf[0]})`,
              field.key,
              { group: key, line: existing.linesOf[0] ?? 0 },
            ),
          );
      }
      existing.lines.push(lineOf(group, row.values));
      existing.linesOf.push(row.line);
    } else {
      const header: Record<string, unknown> = {};
      for (const field of headerFields) {
        const value = row.values[field.key];
        if (value !== undefined) header[field.key] = value;
        else if (field.required)
          problems.push(
            problem('required', `${field.key}: required`, field.key),
          );
      }
      groups.set(key, {
        key,
        header,
        lines: [lineOf(group, row.values)],
        linesOf: [row.line],
      });
    }
    fail(rows, row.line, problems);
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
  for (const entry of groups) {
    const failed = entry.linesOf.find(
      (line) => rows.find((row) => row.line === line)?.status === 'error',
    );
    if (failed === undefined) continue;
    for (const line of entry.linesOf) {
      const row = rows.find((candidate) => candidate.line === line);
      if (!row || row.status === 'error') continue;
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

/** Reads one cell by its field's type, or says why it cannot. */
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

function readCell(
  field: RecordImportField,
  cell: string,
  references: ReadonlyMap<string, ReadonlyMap<string, string>>,
  labels: RecordImportLabels | undefined,
): { value: unknown } | { problem: RecordImportProblem } {
  switch (field.type) {
    case 'text':
      return { value: cell };
    case 'number': {
      const parsed = Number(cell.replace(/[, ]/g, ''));
      return Number.isFinite(parsed)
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
      const id = references.get(field.key)?.get(normalise(cell));
      return id
        ? { value: id }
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
    sample: table.rows.slice(0, 20),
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
  // In a grouped file the document's own columns are read from the first
  // row of each group, so a later row may leave them empty; what they
  // require is checked once the group is assembled.
  const perGroup = (key: string) =>
    Boolean(group) && key !== group?.by && !(key in (group?.lines ?? {}));
  // A file without the grouping column holds one record per row
  // (2026-12-10): the key is then not asked for.
  const rowPerRecord = Boolean(group && !mapping[group.by]);
  const table = parseCsv(csv);
  const references = new Map<string, Map<string, string>>();
  for (const field of fields) {
    if (field.type !== 'reference' || !field.reference || !mapping[field.key])
      continue;
    const index = new Map<string, string>();
    for (const entry of await definition.lookup(field.reference, access)) {
      for (const name of entry.names) {
        const key = normalise(name);
        if (key) index.set(key, entry.id);
      }
      index.set(entry.id, entry.id);
    }
    references.set(field.key, index);
  }
  const existing = new Map<string, string>();
  if (match && match.length > 0 && definition.existing) {
    for (const row of await definition.existing(match, access))
      for (const key of match) {
        const value = asText(row[key]);
        const id = asText(row.id);
        if (value && id) existing.set(`${key}:${normalise(value)}`, id);
      }
  }
  const seen = new Map<string, number>();
  const rows: RecordImportRow[] = [];
  table.rows.forEach((raw, index) => {
    const line = index + 2;
    const problems: RecordImportProblem[] = [];
    const values: Record<string, unknown> = { ...defaults };
    for (const field of fields) {
      const column = mapping[field.key];
      const cell = column ? (raw[column] ?? '').trim() : '';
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
      else values[field.key] = read.value;
    }
    let existingId: string | undefined;
    for (const key of match ?? []) {
      const value = asText(values[key]);
      if (!value) continue;
      const token = `${key}:${normalise(value)}`;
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
      existingId ??= existing.get(token);
    }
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

  if (group) {
    const groups = assemble(group, fields, rows, rowPerRecord);
    settleGroups(rows, groups);
    if (options.check && definition.checkGroup)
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
  entry.linesOf.some(
    (line) => rows.find((row) => row.line === line)?.status === 'error',
  );

/** Counts records: a document of a grouped import once, however many rows it spans. */
const summarise = (
  rows: readonly RecordImportRow[],
  groups?: readonly GroupedRecord[],
): RecordImportReport => {
  const statusOf = (line: number | undefined) =>
    rows.find((row) => row.line === line)?.status;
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
    rows,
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
  return summarise(rows, groups);
}

/** Writes every row that passes, and reports each one. */
export async function commitImport<Access>(
  definition: RecordImportDefinition<Access>,
  csv: string,
  mapping: RecordImportMapping,
  access: Access,
  labels?: RecordImportLabels,
): Promise<RecordImportReport> {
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
        outcome = { status: 'error', problems: [rejectedBy(error)] };
      }
      for (const line of entry.linesOf) {
        const row = done.get(line);
        if (row) done.set(line, { ...row, ...outcome });
      }
    }
    return summarise(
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
      done.push({ ...row, status: 'error', problems: [rejectedBy(error)] });
    }
  }
  return summarise(done);
}
