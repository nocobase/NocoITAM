/** The matches one registered group found, as `GET /api/globalSearch/records` answers them. */
export interface GlobalSearchRecordGroupResult {
  /** The group's key, as the application registered it. */
  readonly key: string;
  /** Every match the caller may read, of which `rows` are the first. */
  readonly total: number;
  /** Each carries an `id`; the rest is whatever the group returns for the client to show. */
  readonly rows: readonly Readonly<Record<string, unknown>>[];
}
