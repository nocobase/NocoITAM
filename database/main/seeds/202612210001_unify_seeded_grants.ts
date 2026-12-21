import { defineSeed, type SeedDefinition } from '@nocobase/db';

/**
 * Rewrites the grants the earlier seeds wrote to authorization 3.0's one
 * resource type (template 3.0.0-beta.11): an `itam.*` operation from
 * `composite`, and the two settings items from `settings`, to `resource`.
 *
 * A database that existed before was moved by the migrations
 * (`202612210001_unified_resource_grants` and the authorization plugin's
 * own). A new installation runs every migration before its first seed, and
 * those seeds are applied history that is never edited, so what they write
 * is moved here; otherwise a development start refuses it as invalid.
 * Whoever may read the scheduled tasks also gets the page that shows them,
 * which checks a page grant of its own now, as the plugin's migration does.
 * Nothing else is touched, and a set already moved is left as it is.
 */
const SETTINGS_ITEMS = new Set(['itam.settings', 'scheduler.schedules']);

interface Grant {
  readonly resource: { readonly type: string; readonly id: string };
  readonly actions: readonly { readonly action: string }[];
}

const isOld = ({ resource: { type, id } }: Grant): boolean =>
  (type === 'composite' && id.startsWith('itam.')) ||
  (type === 'settings' && SETTINGS_ITEMS.has(id));

const seed: SeedDefinition = defineSeed({
  name: '202612210001_unify_seeded_grants',

  async run({ query, connection }) {
    const client = await connection.client<{
      schema: { hasTable(table: string): Promise<boolean> };
    }>();
    if (!(await client.schema.hasTable('authorization_permission_sets')))
      return;
    const rows = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .execute<{ id: string; grants: unknown }>();
    for (const row of rows) {
      const grants = (
        typeof row.grants === 'string' ? JSON.parse(row.grants) : row.grants
      ) as Grant[] | null;
      if (!grants?.some(isOld)) continue;
      const moved: Grant[] = grants.map((grant) =>
        isOld(grant)
          ? { ...grant, resource: { type: 'resource', id: grant.resource.id } }
          : grant,
      );
      if (
        moved.some(({ resource }) => resource.id === 'scheduler.schedules') &&
        !moved.some(({ resource }) => resource.id === 'settings.schedules')
      )
        moved.push({
          resource: { type: 'page', id: 'settings.schedules' },
          actions: [{ action: 'access' }],
        });
      await query
        .updateTable('authorizationPermissionSets')
        .set({ grants: moved, updatedAt: new Date() })
        .where('id', '=', row.id)
        .execute();
    }
  },
});

export default seed;
