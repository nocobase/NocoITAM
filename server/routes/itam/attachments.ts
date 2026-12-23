import { buildRepositoryPolicy, databaseManagerToken } from '@nocobase/db';
import type { AuthorizationEnv } from '@nocobase/app-plugin-authorization/server';
import {
  FILE_COLUMNS,
  defineFileRepositoryApiRoutes,
  serverFileRepositoryManagerToken,
} from '@nocobase/app-plugin-file/server';
import type { Application } from '@nocobase/app-server/application';
import {
  addRepositoryRequestConstraint,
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
  uploadCutoff,
  type AttachmentOwnerType,
} from '../../providers/itam/attachments.js';
import {
  requireLibrary,
  requireFiles,
  requireRecord,
  requireOwners,
} from './file-access.js';
import {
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
const ATTACHMENT_RESOURCE = 'itamAttachments';
const ACCESS_PATH = '/uploads/itam';

/**
 * The plugin handles storage. The application guards the exposure and
 * resolves record ownership outside the plugin's repository policy.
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

const byId = z.object({
  filter: z.object({ id: z.string().refine(isFileId) }).strict(),
});

function repositoryAccess(
  app: Application,
  action: keyof typeof FILE_ACTIONS,
): MiddlewareHandler<AuthorizationEnv> {
  const database = app.container.resolve(databaseManagerToken);
  return async (context, next) => {
    try {
      await requireFiles(context, FILE_ACTIONS[action]);
      if (action === 'findMany') {
        await requireLibrary(context);
        const ids = await app.container
          .resolve(attachmentServiceToken)
          .libraryFiles();
        const actorId = principalId(context);
        addRepositoryRequestConstraint(context, {
          repository: ATTACHMENT_RESOURCE,
          collection: 'itamFiles',
          action,
          policy: buildRepositoryPolicy((policy) =>
            policy.read((read) =>
              read
                .fields(...FILE_COLUMNS)
                .scope((f) =>
                  f.or([
                    ...(ids.length ? [f.string('id').in(ids)] : []),
                    f.and([
                      f.string('pendingUploaderId').eq(actorId),
                      f.date('createdAt').notBefore(uploadCutoff()),
                    ]),
                  ]),
                ),
            ),
          ),
        });
      } else if (action === 'deleteOne' || action === 'findOne') {
        if (action === 'deleteOne') await requireFiles(context);
        const parsed = byId.safeParse(
          await context.req.raw
            .clone()
            .json()
            .catch(() => null),
        );
        if (!parsed.success) throw new ForbiddenError('Not allowed');
        await requireOwners(
          database,
          context,
          [parsed.data.filter.id.toLowerCase()],
          action === 'deleteOne',
        );
      }
    } catch (error) {
      return errorResponse(context, error);
    }
    await next();
  };
}

// Let the file repository stamp the uploader in the creation transaction.
// Its read policy applies before the caller's filter, sort and pagination.
const fileContributions = defineFileRepositoryApiRoutes<string>({
  principal: (context) => principalId(context),
  repositories: [
    {
      name: ATTACHMENT_RESOURCE,
      collection: 'itamFiles',
      disk: 'local',
      accessPath: ACCESS_PATH,
      accessMode: 'stream',
      policy: (actorId) =>
        buildRepositoryPolicy((policy) =>
          policy
            .read((read) => read.fields(...FILE_COLUMNS).scope(true))
            .create((create) =>
              create.scope(true).defaults({ pendingUploaderId: actorId }),
            )
            .delete(true),
        ),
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
              ...(grant === 'create'
                ? []
                : [bodyLimit({ maxSize: 1024 * 1024 })]),
              repositoryAccess(app, action as keyof typeof FILE_ACTIONS),
            );
          }
          router.route('/', await contribution.createRouter(app));
          return router;
        })
      : defineRootRoutes<Application>(async (app) => {
          const database = app.container.resolve(databaseManagerToken);
          const router = new Hono();
          router.use(
            `${ACCESS_PATH}/:file`,
            ...itamAccess(app.container),
            async (context: ItamContext, next) => {
              try {
                await requireFiles(context);
                await requireOwners(database, context, [
                  (context.req.param('file') ?? '').split('.')[0],
                ]);
              } catch (error) {
                return errorResponse(context, error);
              }
              await next();
              context.header('Cache-Control', 'private, no-store');
            },
          );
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

    const database = app.container.resolve(databaseManagerToken);
    const access = async (
      context: ItamContext,
      type: AttachmentOwnerType,
      id: string,
      write = false,
    ) => {
      await requireFiles(context);
      await requireRecord(database, context, type, id, 'read');
      if (write) await requireRecord(database, context, type, id, 'update');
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
          await access(context, type, context.req.param('ownerId'));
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
          await access(context, type, context.req.param('ownerId'), true);
          await requireFiles(context, 'create');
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
          await access(context, type, context.req.param('ownerId'));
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
          if (!type.success)
            return context.json(
              { code: 'FORBIDDEN', message: 'Not allowed' },
              403,
            );
          await access(context, type.data, owner.ownerId, true);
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
