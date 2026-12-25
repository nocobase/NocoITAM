import {
  readableFields,
  readSet,
} from '../../providers/itam/read-visibility.js';
import type {
  AuthorizationEnv,
  DatabaseAuthorizationConditions,
} from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import {
  apiValidator,
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';
import { z } from 'zod';

import { MASTER_DATA_COLLECTIONS } from '../../providers/itam/collections.js';
import {
  historyServiceToken,
  masterDataServiceToken,
} from '../../providers/index.js';
import {
  BusinessRuleError,
  ValidationError,
} from '../../providers/itam/errors.js';
import { OWNED_BY_USER, recoveryPlan } from '../../providers/itam/recovery.js';
import { VIEW_ACTION } from '../../providers/itam-agents/actions.js';
import {
  ItamRecord,
  LIST_QUERY,
  TABLE_QUERY,
  OPT_OUT,
  historyResponse,
  itamAccess,
  itamApi,
  pageResponse,
  recordResponse,
  type RouteParameter,
  errorResponse,
  requireDeleteTarget,
  visibleImpact,
  deleteError,
  parseListOptions,
  principalId,
  readJsonObject,
  decideFor,
  historyQuery,
  decideCollection,
  maybeDecide,
} from './http.js';

import { CREATE_DEFAULTS, masterDataSchema } from './master-data-schemas.js';
import { userAdministrationServiceToken } from '@nocobase/app-plugin-authentication';
import { leaverAccountsToken } from '../../providers/itam/leaver-accounts.js';
import { onboardingServiceToken } from '../../providers/itam/onboarding.js';
import { onboardingAdvisorToken } from '../../providers/itam/onboarding-advisor.js';
import {
  MASTER_CAPTURE_COLLECTIONS,
  matchMasterCapture,
  type MasterCaptureCollection,
} from '../../providers/itam/master-capture.js';
import { databaseManagerToken } from '@nocobase/db';

/**
 * Generic CRUD for the master-data collections at
 * `/api/itam/master/:collection`. Every handler asks authorization for a
 * decision and hands its conditions to the service, which applies them in
 * the query.
 */
/**
 * The collections whose records name whoever answers for them, which a
 * person's recovery reads to say what has to change hands. The service holds
 * the field each one names them in; this is only which decisions to take.
 */
/**
 * Derived rather than listed: `OWNED_BY_USER` is what offboarding reads, and
 * a second copy here would have to be remembered — the stocktake added on
 * 2026-10-05 would have been listed but never decided.
 */
const OWNED_COLLECTIONS: readonly string[] = [
  ...new Set(OWNED_BY_USER.map((entry): string => entry.collection)),
];

const COLLECTION_NAMES = new Set(
  MASTER_DATA_COLLECTIONS.map((collection) => collection.name),
);

/** What AI 整理 hands back for a new model or software product. */
const masterCaptureSchema = z.object({
  name: z.string().nullish(),
  code: z.string().nullish(),
  manufacturerName: z.string().nullish(),
  categoryId: z.string().nullish(),
  specification: z.string().nullish(),
  warrantyMonths: z.number().nullish(),
  releaseDate: z.string().nullish(),
  eolDate: z.string().nullish(),
  eosDate: z.string().nullish(),
  deliveryMethod: z.string().nullish(),
  description: z.string().nullish(),
  website: z.string().nullish(),
  attributes: z.record(z.string(), z.unknown()).nullish(),
  uncertain: z.array(z.string()).max(50).nullish(),
  sources: z
    .array(z.object({ title: z.string().nullish(), url: z.string().nullish() }))
    .max(50)
    .nullish(),
});

const moveSchema = z.object({
  parentId: z.string().min(1).nullable(),
  index: z.number().int().min(0),
});

const renamePositionSchema = z.object({
  from: z.string().min(1),
  to: z.string().trim().min(1).max(100),
});

const waiveInput = z.union([
  z.object({ key: z.string().min(1).max(200), waived: z.boolean() }).strict(),
  z
    .object({
      key: z.string().min(1).max(200),
      fewer: z.number().int().min(0).max(1000),
    })
    .strict(),
]);

const docs = itamApi('ITAM master data');
/**
 * Master data is many Collections behind one path, so its reads name ITAM's
 * general reading action rather than one Collection's; the Collection's own
 * read grant is decided in the handler, as for any caller.
 */
const read = VIEW_ACTION;
const collectionParam: RouteParameter = {
  name: 'collection',
  in: 'path',
  required: true,
  description: 'The master-data Collection.',
  schema: { type: 'string', enum: [...COLLECTION_NAMES] },
};
const originQuery: RouteParameter = {
  name: 'origin',
  in: 'query',
  description:
    '`ai`: what is saved was filled by AI fill and checked by the person saving it; its history says so.',
  schema: { type: 'string', enum: ['ai'] },
};

/**
 * `?origin=ai`: what is saved was filled or changed by AI 整理 or 完善 and
 * checked by the person saving it (2026-10-20); its history says so. Only
 * that value; any other is ignored.
 */
const aiOrigin = (context: {
  req: { query(name: string): string | undefined };
}): 'ai' | undefined =>
  context.req.query('origin') === 'ai' ? 'ai' : undefined;

export const masterDataRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const routes = new Hono<AuthorizationEnv>();
    const masterData = app.container.resolve(masterDataServiceToken);
    const history = app.container.resolve(historyServiceToken);

    routes.use('*', ...itamAccess(app.container));

    routes.use('/:collection/*', async (context, next) => {
      if (!COLLECTION_NAMES.has(context.req.param('collection'))) {
        return context.json(
          { code: 'NOT_FOUND', message: 'Unknown collection' },
          404,
        );
      }
      await next();
    });
    routes.use('/:collection', async (context, next) => {
      if (!COLLECTION_NAMES.has(context.req.param('collection'))) {
        return context.json(
          { code: 'NOT_FOUND', message: 'Unknown collection' },
          404,
        );
      }
      await next();
    });

    routes.get(
      '/:collection',
      docs.read({
        summary: 'List master-data records',
        operationId: 'listMasterRecords',
        description:
          'Records of one master-data Collection (people, departments, locations, models, vendors, …) the reader may read.',
        parameters: [collectionParam, ...LIST_QUERY, ...TABLE_QUERY],
        response: pageResponse(),
        errors: [404],
        command: 'master list',
        action: read,
      }),
      async (context) => {
        const collection = context.req.param('collection');
        try {
          const conditions = await decideCollection(
            context,
            collection,
            'read',
          );
          return context.json(
            await masterData.list(
              collection,
              parseListOptions(context, collection),
              conditions,
            ),
          );
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.get(
      '/:collection/counts',
      docs.closedRead({
        summary: 'Count master-data records',
        operationId: 'countMasterRecords',
        parameters: [collectionParam],
        optOut: OPT_OUT.counts,
      }),
      async (context) => {
        const collection = context.req.param('collection');
        try {
          await decideCollection(context, collection, 'read');
          return context.json({
            data: await masterData.listCounts(collection, (name) =>
              maybeDecide(context, name, 'read'),
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.get(
      '/:collection/:id',
      docs.read({
        summary: 'Get a master-data record',
        operationId: 'getMasterRecord',
        parameters: [collectionParam],
        response: recordResponse(),
        errors: [404],
        command: 'master get',
        action: read,
      }),
      async (context) => {
        const collection = context.req.param('collection');
        try {
          const conditions = await decideCollection(
            context,
            collection,
            'read',
          );
          const record = await masterData.get(
            collection,
            context.req.param('id'),
            conditions,
          );
          return record
            ? context.json({ data: record })
            : context.json(
                { code: 'NOT_FOUND', message: 'Record not found' },
                404,
              );
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.get(
      '/:collection/:id/delete-impact',
      docs.closedRead({
        summary: 'Show what deleting a master-data record affects',
        operationId: 'getMasterRecordDeleteImpact',
        parameters: [collectionParam],
        optOut: OPT_OUT.deleteImpact,
      }),
      async (context) => {
        const collection = context.req.param('collection');
        try {
          const id = context.req.param('id');
          await requireDeleteTarget(context, collection, id, (grant) =>
            masterData.get(collection, id, grant),
          );
          const impact = await masterData.deleteImpact(collection, id);
          return context.json({ data: await visibleImpact(context, impact) });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.get(
      '/:collection/:id/stats',
      docs.closedRead({
        summary: 'Count what refers to a master-data record',
        operationId: 'getMasterRecordStats',
        parameters: [collectionParam],
        errors: [404],
        optOut:
          "The detail page's tab counts; Asset Steward counts through its `itam stats` command.",
      }),
      async (context) => {
        const collection = context.req.param('collection');
        try {
          const conditions = await decideCollection(
            context,
            collection,
            'read',
          );
          const id = context.req.param('id');
          if (!(await masterData.get(collection, id, conditions))) {
            return context.json(
              { code: 'NOT_FOUND', message: 'Record not found' },
              404,
            );
          }
          return context.json({
            data: await masterData.stats(collection, id, (name) =>
              maybeDecide(context, name, 'read'),
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.get(
      '/:collection/:id/history',
      docs.read({
        summary: "List a master-data record's history",
        operationId: 'listMasterRecordHistory',
        parameters: [collectionParam],
        response: historyResponse(),
        errors: [404],
        command: 'master history',
        action: read,
      }),
      apiValidator('query', historyQuery),
      async (context) => {
        const collection = context.req.param('collection');
        try {
          const conditions = await decideCollection(
            context,
            collection,
            'read',
          );
          const id = context.req.param('id');
          if (!(await masterData.get(collection, id, conditions))) {
            return context.json(
              { code: 'NOT_FOUND', message: 'Record not found' },
              404,
            );
          }
          const subject = { subjectType: collection, subjectId: id };
          return context.json(
            await history.timeline(subject, {
              ...context.req.valid('query'),
              fields: readableFields(subject.subjectType, conditions),
              allFields: conditions.fieldAccess?.output === '*',
              read: (name) => maybeDecide(context, name, 'read'),
            }),
          );
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.get(
      '/people/:id/holdings',
      docs.read({
        summary: 'List what a person holds',
        operationId: 'listPersonHoldings',
        description: 'The devices, stock and seats the person holds.',
        errors: [404],
        command: 'people holdings',
        action: read,
      }),
      async (context) => {
        try {
          const conditions = await decideCollection(context, 'people', 'read');
          const id = context.req.param('id');
          if (!(await masterData.get('people', id, conditions))) {
            return context.json(
              { code: 'NOT_FOUND', message: 'Record not found' },
              404,
            );
          }
          return context.json({
            data: await masterData.personHoldings(id, undefined, (name) =>
              maybeDecide(context, name, 'read'),
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    /**
     * What is still to be recovered from a person, and what is to be done
     * with each item.
     *
     * The same plan the nightly job prepares (`recoveryPlan`), read live: the
     * stored one is a snapshot of the night it was made, and somebody working
     * through the list needs to see what is left now. Items whose handling is
     * `none` are left out — a device already lost or disposed of is not in
     * anybody's hands to give back. Read under the person's own `read`
     * decision, like the holdings beside it; each action the page then offers
     * is authorized by its own endpoint.
     */
    // 入职配备: the kit that applies to this person, what they already have
    // and what stock would make up the rest. Read under the people grant;
    // every proposal is carried out by its own operation, which checks its
    // own grant.
    routes.get(
      '/people/:id/onboarding',
      docs.closedRead({
        summary: "Get a joiner's onboarding plan",
        operationId: 'getPersonOnboarding',
        errors: [404],
        optOut:
          "The person page's onboarding card; Asset Steward reads the same plan through its `itam onboarding plan` command.",
      }),
      async (context) => {
        try {
          const conditions = await decideCollection(context, 'people', 'read');
          const id = context.req.param('id');
          const person = await masterData.get('people', id, conditions);
          if (!person) {
            return context.json(
              { code: 'NOT_FOUND', message: 'Record not found' },
              404,
            );
          }
          return context.json({
            data: await app.container.resolve(onboardingServiceToken).plan(id),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // 不需要: an item of this person's kit they will not be given — they
    // brought their own monitor, they work on Windows — or the mark taken
    // back. It is part of the person, so it takes the people `update`
    // grant; nothing is proposed or ordered for a marked item, and it no
    // longer keeps them in 入职准备.
    routes.post(
      '/people/:id/onboarding/waive',
      docs.write({
        summary: "Waive an item of a joiner's kit",
        operationId: 'waivePersonOnboardingItem',
        description:
          'The whole item (`waived`), or some of its quantity (`fewer`); needs the people update grant.',
        body: waiveInput,
      }),
      async (context) => {
        try {
          const conditions = await decideCollection(
            context,
            'people',
            'update',
          );
          const id = context.req.param('id');
          const person = await masterData.get('people', id, {
            ...conditions,
            fieldAccess: undefined,
          });
          if (!person) {
            return context.json(
              { code: 'NOT_FOUND', message: 'Record not found' },
              404,
            );
          }
          // The whole item (`waived`), or some of its quantity (`fewer`,
          // 2026-10-28).
          const input = waiveInput.parse(await readJsonObject(context));
          const onboarding = app.container.resolve(onboardingServiceToken);
          return context.json({
            data:
              'fewer' in input
                ? await onboarding.waiveSome(
                    id,
                    input.key,
                    input.fewer,
                    principalId(context),
                  )
                : await onboarding.waive(
                    id,
                    input.key,
                    input.waived,
                    principalId(context),
                  ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // A department's onboarding tab: its default kit (or the one it takes from
    // above), and each of its positions with its own kit or the default's.
    // Read under the department's read grant; every change is the kits' or
    // the department's own write.
    routes.get(
      '/departments/:id/onboarding-kits',
      docs.closedRead({
        summary: "List a department's onboarding kits",
        operationId: 'listDepartmentOnboardingKits',
        errors: [404],
        optOut:
          "The department's onboarding tab: kit configuration, which Asset Steward applies through its `itam onboarding plan` command.",
      }),
      async (context) => {
        try {
          const conditions = await decideCollection(
            context,
            'departments',
            'read',
          );
          const id = context.req.param('id');
          const department = await masterData.get(
            'departments',
            id,
            conditions,
          );
          if (!department) {
            return context.json(
              { code: 'NOT_FOUND', message: 'Record not found' },
              404,
            );
          }
          return context.json({
            data: await app.container
              .resolve(onboardingServiceToken)
              .departmentKits(id),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // Renames a position (2026-10-22), held or not: its holders and its kit
    // follow. A change to the department's positions, under that grant.
    routes.post(
      '/departments/:id/positions/rename',
      docs.write({
        summary: "Rename a department's position",
        operationId: 'renameDepartmentPosition',
        description: 'Its holders and its kit follow.',
        body: renamePositionSchema,
      }),
      async (context) => {
        try {
          const body = renamePositionSchema.parse(
            await readJsonObject(context),
          );
          const conditions = await decideFor(context, 'departments', 'update', {
            fields: { input: ['positions'] },
          });
          const department = await masterData.renamePosition(
            context.req.param('id'),
            body.from,
            body.to,
            principalId(context),
            conditions,
          );
          return context.json({ data: department });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // 重新建议: Asset Steward chooses this joiner's equipment again, in the
    // background. Only their 入职负责人 may ask, because the run is made as
    // that person, under their grants and in their conversations; anybody
    // else hands the joiner over first. Answers at once — the card follows
    // the run through the plan's `advice`.
    routes.post(
      '/people/:id/onboarding/advise',
      docs.write({
        summary: "Ask Asset Steward to suggest a joiner's equipment again",
        operationId: 'advisePersonOnboarding',
        description:
          "Only the joiner's onboarding owner; answers `202` when a run started.",
      }),
      async (context) => {
        try {
          const conditions = await decideCollection(context, 'people', 'read');
          const id = context.req.param('id');
          const person = await masterData.get('people', id, conditions);
          if (!person) {
            return context.json(
              { code: 'NOT_FOUND', message: 'Record not found' },
              404,
            );
          }
          if (person.onboardingOwnerId !== principalId(context))
            throw new BusinessRuleError(
              'Only the onboarding owner can ask Asset Steward for suggestions',
              'NOT_OWNER',
            );
          const result = await app.container
            .resolve(onboardingAdvisorToken)
            .advise(id);
          return context.json({ data: result }, result.started ? 202 : 200);
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.get(
      '/people/:id/recovery',
      docs.closedRead({
        summary: 'Get what is to be recovered from a leaver',
        operationId: 'getPersonRecovery',
        errors: [404],
        optOut:
          "The person page's handover list, with the leaver's sign-in account and who may disable it; Asset Steward reads what a person holds through `people holdings` and `itam record get`.",
      }),
      async (context) => {
        try {
          const conditions = await decideCollection(context, 'people', 'read');
          const id = context.req.param('id');
          const person = await masterData.get('people', id, conditions);
          if (!person) {
            return context.json(
              { code: 'NOT_FOUND', message: 'Record not found' },
              404,
            );
          }
          const access = await readSet(
            (name) =>
              name === 'people'
                ? Promise.resolve(conditions)
                : maybeDecide(context, name, 'read'),
            [...OWNED_COLLECTIONS, 'stockHoldings', 'entitlementSeats'],
          );
          const read = async (name: string) => access.get(name);
          const items = recoveryPlan(
            await masterData.personHoldings(id, undefined, read),
          ).filter((item) => item.handling !== 'none');
          // Apply the same ownership and open-state predicates to both lists.
          const allowed = new Map<string, DatabaseAuthorizationConditions>();
          if (access.can('people', 'userId')) {
            for (const entry of OWNED_BY_USER) {
              const grant = access.get(entry.collection);
              const fields = ['id', entry.field, entry.label];
              if (entry.label2) fields.push(entry.label2);
              if (entry.open) fields.push(entry.open.column);
              if (entry.since) fields.push(entry.since.column);
              if (entry.assetType && 'column' in entry.assetType)
                fields.push(entry.assetType.column);
              if (grant && access.can(entry.collection, ...fields))
                allowed.set(entry.collection, grant);
            }
          }
          // What they had the moment they left, which is what the live list
          // is progress against. Anything in it that is no longer held has
          // been settled — the list stays whole so the reader sees what was
          // done as well as what is left, and a count of five that becomes a
          // count of two says nothing about which three.
          const snapshot = await masterData.belongingsSnapshot(
            id,
            read,
            allowed,
          );
          const owned = await masterData.personOwnedRecords(id, allowed);
          const outstanding = new Set(
            items.map((item) => `${item.kind}:${item.id}`),
          );
          const settled = (snapshot?.items ?? []).filter(
            (item) => !outstanding.has(`${item.kind}:${item.id}`),
          );
          // A record handed over leaves the list the same way a device
          // returned does, so it counts the same. Only the collections this
          // caller may read are counted, as only those are listed.
          const stillOwned = new Set(
            owned.map((record) => `${record.collection}:${record.id}`),
          );
          const settledOwned = (snapshot?.owned ?? []).filter(
            (record) => !stillOwned.has(`${record.collection}:${record.id}`),
          );
          const done = settled.length + settledOwned.length;
          const total = done + items.length + owned.length;
          // The sign-in they had, and whether it still signs in. Leaving does
          // not end it — the register marks a person, not an account — so the
          // page says so, and says once it is done. Whether this reader may
          // disable it decides whether the page offers the way there or names
          // who can: the users page is root's in this application.
          let account: {
            readonly name: string;
            readonly username: string | null;
            readonly disabled: boolean;
            /** Disabled by leaving, rather than by somebody's hand. */
            readonly disabledOnLeaving: boolean;
            readonly canDisable: boolean;
          } | null = null;
          const userId =
            typeof person.userId === 'string' && person.userId
              ? person.userId
              : null;
          if (userId && app.container.has(userAdministrationServiceToken)) {
            const user = await app.container
              .resolve(userAdministrationServiceToken)
              .get(userId);
            if (user)
              account = {
                name: user.name,
                username: user.username ?? null,
                disabled: user.disabledAt !== null,
                disabledOnLeaving: app.container.has(leaverAccountsToken)
                  ? await app.container
                      .resolve(leaverAccountsToken)
                      .disabledOnLeaving(id)
                  : false,
                canDisable:
                  (
                    await context.get('authz').authorize({
                      resource: { type: 'user', id: userId },
                      action: 'disable',
                    })
                  ).effect !== 'deny',
              };
          }
          return context.json({
            data: {
              // The page shows the leaving sentence only for somebody who has
              // left, and that answer belongs with the plan rather than to a
              // second request for the record.
              // Named, so an act on one of their things elsewhere — a device's
              // own page — can say whose handover it moved.
              name: typeof person.name === 'string' ? person.name : null,
              employmentStatus: person.employmentStatus ?? null,
              leaveDate: person.leaveDate ?? null,
              items,
              settled,
              owned,
              settledOwned,
              // Shown from the moment there is a snapshot, including before
              // anything is settled: 0 / 5 is the size of the job, which is
              // worth knowing before starting it.
              progress: snapshot ? { done, total } : null,
              account,
            },
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.post(
      '/people/:id/mark-left',
      docs.write({
        summary: 'Mark a person as left',
        operationId: 'markPersonLeft',
      }),
      async (context) => {
        try {
          // A business operation, so it is decided on its own resource.
          const conditions = await decideFor(context, 'people', 'markLeft');
          return context.json({
            data: await masterData.markPersonLeft(
              context.req.param('id'),
              principalId(context),
              conditions,
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // AI 整理 in 新建型号 / 新建软件产品: the assistant's reading, checked
    // against the master data before the dialog takes it. Asks for
    // `create`, the grant the dialog itself needs; writes nothing.
    routes.post(
      '/:collection/capture/match',
      docs.write({
        summary: 'Match a read model or software product to master data',
        operationId: 'matchMasterCapture',
        description:
          'AI fill in the create dialogs of models and software products; stores nothing, needs the right to create them.',
        parameters: [
          {
            ...collectionParam,
            schema: { type: 'string', enum: [...MASTER_CAPTURE_COLLECTIONS] },
          },
        ],
        body: masterCaptureSchema,
      }),
      async (context) => {
        const collection = context.req.param('collection');
        try {
          if (
            !MASTER_CAPTURE_COLLECTIONS.includes(
              collection as MasterCaptureCollection,
            )
          )
            throw new ValidationError('Unknown collection');
          await decideFor(context, collection, 'create');
          const input = masterCaptureSchema.parse(
            await readJsonObject(context),
          );
          return context.json({
            data: await matchMasterCapture(
              app.container.resolve(databaseManagerToken),
              collection as MasterCaptureCollection,
              input,
              (name) => maybeDecide(context, name, 'read'),
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.post(
      '/:collection/:id/move',
      docs.write({
        summary: 'Move a master-data record in its tree',
        operationId: 'moveMasterRecord',
        parameters: [collectionParam],
        body: moveSchema,
      }),
      async (context) => {
        const collection = context.req.param('collection');
        try {
          const body = moveSchema.parse(await readJsonObject(context));
          const conditions = await decideFor(context, collection, 'update', {
            fields: { input: ['parentId', 'sort'] },
          });
          await masterData.move(
            collection,
            context.req.param('id'),
            body,
            principalId(context),
            conditions,
          );
          return context.json({ data: { ok: true } });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.post(
      '/:collection',
      docs.write({
        summary: 'Create a master-data record',
        operationId: 'createMasterRecord',
        description: "The body is the Collection's own fields.",
        parameters: [collectionParam, originQuery],
        body: ItamRecord,
        response: recordResponse(),
        created: true,
        errors: [409],
      }),
      async (context) => {
        const collection = context.req.param('collection');
        try {
          const schema = masterDataSchema(collection);
          if (!schema) throw new ValidationError('Unknown collection');
          const input = {
            ...CREATE_DEFAULTS[collection],
            ...schema.strict().parse(await readJsonObject(context)),
          };
          const conditions = await decideFor(context, collection, 'create', {
            fields: { input: Object.keys(input) },
          });
          const created = await masterData.create(
            collection,
            input,
            principalId(context),
            conditions,
            aiOrigin(context),
          );
          return context.json({ data: created }, 201);
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.patch(
      '/:collection/:id',
      docs.write({
        summary: 'Update a master-data record',
        operationId: 'updateMasterRecord',
        description: "The body is the Collection's own fields.",
        parameters: [collectionParam, originQuery],
        body: ItamRecord,
        response: recordResponse(),
        errors: [409],
      }),
      async (context) => {
        const collection = context.req.param('collection');
        try {
          const schema = masterDataSchema(collection);
          if (!schema) throw new ValidationError('Unknown collection');
          const input = schema
            .strict()
            .partial()
            .parse(await readJsonObject(context));
          if (Object.keys(input).length === 0) {
            throw new ValidationError('Nothing to update');
          }
          const conditions = await decideFor(context, collection, 'update', {
            fields: { input: Object.keys(input) },
          });
          const updated = await masterData.update(
            collection,
            context.req.param('id'),
            input,
            principalId(context),
            conditions,
            aiOrigin(context),
          );
          return context.json({ data: updated });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.delete(
      '/:collection/:id',
      docs.write({
        summary: 'Delete a master-data record',
        operationId: 'deleteMasterRecord',
        parameters: [collectionParam],
        errors: [409],
      }),
      async (context) => {
        const collection = context.req.param('collection');
        try {
          const conditions = await decideCollection(
            context,
            collection,
            'delete',
          );
          await masterData.delete(
            collection,
            context.req.param('id'),
            principalId(context),
            conditions,
          );
          return context.json({ data: { deleted: 1 } });
        } catch (error) {
          return deleteError(context, error);
        }
      },
    );

    router.route('/itam/master', routes);
    return router;
  });
