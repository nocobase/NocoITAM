import type { DatabaseManager } from '@nocobase/db';
import {
  isFileId,
  uploadCutoff,
  ATTACHMENT_OWNER_TYPES,
} from '../../providers/itam/attachments.js';
import { COMMENT_SUBJECTS } from '../../providers/itam/comments.js';
import {
  compileAuthzScope,
  outputFields,
} from '../../providers/itam/authz-filter.js';
import {
  decideFor,
  ForbiddenError,
  principalId,
  type ItamContext,
} from './http.js';

function deny(): never {
  throw new ForbiddenError('Not allowed');
}

// A repository file carries metadata as well as bytes. Neither the plugin
// nor the attachment tab can project a partial attachment into a safe file.
export async function requireFiles(
  context: ItamContext,
  action: 'read' | 'create' | 'delete' = 'read',
) {
  const grant = await decideFor(context, 'attachmentLinks', action, {
    fields: action === 'create' ? { input: ['fileId'] } : {},
  });
  if (
    grant.scope !== true ||
    (action === 'read' &&
      (!grant.allFields || !outputFields(['fileId'], grant).length))
  )
    deny();
}

export async function requireRecord(
  database: DatabaseManager,
  context: ItamContext,
  type: string,
  id: string | Set<string>,
  action: 'read' | 'update',
  picture = false,
) {
  if (!Object.hasOwn(COMMENT_SUBJECTS, type)) deny();
  const grant = await decideFor(context, type, action);
  const fields = picture ? ['id', 'imageFileId'] : ['id'];
  if (outputFields(fields, grant).length !== fields.length) deny();
  const ids = typeof id === 'string' ? [id] : [...id];
  const rows = await database
    .query()
    .selectFrom(type)
    .select('id')
    .where('id', 'in', ids)
    .where((eb) => compileAuthzScope(eb, grant.scope))
    .execute();
  if (rows.length !== ids.length) deny();
}

// A caller-supplied library filter is safe only for readers who can see
// every possible owner, including records that only support comments.
export async function requireLibrary(context: ItamContext) {
  for (const type of Object.keys(COMMENT_SUBJECTS)) {
    const grant = await decideFor(context, type, 'read');
    const fields = type === 'models' ? ['id', 'imageFileId'] : ['id'];
    if (
      grant.scope !== true ||
      outputFields(fields, grant).length !== fields.length
    )
      deny();
  }
}

export async function requireOwners(
  database: DatabaseManager,
  context: ItamContext,
  ids: string[],
  write = false,
) {
  if (!ids.length) return;
  if (!ids.every((id) => typeof id === 'string' && isFileId(id))) deny();
  const query = database.query();
  const remaining = new Set(ids);
  const owners = new Map<string, Set<string>>();
  const add = (fileId: string, type: string, id: string) => {
    if (!Object.hasOwn(COMMENT_SUBJECTS, type)) deny();
    remaining.delete(fileId);
    if (!owners.has(type)) owners.set(type, new Set());
    owners.get(type)!.add(id);
  };
  const links = await query
    .selectFrom('attachmentLinks')
    .select(['fileId', 'ownerType', 'ownerId'])
    .where('fileId', 'in', ids)
    .execute<{ fileId: string; ownerType: string; ownerId: string }>();
  for (const link of links) {
    if (!ATTACHMENT_OWNER_TYPES.some((type) => type === link.ownerType)) deny();
    add(link.fileId, link.ownerType, link.ownerId);
  }
  const pictures = await query
    .selectFrom('models')
    .select(['id', 'imageFileId'])
    .where('imageFileId', 'in', ids)
    .execute<{ id: string; imageFileId: string }>();
  for (const picture of pictures)
    add(picture.imageFileId, 'models', picture.id);
  const files = await query
    .selectFrom('itamFiles')
    .select(['id', 'commentId'])
    .where('id', 'in', ids)
    .execute<{ id: string; commentId: string | null }>();
  const comments = files.flatMap((file) =>
    file.commentId ? [file.commentId] : [],
  );
  if (comments.length) {
    const rows = await query
      .selectFrom('historyEvents')
      .select(['id', 'subjectType', 'subjectId', 'payload'])
      .where('type', '=', 'comment')
      .where('id', 'in', comments)
      .execute<{
        id: string;
        subjectType: string;
        subjectId: string;
        payload: unknown;
      }>();
    for (const row of rows) {
      const payload = (
        typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload
      ) as { files?: { id: string }[] } | null;
      for (const file of payload?.files ?? [])
        if (files.some((f) => f.id === file.id && f.commentId === row.id))
          add(file.id, row.subjectType, row.subjectId);
    }
  }
  if (remaining.size) {
    const pending = await query
      .selectFrom('itamFiles')
      .select('id')
      .where('id', 'in', [...remaining])
      .where('pendingUploaderId', '=', principalId(context))
      .where('createdAt', '>=', uploadCutoff())
      .execute();
    if (pending.length !== remaining.size) deny();
  }
  for (const [type, records] of owners) {
    const picture = type === 'models' && pictures.length > 0;
    await requireRecord(database, context, type, records, 'read', picture);
    if (write)
      await requireRecord(database, context, type, records, 'update', picture);
  }
}
