import type { DatabaseConnection } from '@nocobase/db';

import { parseDbDateTime } from './dates.js';

type Id = string | number;
type Row = Record<string, unknown>;

/** Two readings of one moment: databases keep it to the second or finer. */
const SAME_MOMENT = 1_000;

export const near = (
  value: unknown,
  moment: Date,
  within: number = SAME_MOMENT,
): boolean =>
  value !== null &&
  value !== undefined &&
  Math.abs(parseDbDateTime(value).getTime() - moment.getTime()) <= within;

/**
 * Dates what the approvals plugin keeps of one document as the request was
 * (2026-12-23). The plugin has no import of past approvals: they go through
 * it as any other does, which dates them the day they are adopted. This
 * writes the plugin's own tables, so check the list of columns when
 * upgrading it. Everything is the request's until `decidedAt` is given; from
 * then on, whatever is not at the request's moment belongs to the decision.
 */
export async function dateDocument(
  connection: DatabaseConnection,
  documentId: Id,
  requestedAt: Date,
  decidedAt?: Date,
): Promise<void> {
  const redate = async (
    table: string,
    column: string,
    value: Id,
    dates: readonly string[],
    asked: readonly string[] = [],
  ) => {
    const rows = await connection.query
      .selectFrom(table)
      .select(['id', ...dates, ...asked])
      .where(column, '=', value)
      .execute<Row & { id: Id }>();
    for (const row of rows) {
      const changes: Record<string, Date> = {};
      for (const name of asked) changes[name] = requestedAt;
      for (const name of dates)
        if (row[name] !== null && row[name] !== undefined)
          changes[name] =
            decidedAt && !near(row[name], requestedAt)
              ? decidedAt
              : requestedAt;
      await connection.query
        .updateTable(table)
        .set(changes)
        .where('id', '=', row.id)
        .execute();
    }
  };
  await redate(
    'approvalFlowDocuments',
    'id',
    documentId,
    ['statusChangedAt', 'updatedAt'],
    ['createdAt'],
  );
  await redate('approvalFlowTransitions', 'recordId', String(documentId), [
    'at',
  ]);
  const runs = await connection.query
    .selectFrom('approvalFlowRuns')
    .select('id')
    .where('documentId', '=', documentId)
    .execute<{ id: Id }>();
  for (const { id } of runs) {
    await redate('approvalFlowRuns', 'id', id, ['endedAt'], ['startedAt']);
    await redate('approvalFlowNodeRuns', 'runId', id, ['startedAt', 'endedAt']);
    await redate('approvalFlowTasks', 'runId', id, [
      'createdAt',
      'updatedAt',
      'workStartedAt',
      'actedAt',
    ]);
    await redate('approvalFlowEvents', 'runId', id, ['at']);
  }
}
