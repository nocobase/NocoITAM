import { defineSeed, type SeedDefinition } from '@nocobase/db';

/**
 * Lets the two IT roles use table settings on the main lists, and 资产管理员
 * set everyone's default (2026-12-21). It adds what is missing to the seeded
 * sets. A seed runs once, so an administrator who takes an action away later
 * keeps it away, and a set they deleted is not created again.
 */
const RESOURCE = { type: 'resource', id: 'tableViews' } as const;
const ACTIONS: Readonly<Record<string, readonly string[]>> = {
  'itam-it-support': ['customize'],
  'itam-asset-manager': ['customize', 'publish'],
};

interface Grant {
  readonly resource: { readonly type: string; readonly id: string };
  readonly actions: readonly { readonly action: string }[];
}

const isTableViews = ({ resource }: Grant): boolean =>
  resource.type === RESOURCE.type && resource.id === RESOURCE.id;

const seed: SeedDefinition = defineSeed({
  name: '202612210002_grant_table_settings',

  async run({ query, connection }) {
    const client = await connection.client<{
      schema: { hasTable(table: string): Promise<boolean> };
    }>();
    if (!(await client.schema.hasTable('authorization_permission_sets')))
      return;
    const rows = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'key', 'grants'])
      .where('key', 'in', Object.keys(ACTIONS))
      .execute<{ id: string; key: string; grants: unknown }>();
    for (const row of rows) {
      const grants = ((typeof row.grants === 'string'
        ? JSON.parse(row.grants)
        : row.grants) ?? []) as Grant[];
      const held = grants.find(isTableViews)?.actions ?? [];
      const added = ACTIONS[row.key].filter(
        (action) => !held.some((entry) => entry.action === action),
      );
      if (!added.length) continue;
      await query
        .updateTable('authorizationPermissionSets')
        .set({
          grants: [
            ...grants.filter((grant) => !isTableViews(grant)),
            {
              resource: RESOURCE,
              actions: [...held, ...added.map((action) => ({ action }))],
            },
          ],
          updatedAt: new Date(),
        })
        .where('id', '=', row.id)
        .execute();
    }
  },
});

export default seed;
