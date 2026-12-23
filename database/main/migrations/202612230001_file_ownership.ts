import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Unclaimed uploads from before this migration have no provable owner.
// Index existing comment files once so downloads never scan comment bodies.
const migration: MigrationDefinition = defineMigration({
  name: '202612230001_file_ownership',
  async up({ builder, query }) {
    await builder.alterCollection('itamFiles', (c) => {
      c.string('pendingUploaderId', { length: 64, nullable: true });
      c.string('commentId', { length: 64, nullable: true });
    });
    await builder.alterCollection('models', (c) => {
      c.index('imageFileId', { name: 'idx_models_image_file' });
    });
    let after = '';
    for (;;) {
      const rows = await query
        .selectFrom('historyEvents')
        .select(['id', 'payload'])
        .where('type', '=', 'comment')
        .where('id', '>', after)
        .orderBy('id', 'asc')
        .limit(200)
        .execute<{ id: string; payload: unknown }>();
      if (!rows.length) break;
      for (const row of rows) {
        after = row.id;
        const payload = (
          typeof row.payload === 'string'
            ? JSON.parse(row.payload)
            : row.payload
        ) as { files?: { id: string }[] } | null;
        const ids =
          payload?.files
            ?.map((file) => file.id)
            .filter((id) =>
              /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id),
            ) ?? [];
        if (ids.length)
          await query
            .updateTable('itamFiles')
            .set({ commentId: row.id })
            .where('id', 'in', ids)
            .execute();
      }
    }
  },
  async down({ builder }) {
    await builder.alterCollection('models', (c) => {
      c.dropIndex('idx_models_image_file');
    });
    await builder.alterCollection('itamFiles', (c) => {
      c.dropField('commentId');
      c.dropField('pendingUploaderId');
    });
  },
});
export default migration;
