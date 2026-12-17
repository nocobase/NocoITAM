import { buildRepositoryPolicy, databaseManagerToken } from '@nocobase/db';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import type { AuthorizationEnv } from '@nocobase/app-plugin-authorization/server';
import {
  defineFileRepositoryApiRoutes,
  serverFileRepositoryManagerToken,
} from '@nocobase/app-plugin-file/server';
import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  defineRootRoutes,
  type AppRouteContribution,
} from '@nocobase/app-server/router';
import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  attachmentServiceToken,
  documentReaderToken,
} from '../../providers/index.js';
import {
  ATTACHMENT_OWNER_TYPES,
  isFileId,
  type AttachmentOwnerType,
} from '../../providers/itam/attachments.js';
import { compileAuthzScope } from '../../providers/itam/authz-filter.js';
import {
  decideFor,
  errorResponse,
  ForbiddenError,
  itamAccess,
  itamApi,
  principalId,
  readJsonObject,
  type ItamContext,
} from './http.js';

/**
 * File upload / download for ITAM attachments, plus the links between files
 * and records. The file plugin's routes are public by default. Linking a file
 * to a record, or detaching it, requires the record's `update` grant; reading
 * its attachments requires `read`.
 */
export const ATTACHMENT_RESOURCE = 'itamAttachments';
const ACCESS_PATH = '/uploads/itam';

/**
 * The file repository has no owner column. Access checks belong on the
 * routes, before the plugin reads the request body or touches storage.
 */
const FILE_POLICY = buildRepositoryPolicy((policy) =>
  policy.read(true).create(true).update(true).delete(true),
);
const FILE_ACTIONS = {
  findMany: 'read',
  findOne: 'read',
  uploadOne: 'create',
  uploadMany: 'create',
  deleteOne: 'delete',
} as const;

// The repository requests have no owner record. Check the attachment grant
// itself, and never turn a scoped read into a repository-wide listing.
function requireAttachmentAccess(
  action: 'read' | 'create' | 'delete',
): MiddlewareHandler<AuthorizationEnv> {
  return async (context, next) => {
    try {
      const conditions = await decideFor(context, 'attachmentLinks', action, {
        fields: action === 'create' ? { input: ['fileId'] } : {},
      });
      if (
        conditions.scope !== true ||
        (action === 'read' && !conditions.allFields)
      ) {
        throw new ForbiddenError('Not allowed');
      }
    } catch (error) {
      return errorResponse(context, error);
    }
    await next();
  };
}

const fileById = z.object({
  filter: z.object({ id: z.string().refine(isFileId) }).strict(),
});

// A file can belong to several records. Without a fixed id in the filter,
// require the action across all possible owners instead of trusting a
// caller-supplied owner or authorizing a different file from the plugin.
function requireOwnerAccess(
  app: Application,
  action: 'read' | 'update',
): MiddlewareHandler<AuthorizationEnv> {
  const database = app.container.resolve(databaseManagerToken);
  return async (context, next) => {
    try {
      const input = await context.req.raw
        .clone()
        .json()
        .catch(() => null);
      const parsed = fileById.safeParse(input);
      const fileId = parsed.success
        ? parsed.data.filter.id.toLowerCase()
        : undefined;
      const types = fileId
        ? (
            await database
              .query()
              .selectFrom('attachmentLinks')
              .select('ownerType')
              .distinct()
              .where('fileId', '=', fileId)
              .execute<{ ownerType: string }>()
          ).map((link) => link.ownerType)
        : ATTACHMENT_OWNER_TYPES;
      for (const type of types) {
        if (!ownerType.safeParse(type).success)
          throw new ForbiddenError('Not allowed');
        const { scope } = await decideFor(context, type, action);
        if (scope === true) continue;
        if (!fileId) throw new ForbiddenError('Not allowed');
        const outside = await database
          .query()
          .selectFrom('attachmentLinks')
          .select('id')
          .where('fileId', '=', fileId)
          .where('ownerType', '=', type)
          .where(
            'ownerId',
            'not in',
            database
              .query()
              .selectFrom(type)
              .select('id')
              .where((eb) => compileAuthzScope(eb, scope)),
          )
          .executeTakeFirst();
        if (outside) throw new ForbiddenError('Not allowed');
      }
    } catch (error) {
      return errorResponse(context, error);
    }
    await next();
  };
}

const fileContributions = defineFileRepositoryApiRoutes({
  repositories: [
    {
      name: ATTACHMENT_RESOURCE,
      collection: 'itamFiles',
      disk: 'local',
      accessPath: ACCESS_PATH,
      accessMode: 'stream',
      policy: FILE_POLICY,
      actions: {
        findMany: { maxLimit: 100 },
        findOne: {},
        deleteOne: {},
        uploadOne: { maxSize: 20 * 1024 * 1024 },
        uploadMany: { maxSize: 60 * 1024 * 1024 },
      },
    },
  ],
});

/** Mount access checks before the file plugin's routers. */
export const attachmentFileRoutes: readonly AppRouteContribution<Application>[] =
  fileContributions.map((contribution) =>
    contribution.scope === 'api'
      ? defineApiRoutes<Application>(async (app) => {
          const router = new Hono();
          const access = itamAccess(app.container);
          for (const [action, grant] of Object.entries(FILE_ACTIONS)) {
            router.use(
              `/${ATTACHMENT_RESOURCE}/${action}`,
              ...access,
              requireAttachmentAccess(grant),
            );
          }
          // Match the repository's JSON limit before inspecting the filter.
          const limit = bodyLimit({ maxSize: 1024 * 1024 });
          for (const action of ['findOne', 'findMany']) {
            router.use(
              `/${ATTACHMENT_RESOURCE}/${action}`,
              limit,
              requireOwnerAccess(app, 'read'),
            );
          }
          // A delete can also return the selected file.
          router.use(
            `/${ATTACHMENT_RESOURCE}/deleteOne`,
            requireAttachmentAccess('read'),
            limit,
            requireOwnerAccess(app, 'update'),
          );
          router.route('/', await contribution.createRouter(app));
          return router;
        })
      : defineRootRoutes<Application>(async (app) => {
          const auth = app.container.resolve(authenticationToken);
          const router = new Hono();
          router.use(`${ACCESS_PATH}/*`, auth.required());
          router.route('/', await contribution.createRouter(app));
          return router;
        }),
  );

const ownerType = z.enum(ATTACHMENT_OWNER_TYPES);
const linkInput = z
  .object({ fileIds: z.array(z.string().min(1).max(64)).min(1).max(50) })
  .strict();
const fileInput = z.object({ fileId: z.string().min(1).max(64) }).strict();
const ownerTypeParam = {
  name: 'ownerType',
  in: 'path' as const,
  required: true,
  description: 'The Collection of the record the files are attached to.',
  schema: { type: 'string' as const, enum: [...ATTACHMENT_OWNER_TYPES] },
};

const docs = itamApi('ITAM attachments');

export const attachmentLinkRoutes: AppRouteContribution<Application> =
  defineApiRoutes<Application>((app) => {
    const router = new Hono();
    const routes = new Hono<AuthorizationEnv>();
    const attachments = app.container.resolve(attachmentServiceToken);

    routes.use('*', ...itamAccess(app.container));

    const allowed = async (
      context: ItamContext,
      type: AttachmentOwnerType,
      action: 'read' | 'update',
    ) => {
      const decision = await context.get('authz').authorize({
        resource: { type: 'database.collection', id: `main.${type}` },
        action,
      });
      return decision.effect !== 'deny';
    };

    routes.get(
      '/:ownerType/:ownerId',
      docs.closedRead({
        summary: "List a record's attachments",
        operationId: 'listItamAttachments',
        description:
          "The record's files by group, each with its download URL; needs read on the record's Collection.",
        parameters: [ownerTypeParam],
        optOut:
          "The attachments tab: file links whose downloads open with a person's session; agents do not open files.",
      }),
      async (context) => {
        try {
          const type = ownerType.parse(context.req.param('ownerType'));
          if (!(await allowed(context, type, 'read')))
            return context.json(
              { code: 'FORBIDDEN', message: 'Not allowed' },
              403,
            );
          const groups = await attachments.grouped(
            type,
            context.req.param('ownerId'),
          );
          const files = app.container
            .resolve(serverFileRepositoryManagerToken)
            .repository('itamFiles', {
              disk: 'local',
              accessPath: ACCESS_PATH,
              policy: FILE_POLICY,
            });
          const basePath = (app.publicBasePath ?? '').replace(/\/$/, '');
          return context.json({
            // Raw database rows do not carry the file plugin's derived content URL.
            // Match its public route decoration, including the deployment base path.
            data: groups.map((group) => ({
              ...group,
              files: group.files.map((file) => ({
                ...file,
                contentUrl: `${basePath}${files.getUrl({ id: String(file.id), ext: typeof file.ext === 'string' ? file.ext : '' })}`,
              })),
            })),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.post(
      '/:ownerType/:ownerId',
      docs.write({
        summary: 'Attach uploaded files to a record',
        operationId: 'linkItamAttachments',
        description: "Needs update on the record's Collection.",
        parameters: [ownerTypeParam],
        body: linkInput,
        created: true,
      }),
      async (context) => {
        try {
          const type = ownerType.parse(context.req.param('ownerType'));
          if (!(await allowed(context, type, 'update')))
            return context.json(
              { code: 'FORBIDDEN', message: 'Not allowed' },
              403,
            );
          const { fileIds } = linkInput.parse(await readJsonObject(context));
          return context.json(
            {
              data: await attachments.link(
                type,
                context.req.param('ownerId'),
                fileIds,
                { actorId: principalId(context) },
              ),
            },
            201,
          );
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // The text of a document attached to a record, for AI to read into a
    // form on it (2026-10-23: a repair's report, a disposal's certificate).
    // Only a file linked to that record is read, under the record's `read`:
    // it is the text of a file the reader may already open.
    routes.post(
      '/:ownerType/:ownerId/document-text',
      docs.write({
        summary: "Read the text of a record's attached document",
        operationId: 'readItamAttachmentText',
        description:
          "Only a file attached to that record, under read on the record's Collection; for AI fill to read into a form.",
        parameters: [ownerTypeParam],
        body: fileInput,
      }),
      async (context) => {
        try {
          const type = ownerType.parse(context.req.param('ownerType'));
          if (!(await allowed(context, type, 'read')))
            return context.json(
              { code: 'FORBIDDEN', message: 'Not allowed' },
              403,
            );
          const { fileId } = fileInput.parse(await readJsonObject(context));
          const groups = await attachments.grouped(
            type,
            context.req.param('ownerId'),
          );
          if (
            !groups.some((group) =>
              group.files.some((file) => String(file.id) === fileId),
            )
          )
            return context.json(
              { code: 'NOT_FOUND', message: 'File not found' },
              404,
            );
          const document = await app.container
            .resolve(documentReaderToken)(fileId)
            .catch(() => undefined);
          return context.json({
            data: {
              text: document?.text ?? null,
              truncated: document?.truncated ?? false,
            },
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.delete(
      '/links/:linkId',
      docs.write({
        summary: 'Detach a file from a record',
        operationId: 'unlinkItamAttachment',
        description:
          'Needs update on the Collection of the record the file is attached to, as attaching it does.',
        errors: [404],
      }),
      async (context) => {
        try {
          // Detaching changes the record as attaching does, so it needs the
          // same grant: `update` on the Collection of the link's owner.
          const owner = await attachments.linkOwner(
            context.req.param('linkId'),
          );
          const type = ownerType.safeParse(owner.ownerType);
          if (!type.success || !(await allowed(context, type.data, 'update')))
            return context.json(
              { code: 'FORBIDDEN', message: 'Not allowed' },
              403,
            );
          await attachments.unlink(context.req.param('linkId'), {
            actorId: principalId(context),
          });
          return context.json({ data: { deleted: 1 } });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    router.route('/itam/attachments', routes);
    return router;
  });
