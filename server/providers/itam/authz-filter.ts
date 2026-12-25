import type { DatabaseAuthorizationConditions } from '@nocobase/app-plugin-authorization/server';
import type {
  ComparisonOperator,
  Expression,
  ExpressionBuilder,
  FilterAst,
  FilterNode,
  SqlBool,
} from '@nocobase/db';

import { fieldKind, type FieldKind } from './collections.js';
import { UnauthorizedFieldsError } from './errors.js';

/**
 * Translates the authorization plugin's scope into the query builder. Kept in
 * one place so every ITAM service applies record access the same way, inside
 * the same WHERE clause as its own conditions.
 *
 * Since template beta.43 a decision carries `scope`: `true` for every row, or
 * a `FilterAst` whose nodes are groups and conditions on the collection's own
 * columns (the plugin rejects relation traversal before it reaches here).
 *
 * Every operator the plugin lets a scope hold is compiled here (the plugin's
 * `server/database/scope.ts`), with the meaning db's Repository gives it. The
 * plugin checks that an operator exists, not that it suits the column, so a
 * rule can ask whether a number contains some text: db refuses that query,
 * and here such a condition matches no row, which narrows and never widens.
 * An operator not listed here throws.
 */
const comparisons: Readonly<Record<string, ComparisonOperator>> = {
  $eq: '=',
  $ne: '!=',
  $gt: '>',
  $gte: '>=',
  $lt: '<',
  $lte: '<=',
};

const dateComparisons: Readonly<Record<string, ComparisonOperator>> = {
  $dateOn: '=',
  $dateNotOn: '!=',
  $dateBefore: '<',
  $dateAfter: '>',
  $dateNotBefore: '>=',
  $dateNotAfter: '<=',
};

const textPatterns: Readonly<Record<string, (text: string) => string>> = {
  $includes: (text) => `%${text}%`,
  $notIncludes: (text) => `%${text}%`,
  $startsWith: (text) => `${text}%`,
  $endsWith: (text) => `%${text}`,
};

type ScopeCondition = Extract<FilterNode, { kind: 'condition' }>;

function compileNode(
  eb: ExpressionBuilder,
  collection: string | undefined,
  node: FilterNode,
): Expression<SqlBool> {
  if (node.kind === 'group') {
    const items = node.items.map((item) => compileNode(eb, collection, item));
    if (items.length === 0) {
      return node.logic === 'and'
        ? alwaysTrue(eb)
        : matchesNothing(eb, collection);
    }
    return node.logic === 'and' ? eb.and(items) : eb.or(items);
  }
  if (node.kind !== 'condition') {
    throw new TypeError(`Unsupported scope node: ${String(node.kind)}`);
  }
  return compileCondition(eb, collection, node);
}

function compileCondition(
  eb: ExpressionBuilder,
  collection: string | undefined,
  node: ScopeCondition,
): Expression<SqlBool> {
  const [field, ...rest] = node.path;
  if (typeof field !== 'string' || rest.length > 0) {
    throw new TypeError('A scope condition must name a direct field');
  }
  const operator: string = node.operator;
  const value: unknown = node.value;
  const kind = fieldKind(collection ?? '', field);
  // Qualified, so a list that joins another table to sort by its name does
  // not make `id` or `name` ambiguous.
  const column = collection ? `${collection}.${field}` : field;
  const nothing = () => matchesNothing(eb, collection);

  if (operator === '$empty') {
    const missing = eb(column, 'is', null);
    return kind === 'text' ? eb.or([missing, eb(column, '=', '')]) : missing;
  }
  if (operator === '$notEmpty') {
    const present = eb(column, 'is not', null);
    return kind === 'text' ? eb.and([present, eb(column, '!=', '')]) : present;
  }
  if (operator === '$isTruly' || operator === '$isFalsy') {
    return kind === 'boolean'
      ? eb(column, '=', operator === '$isTruly')
      : nothing();
  }
  if (operator === '$in') {
    const values = Array.isArray(value)
      ? value.filter((item) => isComparable(kind, item))
      : [];
    return values.length > 0 ? eb(column, 'in', values) : nothing();
  }
  const pattern = textPatterns[operator];
  if (pattern) {
    if (kind !== 'text' || typeof value !== 'string') return nothing();
    // Both sides are folded, as the lists' own search does: SQLite's LIKE
    // ignores case and PostgreSQL's does not. ESCAPE '!' keeps the wildcards
    // of what the rule says literal.
    const matches = eb.fn.escapedLike(
      eb.fn.lower(column),
      eb.fn.lower(eb.val(pattern(value.replace(/[!%_]/g, '!$&')))),
    );
    return operator === '$notIncludes' ? eb.not(matches) : matches;
  }
  if (operator === '$dateBetween') {
    if (
      !isTemporal(kind) ||
      !Array.isArray(value) ||
      value.length !== 2 ||
      !value.every((item) => isComparable(kind, item))
    ) {
      return nothing();
    }
    // The end is left out, as db's Repository leaves it out.
    return eb.and([eb(column, '>=', value[0]), eb(column, '<', value[1])]);
  }
  const dateComparison = dateComparisons[operator];
  if (dateComparison) {
    // "On a day" is for dates; a moment is compared with before and after.
    const daysOnly = operator === '$dateOn' || operator === '$dateNotOn';
    return (daysOnly ? kind === 'date' : isTemporal(kind)) &&
      isComparable(kind, value)
      ? eb(column, dateComparison, value)
      : nothing();
  }
  const comparison = comparisons[operator];
  if (!comparison) {
    throw new TypeError(`Unsupported scope operator: ${operator}`);
  }
  if (value === null) {
    if (operator === '$eq') return eb(column, 'is', null);
    if (operator === '$ne') return eb(column, 'is not', null);
    return nothing();
  }
  if (!isComparable(kind, value)) return nothing();
  if (kind === 'text' && node.mode === 'insensitive') {
    return eb(eb.fn.lower(column), comparison, eb.fn.lower(eb.val(value)));
  }
  return eb(column, comparison, value);
}

const isTemporal = (kind: FieldKind): boolean =>
  kind === 'date' || kind === 'datetime' || kind === 'datetimeTz';

const TEMPORAL_VALUE: Readonly<
  Record<'date' | 'datetime' | 'datetimeTz', RegExp>
> = {
  date: /^(\d{4}-\d{2}-\d{2})$/u,
  datetime:
    /^(\d{4}-\d{2}-\d{2})[T ](?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})?$/u,
  datetimeTz:
    /^(\d{4}-\d{2}-\d{2})[T ](?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/u,
};

/**
 * Whether a column of this kind can be compared with the value at all. SQLite
 * compares anything with anything and PostgreSQL fails the query, so a value
 * of another kind is turned away before either sees it.
 */
function isComparable(kind: FieldKind, value: unknown): boolean {
  switch (kind) {
    case 'text':
      return typeof value === 'string' || typeof value === 'number';
    case 'number':
      return typeof value === 'number'
        ? Number.isFinite(value)
        : typeof value === 'string' &&
            /^[+-]?\d+(?:\.\d+)?$/u.test(value.trim());
    case 'boolean':
      return typeof value === 'boolean';
    case 'date':
    case 'datetime':
    case 'datetimeTz': {
      if (typeof value !== 'string') return false;
      const day = TEMPORAL_VALUE[kind].exec(value)?.[1];
      if (!day) return false;
      const parsed = new Date(`${day}T00:00:00Z`);
      return (
        Number.isFinite(parsed.getTime()) &&
        parsed.toISOString().startsWith(day)
      );
    }
    case 'json':
      return false;
  }
}

/** The scope of one decision as a WHERE fragment; `true` adds no condition. */
export function compileAuthzScope(
  eb: ExpressionBuilder,
  scope: true | FilterAst,
): Expression<SqlBool> {
  return scope === true
    ? alwaysTrue(eb)
    : compileNode(eb, scope.collection?.replace(/^main\./u, ''), scope.root);
}

// The adapter compiles an empty AND group to no condition at all, which is
// the tautology we need. An empty IN list compiles to a contradiction, which
// is how an empty OR (nothing allowed) is expressed; every collection filtered
// through here has an `id` column.
const alwaysTrue = (eb: ExpressionBuilder): Expression<SqlBool> => eb.and([]);
const matchesNothing = (
  eb: ExpressionBuilder,
  collection: string | undefined,
): Expression<SqlBool> => eb(collection ? `${collection}.id` : 'id', 'in', []);

export function assertInputFields(
  input: Readonly<Record<string, unknown>>,
  allowed: '*' | readonly string[],
): void {
  if (allowed === '*') return;
  const rejected = Object.keys(input).filter(
    (field) => !allowed.includes(field),
  );
  if (rejected.length > 0) throw new UnauthorizedFieldsError(rejected);
}

/** The fields a read may return: the requested set narrowed by the decision. */
export function outputFields(
  all: readonly string[],
  conditions: DatabaseAuthorizationConditions,
): readonly string[] {
  const output = conditions.fieldAccess?.output ?? '*';
  return output === '*' ? all : all.filter((field) => output.includes(field));
}

export function pickFields<T extends Readonly<Record<string, unknown>>>(
  row: T,
  fields: readonly string[],
): Partial<T> {
  const picked: Record<string, unknown> = {};
  for (const field of fields) {
    if (field in row) picked[field] = row[field];
  }
  return picked as Partial<T>;
}

/**
 * Conditions for internal steps another service drives inside its own
 * authorized operation (a disposal reclaiming seats, an audit correcting an
 * device): the caller's route already decided; the nested step sees every
 * record and field.
 */
export function unrestricted(
  collection: string | undefined,
  action: string,
): DatabaseAuthorizationConditions {
  return {
    type: 'database',
    collection: `main.${collection}`,
    action,
    scope: true,
    fields: [],
    fieldAccess: { input: '*', output: '*' },
    allFields: true,
  };
}
