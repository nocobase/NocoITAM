import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { lifecycleDescriptionView } from '@nocobase/lifecycle';
import { Hono } from 'hono';
import { z } from 'zod';

type Row = Record<string, unknown>;

import {
  approvalServiceToken,
  disposalServiceToken,
  historyServiceToken,
} from '../../providers/index.js';
import {
  DATA_WIPE_OPTIONS,
  DISPOSAL_METHODS,
  DISPOSAL_REASONS,
  WIPE_METHODS,
} from '../../providers/itam/disposals.js';
import { DISPOSAL_LIFECYCLE } from '../../lifecycles/disposals.js';
import { approverDirectoryToken } from '../../providers/itam/approvers.js';
import { ITAM_SETTINGS_RESOURCE } from '../../providers/itam/collections.js';
import { lifecycleRuntimeToken } from '../../providers/itam/lifecycles.js';
import { READ_ACTIONS } from '../../providers/itam-agents/actions.js';
import { createCrudRoutes } from './crud-routes.js';
import { listWithMine } from './mine-view.js';
import {
  OPT_OUT,
  errorResponse,
  itamAccess,
  itamApi,
  principalId,
  readJsonObject,
  requireGrant,
} from './http.js';

/** `/api/itam/disposals`: device list, approval steps and execution. */
const id = z.string().min(1).max(64);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const disposalSchema = z.object({
  method: z.enum(DISPOSAL_METHODS),
  reason: z.enum(DISPOSAL_REASONS),
  // Required from 2026-10-20: why the devices go, in words.
  description: z.string().trim().min(1).max(20000),
  ownerId: id.optional(),
  requestedAt: date.nullable().optional(),
  currency: z.string().trim().max(8).nullable().optional(),
  // How it is to be carried out: stated with the request, corrected while
  // it is still open, confirmed by the execution.
  recipientVendorId: id.nullable().optional(),
  recipientName: z.string().trim().max(255).nullable().optional(),
  dataWipe: z.enum(DATA_WIPE_OPTIONS).nullable().optional(),
  wipeMethod: z.enum(WIPE_METHODS).nullable().optional(),
  deviceIds: z.array(id).max(1000).optional(),
});

const devicesInput = z.object({ deviceIds: z.array(id).max(1000) }).strict();
const submitInput = z.object({ approverId: id.optional() }).strict();
const decideInput = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    comment: z.string().max(2000).optional(),
  })
  .strict();
const executeInput = z
  .object({
    disposedAt: date.optional(),
    proceeds: z.number().min(0).nullable().optional(),
    expenses: z.number().min(0).nullable().optional(),
    currency: z.string().trim().max(8).nullable().optional(),
    recipientVendorId: id.nullable().optional(),
    recipientName: z.string().trim().max(255).nullable().optional(),
    dataWipe: z.enum(DATA_WIPE_OPTIONS),
    wipeMethod: z.enum(WIPE_METHODS).nullable().optional(),
    executedById: id.nullable().optional(),
  })
  .strict();

const docs = itamApi('ITAM disposals');
const read = READ_ACTIONS.disposals;

export const disposalRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const disposals = app.container.resolve(disposalServiceToken);
    const approvals = app.container.resolve(approvalServiceToken);
    const database = app.container.resolve(databaseManagerToken);
    const history = app.container.resolve(historyServiceToken);
    const lifecycles = app.container.resolve(lifecycleRuntimeToken);
    const approverDirectory = app.container.resolve(approverDirectoryToken);
    const approverRangeSchema = z.object({
      anyone: z.boolean(),
      roles: z.array(z.string().min(1).max(128)).max(50),
      users: z.array(id).max(100),
      revision: z.number().int().nonnegative(),
      requestId: z.string().min(1).max(128),
    });

    const routes = createCrudRoutes({
      collection: 'disposals',
      api: {
        docs,
        noun: 'disposal',
        nouns: 'disposals',
        name: 'Disposal',
        names: 'Disposals',
        command: 'disposals',
        action: read,
      },
      service: disposals,
      history,
      // 我的 and 待我审批, and whether each row waits on this reader
      // (2026-10-20): what waits on whom lives in the approval, not the
      // record (`mine-view.ts`).
      list: listWithMine({
        database,
        approvals,
        collection: 'disposals',
        subjectType: 'disposal',
        list: (options, conditions) => disposals.list(options, conditions),
      }),
      createSchema: disposalSchema,
      relationInputs: ['deviceIds'],
      // 负责人 stays editable while the request is open, the way the rest
      // of it does; `update` already refuses anything past
      // draft / rejected, and the approval settles it.
      updateSchema: disposalSchema.omit({ deviceIds: true }).partial(),
      middleware: itamAccess(app.container),
      before: (routes, { decide, operationContext, operation }) => {
        // The lifecycle as its flowchart draws it (2026-10-18): states and
        // transitions, from source; nothing about any one disposal.
        routes.get(
          '/lifecycle',
          docs.closedRead({
            summary: 'Describe the disposal lifecycle',
            operationId: 'getDisposalLifecycle',
            optOut: OPT_OUT.lifecycle,
          }),
          async (context) => {
            try {
              await decide(context, 'read');
              return context.json({
                data: lifecycleDescriptionView(lifecycles, DISPOSAL_LIFECYCLE),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        // 设置 → 报废流程 (2026-10-18): whom a submitter may ask to approve.
        // Anybody who may read disposals may see it, as the picker shows
        // the people anyway; changing it is the settings' own grant.
        routes.get(
          '/lifecycle/approvers',
          docs.closedRead({
            summary: 'Get who may approve disposals',
            operationId: 'getDisposalApproverRange',
            optOut: OPT_OUT.approvers,
          }),
          async (context) => {
            try {
              await decide(context, 'read');
              return context.json({
                data: await approverDirectory.approverRangeView('disposal'),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.put(
          '/lifecycle/approvers',
          docs.write({
            summary: 'Set who may approve disposals',
            operationId: 'setDisposalApproverRange',
            description: 'Needs the right to change the ITAM settings.',
            body: approverRangeSchema,
          }),
          requireGrant(ITAM_SETTINGS_RESOURCE, 'update'),
          async (context) => {
            try {
              const input = approverRangeSchema.parse(
                await readJsonObject(context),
              );
              return context.json({
                data: await approverDirectory.saveApproverRange(
                  'disposal',
                  input,
                  principalId(context),
                ),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        // Where one disposal stands on it: its state, what the reader may
        // do next and why not, the moves it made, and the notifications
        // they owe — never the record itself, whose fields the reader's
        // field rules shape on the record's own route.
        routes.get(
          '/:id/lifecycle',
          docs.closedRead({
            summary: "Get a disposal's lifecycle state",
            operationId: 'getDisposalLifecycleState',
            description:
              'Its state, the moves the reader may make now and why not, the moves it made and the notifications they owe.',
            errors: [404],
            optOut:
              "The detail page's action bar: which moves the reader may make now. Agents read the disposal and its history instead.",
          }),
          async (context) => {
            try {
              const conditions = await decide(context, 'read');
              const disposalId = context.req.param('id');
              if (!(await disposals.get(disposalId, conditions)))
                return context.json(
                  { code: 'NOT_FOUND', message: 'Record not found' },
                  404,
                );
              // The definition the disposal is bound to (2026-11-23).
              const bound = await lifecycles.boundLifecycle(
                DISPOSAL_LIFECYCLE,
                disposalId,
              );
              const view = await lifecycles.view(bound, disposalId, {
                id: principalId(context),
              });
              return context.json({
                data: {
                  state: view.state,
                  version: view.version,
                  available: view.available.map((transition) => ({
                    name: transition.name,
                    allowed: transition.allowed,
                    blockers: transition.blockers.map((blocker) => ({
                      code: blocker.code,
                      kind: blocker.kind,
                    })),
                  })),
                  history: view.history.transitions.map((entry) => ({
                    transition: entry.transition,
                    from: entry.from,
                    to: entry.to,
                    actorId: entry.actorId,
                    at: entry.at,
                  })),
                  effects: view.history.effectRuns.map((run) => ({
                    effect: run.effect,
                    status: run.status,
                    attempts: run.attempts,
                  })),
                },
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        // The disposals a device is or was listed on, for its detail page.
        routes.get(
          '/for-device/:deviceId',
          docs.read({
            summary: 'List the disposals of a device',
            operationId: 'listDeviceDisposals',
            description: 'The disposals the device is or was listed on.',
            command: 'disposals for-device',
            action: read,
          }),
          async (context) => {
            try {
              const conditions = await decide(context, 'read');
              const rows = await disposals.forDevice(
                context.req.param('deviceId'),
              );
              // Row and field rules apply as on the disposal itself: a
              // disposal the caller may not read is left out.
              const data: Row[] = [];
              for (const row of rows) {
                const visible = await disposals.get(String(row.id), conditions);
                if (visible) data.push(visible);
              }
              return context.json({ data });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.get(
          '/:id/devices',
          docs.read({
            summary: "List a disposal's devices",
            operationId: 'listDisposalDevices',
            description:
              "Their book values only for a reader who may see the disposal's costs.",
            errors: [404],
            command: 'disposals devices',
            action: read,
          }),
          async (context) => {
            try {
              const conditions = await decide(context, 'read');
              if (!(await disposals.get(context.req.param('id'), conditions)))
                return context.json(
                  { code: 'NOT_FOUND', message: 'Record not found' },
                  404,
                );
              const canSeeCost =
                (conditions.fieldAccess?.output ?? '*') === '*' ||
                (conditions.fieldAccess?.output ?? '*').includes(
                  'bookValueTotal',
                );
              const rows = await disposals.devices(context.req.param('id'));
              return context.json({
                data: canSeeCost
                  ? rows
                  : rows.map(
                      ({ bookValue: _b, currentBookValue: _c, ...rest }) =>
                        rest,
                    ),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        routes.get(
          '/:id/approvals',
          docs.read({
            summary: "List a disposal's approvals",
            operationId: 'listDisposalApprovals',
            errors: [404],
            command: 'disposals approvals',
            action: read,
          }),
          async (context) => {
            try {
              const conditions = await decide(context, 'read');
              if (!(await disposals.get(context.req.param('id'), conditions)))
                return context.json(
                  { code: 'NOT_FOUND', message: 'Record not found' },
                  404,
                );
              return context.json({
                data: await approvals.forSubject(
                  'disposal',
                  context.req.param('id'),
                ),
              });
            } catch (error) {
              return errorResponse(context, error);
            }
          },
        );
        operation(
          'devices',
          'update',
          {
            summary: "Set a disposal's devices",
            operationId: 'setDisposalDevices',
            body: devicesInput,
          },
          (context, disposalId, body, conditions) =>
            disposals.setDevices(
              disposalId,
              devicesInput.parse(body).deviceIds,
              operationContext(context),
              conditions,
            ),
        );
        operation(
          'submit',
          'submit',
          {
            summary: 'Submit a disposal for approval',
            operationId: 'submitDisposal',
            body: submitInput,
          },
          (context, disposalId, body, conditions) =>
            disposals.submit(
              disposalId,
              submitInput.parse(body).approverId,
              operationContext(context),
              conditions,
            ),
        );
        operation(
          'withdraw',
          'submit',
          {
            summary: 'Withdraw a disposal from approval',
            operationId: 'withdrawDisposal',
          },
          (context, disposalId, _body, conditions) =>
            disposals.withdraw(
              disposalId,
              operationContext(context),
              conditions,
            ),
        );
        operation(
          'decide',
          'approve',
          {
            summary: 'Approve or reject a disposal',
            operationId: 'decideDisposal',
            body: decideInput,
          },
          (context, disposalId, body, conditions) => {
            const input = decideInput.parse(body);
            return disposals.decide(
              disposalId,
              input.decision,
              input.comment,
              operationContext(context),
              conditions,
            );
          },
        );
        operation(
          'execute',
          'execute',
          {
            summary: 'Carry out a disposal',
            operationId: 'executeDisposal',
            body: executeInput,
          },
          (context, disposalId, body, conditions) =>
            disposals.execute(
              disposalId,
              executeInput.parse(body),
              operationContext(context),
              conditions,
            ),
        );
      },
    });

    router.route('/itam/disposals', routes);
    return router;
  });
