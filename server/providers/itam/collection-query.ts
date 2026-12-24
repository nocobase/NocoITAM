import { pagination } from './list-limits.js';
import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import type {
  TableViewFilter,
  TableViewSort,
} from '@nocobase/app-plugin-table-views/shared';
import type { DatabaseManager, SelectQuery } from '@nocobase/db';

import { compileAuthzScope, outputFields, pickFields } from './authz-filter.js';
import type { ItamCollectionDefinition } from './collections.js';
import { dbDateTime } from './dates.js';

/**
 * The list contract every ITAM collection shares: server paging, sorting,
 * free-text search over the registered search fields, equality / IN filters
 * on registered fields, and the authorization record filter in the same
 * WHERE clause.
 */
export type Row = Readonly<Record<string, unknown>>;

/** A row value as text, or undefined for null / undefined / empty. */
export function asText(value: unknown): string | undefined {
  if (typeof value === 'string') return value === '' ? undefined : value;
  if (typeof value === 'number' || typeof value === 'bigint')
    return String(value);
  if (value instanceof Date) return value.toISOString();
  return undefined;
}

export interface ListOptions {
  readonly page?: number;
  readonly pageSize?: number;
  /** A registered field, or several comma-separated, each breaking ties. */
  readonly sort?: string;
  readonly order?: 'asc' | 'desc';
  readonly q?: string;
  /**
   * field → value, or field → list of values (matched with IN). Datetime
   * ranges use local datetime text. Date bounds are converted with dbDateTime.
   */
  readonly filter?: Readonly<Record<string, string | readonly string[] | Date>>;
  /** Fixed predicates from views and related lists. Never copy request fields here. */
  readonly serverFilter?: ListOptions['filter'];
  readonly ids?: readonly string[];
  /**
   * The conditions of the reader's table settings, all of which hold beside
   * `filter`; checked against the list's declaration (`list-tables.ts`) by
   * the route, and dropped here for a field the reader may not see.
   */
  readonly conditions?: readonly TableViewFilter[];
  /** Several sorts, each with its direction, in place of `sort` / `order`. */
  readonly orderBy?: readonly TableViewSort[];
}

export interface ListResult<T = Row> {
  readonly data: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/** Filter keys that are not plain equality: `field:gte`, `field:lte`, `field:lt`, `field:gt`, `field:null`. */
const RANGE_OPERATORS: Readonly<Record<string, '>=' | '<=' | '<' | '>'>> = {
  gte: '>=',
  lte: '<=',
  lt: '<',
  gt: '>',
};

/** One condition of the table settings (`within` and `me` are resolved before). */
function applyCondition(
  query: SelectQuery,
  column: string,
  { op, value }: TableViewFilter,
): SelectQuery {
  switch (op) {
    case 'eq':
      return query.where(column, '=', value);
    case 'ne':
      return query.where(column, '!=', value);
    case 'gte':
    case 'lte':
      return query.where(column, RANGE_OPERATORS[op], value);
    case 'empty':
      return query.where(column, 'is', null);
    case 'notEmpty':
      return query.where(column, 'is not', null);
    default:
      // No list declares it (`list-tables.ts`): a filter left out would show
      // rows the reader asked not to see.
      throw new Error(`Lists do not filter with "${op}"`);
  }
}

export type ExtraWhere = (query: SelectQuery) => SelectQuery;

/**
 * A search as the words it is made of: split on spaces and the punctuation
 * that separates words in a name (brackets, commas, slashes), at most eight
 * so a pasted paragraph cannot build an unbounded query.
 */
export function searchWords(q: string | undefined): string[] {
  return (q ?? '')
    .split(/[\s,，、;；/|()（）[\]【】]+/u)
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, 8);
}

/**
 * A search word's matches found ignoring case, where LIKE would not
 * (`caselessMatches`): the ids of the collection's own records, and of each
 * reference's (by its index in `searchByReference`). Absent where LIKE
 * stands: SQLite and MySQL, a word with no letters that have a case, or one
 * so common it matches more than `CASELESS_LIMIT` rows.
 */
type CaselessMatches = ReadonlyMap<
  string,
  {
    readonly own?: readonly string[];
    readonly references: ReadonlyMap<number, readonly string[]>;
  }
>;

/** Matches of one word an id list may carry; more fall back to LIKE. */
const CASELESS_LIMIT = 1000;

/**
 * The search's words matched ignoring case on PostgreSQL (2026-10-25), as
 * SQLite (for ASCII letters) and MySQL (by its default collation) match them
 * with LIKE: there LIKE matches case exactly, and the query layer has neither
 * ILIKE nor lower(). The Repository's match can ignore case, so the ids it
 * finds stand in for each LIKE. Empty on every other database.
 */
async function caselessMatches(
  database: DatabaseManager,
  definition: ItamCollectionDefinition,
  q: string | undefined,
): Promise<CaselessMatches> {
  const found = new Map<
    string,
    { own?: readonly string[]; references: Map<number, readonly string[]> }
  >();
  if (database.connection().dialect !== 'postgres') return found;
  const ids = async (
    collection: string,
    fields: readonly string[],
    word: string,
  ): Promise<readonly string[] | undefined> => {
    if (fields.length === 0) return undefined;
    // A long text field is matched as `text`, a short one as `string`: the
    // Repository refuses the other.
    const types = new Map(
      (
        (await database.connection().collections.get(collection))?.fields ?? []
      ).map((field) => [field.name, field.type]),
    );
    const rows = await database.repository(collection).findMany({
      filter: (filter) =>
        filter.or(
          fields.map((field) =>
            (types.get(field) === 'text'
              ? filter.text(field)
              : filter.string(field)
            ).includes(word, { mode: 'insensitive' }),
          ),
        ),
      select: (select) => select.fields('id'),
      limit: CASELESS_LIMIT + 1,
    });
    return rows.length > CASELESS_LIMIT
      ? undefined
      : rows.map((row) => String((row as { id: unknown }).id));
  };
  for (const word of searchWords(q)) {
    if (word.toLowerCase() === word.toUpperCase()) continue;
    const references = new Map<number, readonly string[]>();
    for (const [index, reference] of (
      definition.searchByReference ?? []
    ).entries()) {
      const matched = await ids(reference.collection, [reference.column], word);
      if (matched) references.set(index, matched);
    }
    found.set(word, {
      own: await ids(definition.name, definition.searchFields, word),
      references,
    });
  }
  return found;
}

function applyListFilters(
  query: SelectQuery,
  definition: ItamCollectionDefinition,
  options: ListOptions,
  conditions: DatabaseAuthorizationConditions,
  extra?: ExtraWhere,
  caseless?: CaselessMatches,
): SelectQuery {
  // Columns are qualified with the table so a sort join (see
  // `listCollection`) cannot make `name` or `id` ambiguous.
  const col = (field: string) => `${definition.name}.${field}`;
  let next = query.where((eb) => compileAuthzScope(eb, conditions.scope));
  if (extra) next = extra(next);
  if (options.ids && options.ids.length > 0) {
    next = next.where(col('id'), 'in', options.ids);
  }
  for (const [key, value] of Object.entries(options.filter ?? {})) {
    const [field, operator] = key.split(':');
    if (!field || !definition.fields.includes(field)) continue;
    if (operator && RANGE_OPERATORS[operator]) {
      if (typeof value === 'string' || value instanceof Date) {
        next = next.where(
          col(field),
          RANGE_OPERATORS[operator],
          value instanceof Date ? dbDateTime(value) : value,
        );
      }
      continue;
    }
    if (operator === 'null') {
      next = next.where(col(field), value === 'false' ? 'is not' : 'is', null);
      continue;
    }
    if (operator === 'ne') {
      if (typeof value === 'string') next = next.where(col(field), '!=', value);
      continue;
    }
    if (operator || value instanceof Date) continue;
    next = Array.isArray(value)
      ? next.where(col(field), 'in', value)
      : value === 'null'
        ? next.where(col(field), 'is', null)
        : next.where(col(field), '=', value);
  }
  for (const condition of options.conditions ?? [])
    next = applyCondition(next, col(condition.field), condition);
  // Searched word by word: every word must appear in one of the search
  // fields (or a referenced record's name), in any order, so "MacBook Pro
  // 14" finds "MacBook Pro 14 (M3)" and "M3 MacBook" does too. One string
  // matched whole found nothing as soon as the words came in another order
  // or with a bracket between them.
  const words = searchWords(options.q);
  const throughReferences = definition.searchByReference ?? [];
  if (definition.searchFields.length + throughReferences.length > 0) {
    for (const word of words) {
      // Found ignoring case first, on PostgreSQL (`caselessMatches`).
      const ignoringCase = caseless?.get(word);
      const own = ignoringCase?.own;
      next = next.where((eb) =>
        eb.or([
          ...(own
            ? [own.length ? eb(col('id'), 'in', own) : eb(col('id'), '=', '')]
            : definition.searchFields.map((field) =>
                eb(col(field), 'like', `%${word}%`),
              )),
          // A match on the referenced record's name, e.g. a device by its
          // model: what the record points at, not a column of its own.
          ...throughReferences.map((reference, index) => {
            const matched = ignoringCase?.references.get(index);
            if (matched)
              return matched.length
                ? eb(col(reference.field), 'in', matched)
                : eb(col('id'), '=', '');
            return eb(
              col(reference.field),
              'in',
              eb
                .selectFrom(reference.collection)
                .select('id')
                .where(reference.column, 'like', `%${word}%`),
            );
          }),
        ]),
      );
    }
  }
  return next;
}

export interface DecodeOptions {
  readonly jsonFields?: readonly string[];
}

const EPOCH_TEXT = /^\d{11,}(?:\.\d+)?$/;

/**
 * Normalises a row for the API: JSON columns are parsed and datetime
 * columns, which SQLite hands back as epoch text, become ISO strings.
 */
export function decodeRow(row: Row, options: DecodeOptions = {}): Row {
  const jsonFields = options.jsonFields ?? [];
  const decoded: Record<string, unknown> = { ...row };
  for (const [key, value] of Object.entries(decoded)) {
    if (
      key.endsWith('At') &&
      (typeof value === 'number' ||
        (typeof value === 'string' && EPOCH_TEXT.test(value)))
    ) {
      decoded[key] = new Date(Number(value)).toISOString();
    }
  }
  for (const field of jsonFields) {
    const value = decoded[field];
    if (typeof value === 'string') {
      try {
        decoded[field] = JSON.parse(value);
      } catch {
        // keep the raw string
      }
    }
  }
  return decoded;
}

export async function listCollection(
  database: DatabaseManager,
  definition: ItamCollectionDefinition,
  options: ListOptions,
  conditions: DatabaseAuthorizationConditions,
  decode: DecodeOptions = {},
  extra?: ExtraWhere,
): Promise<ListResult> {
  const fields = outputFields(definition.fields, conditions);
  const { page, pageSize } = pagination(options.page, options.pageSize);
  // HTTP input is bounded before device sync expands a state into internal IDs.
  // A client can infer a hidden value from membership, counts or ordering.
  // Narrow its predicates before adding the server's fixed constraints.
  const queryable = fields.filter(
    (field) => !definition.sensitiveFields?.includes(field),
  );
  const clientFilter = Object.entries(options.filter ?? {}).filter(([key]) =>
    queryable.includes(key.split(':')[0]),
  );
  const effective = {
    ...options,
    filter: { ...Object.fromEntries(clientFilter), ...options.serverFilter },
    conditions: options.conditions?.filter(({ field }) =>
      queryable.includes(field),
    ),
  };
  // Search the same readable columns in LIKE and PostgreSQL's caseless pass.
  const searchable = {
    ...definition,
    searchFields: definition.searchFields.filter((field) =>
      queryable.includes(field),
    ),
    searchByReference: definition.searchByReference?.filter(({ field }) =>
      queryable.includes(field),
    ),
  };
  const canSort = (key: string) => {
    const reference = definition.sortByReference?.[key];
    return queryable.includes(reference ? reference.field : key);
  };
  // Ignore unavailable keys, including tie-breakers and implicit defaults.
  const requested = (
    options.orderBy?.length
      ? options.orderBy
      : (options.sort ?? '')
          .split(',')
          .map((key) => ({ id: key.trim(), desc: options.order === 'desc' }))
  ).filter(({ id }) => canSort(id));
  // Portable pagination needs an order even if both default keys are hidden.
  const fallback = [definition.defaultSort, 'id'].find(canSort) ?? queryable[0];
  const sorts =
    requested.length > 0 || !fallback
      ? requested
      : [{ id: fallback, desc: options.order === 'desc' }];
  // One referenced name per Collection is sorted by, so one join serves.
  const byReference = sorts
    .map(({ id }) => definition.sortByReference?.[id])
    .find(Boolean);
  const caseless = await caselessMatches(database, searchable, options.q);

  const countRow = await applyListFilters(
    database
      .query()
      .selectFrom(definition.name)
      .select((eb) => [eb.fn.countAll().as('total')]),
    searchable,
    effective,
    conditions,
    extra,
    caseless,
  ).executeTakeFirst<{ total: number | string }>();
  // Sorting by a referenced record's name joins that table under an alias;
  // ties fall back to the record's own name.
  const base = database.query().selectFrom(definition.name);
  let listQuery = applyListFilters(
    byReference
      ? base
          .leftJoin(
            `${byReference.collection} as sortRef`,
            'sortRef.id',
            `${definition.name}.${byReference.field}`,
          )
          .selectAll(definition.name)
      : base.selectAll(),
    searchable,
    effective,
    conditions,
    extra,
    caseless,
  );
  const sorted = new Set<string>();
  const sortBy = (key: string, desc: boolean) => {
    if (sorted.has(key)) return;
    sorted.add(key);
    listQuery = listQuery.orderBy(
      definition.sortByReference?.[key]
        ? 'sortRef.name'
        : `${definition.name}.${key}`,
      desc ? 'desc' : 'asc',
    );
  };
  for (const { id, desc } of sorts) sortBy(id, desc);
  if (sorts.length > 0) {
    // Rows tied on the sort key (repairs sent the same day) keep a stable,
    // newest-first order instead of insertion order; ties on a referenced
    // name fall back to the record's own.
    const tie = byReference ? 'name' : 'createdAt';
    if (queryable.includes(tie)) sortBy(tie, sorts[0].desc);
  }
  // The unique key stabilizes offset pagination even with masked timestamps.
  sortBy('id', false);
  const rows = await listQuery
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .execute<Row>();

  return {
    data: rows.map((row) => pickFields(decodeRow(row, decode), fields)),
    total: Number(countRow?.total ?? 0),
    page,
    pageSize,
  };
}

/** Stats predicates are server-defined and still run under the reader’s record scope. */
export async function countCollection(
  database: DatabaseManager,
  definition: ItamCollectionDefinition,
  filter: ListOptions['filter'],
  conditions: DatabaseAuthorizationConditions,
  extra?: ExtraWhere,
): Promise<number> {
  const row = await applyListFilters(
    database
      .query()
      .selectFrom(definition.name)
      .select((eb) => [eb.fn.countAll().as('total')]),
    definition,
    { filter },
    conditions,
    extra,
  ).executeTakeFirst<{ total: number | string }>();
  return Number(row?.total ?? 0);
}
