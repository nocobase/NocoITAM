import type { AuthorizationEnv } from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { z } from 'zod';

import {
  deviceConnectionsServiceToken,
  deviceReviewServiceToken,
  deviceServiceToken,
  deviceSyncServiceToken,
} from '../../providers/index.js';
import {
  DEVICE_SOURCES,
  SourceError,
} from '../../providers/itam/device-sources.js';
import {
  compileAuthzScope,
  outputFields,
} from '../../providers/itam/authz-filter.js';
import {
  deviceSyncFollowUpToken,
  FOLLOW_UP_TABS,
} from '../../providers/itam/device-sync-followup.js';
import { ITAM_SETTINGS_RESOURCE } from '../../providers/itam/collections.js';
import { BusinessRuleError } from '../../providers/itam/errors.js';
import {
  decideFor,
  errorResponse,
  itamAccess,
  itamApi,
  principalId,
  readJsonObject,
  requireGrant,
  type ItamContext,
} from './http.js';

const VIEWS = [
  'checks',
  'unregistered',
  'unmanaged',
  'ignored',
  // 不需要纳管 (2026-10-15), listed under 只在台账.
  'exempted',
  // 忽略 on a difference (2026-10-16), listed under 信息不一致.
  'dismissed',
  // Linked by hand, and records silent too long, both listed under 只在
  // MDM (2026-10-16).
  'linked',
  'silent',
] as const;
const CHECK_KINDS = ['stale', 'userMismatch', 'statusMismatch'] as const;

const followUpInput = z
  .object({
    // One part alone (2026-10-22): the reader's devices' (`own`) or the
    // asset managers' (`shared`); both when none is named.
    part: z.enum(['own', 'shared']).optional(),
    // One tab of MDM 核对 alone (2026-10-22).
    tab: z.enum(FOLLOW_UP_TABS).optional(),
  })
  .strict();
const resumeInput = z
  .object({ steps: z.array(z.number().int().min(1)).min(1).max(30) })
  .strict();
const linkInput = z.object({ deviceId: z.string().min(1).max(64) });
const reasonInput = z.object({ reason: z.string().trim().min(1).max(500) });
const checkInput = z.object({ kind: z.enum(CHECK_KINDS) });

const docs = itamApi('ITAM device sync');
const SETTINGS = 'Needs the right to change the ITAM settings.';
const REVIEW_OPT_OUT =
  'The MDM review page as it shows it; Asset Steward reads the same differences through its `itam device-sync review` command.';

/**
 * `/api/itam/device-sync`: where each device management platform stands
 * and a pull started by hand (2026-10-14, both on 设置 → 设备同步 and so
 * under the settings grant), and — step 2, 2026-10-15 — where the platforms
 * and the register disagree and what a person decides about it. Those are
 * the devices' business: a list takes devices `read`, a link or 忽略
 * the device's `update`, and keeping a platform record off the register
 * (or taking it back) devices `create`, the act it stands in for.
 */
export const deviceSyncRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const routes = new Hono<AuthorizationEnv>();
    const sync = app.container.resolve(deviceSyncServiceToken);
    const review = app.container.resolve(deviceReviewServiceToken);
    const devices = app.container.resolve(deviceServiceToken);
    const database = app.container.resolve(databaseManagerToken);
    const connections = app.container.resolve(deviceConnectionsServiceToken);
    const followUp = app.container.resolve(deviceSyncFollowUpToken);

    routes.use('*', ...itamAccess(app.container));
    const settingsGrant = requireGrant(ITAM_SETTINGS_RESOURCE, 'update');

    routes.get(
      '/',
      settingsGrant,
      docs.closedRead({
        summary: 'Get where device sync stands',
        operationId: 'getDeviceSyncStatus',
        description: `Each device management platform and its latest pulls. ${SETTINGS}`,
        optOut:
          'The device sync settings page: configuration and its runs, not business data.',
      }),
      async (context) => {
        try {
          return context.json({ data: await sync.status() });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // Answers with the runs as soon as they are open; the pulls carry on,
    // and the page asks `GET /` again until none is running.
    routes.post(
      '/run',
      settingsGrant,
      docs.write({
        summary: 'Start a device sync',
        operationId: 'startDeviceSync',
        description: `Answers \`202\` with the runs as soon as they are open; the pulls carry on. ${SETTINGS}`,
      }),
      async (context) => {
        try {
          const runs = await sync.start('manual', principalId(context));
          if (runs.length === 0)
            throw new BusinessRuleError(
              'No device management platform is configured',
              'deviceSync.notConfigured',
            );
          return context.json({ data: runs }, 202);
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // A platform's connection entered here rather than in `config.yml`
    // (2026-10-15), under the same settings grant. The client secret goes
    // in and never comes back out.
    const sourceParam = z.enum(DEVICE_SOURCES);
    const connectionInput = z.object({
      tenantId: z.string().max(255).optional(),
      url: z.string().max(1024).optional(),
      clientId: z.string().max(255).optional(),
      clientSecret: z.string().max(4096).optional(),
    });

    routes.get(
      '/connections',
      settingsGrant,
      docs.closedRead({
        summary: 'List the device management connections',
        operationId: 'listDeviceSyncConnections',
        description: `Never the client secret. ${SETTINGS}`,
        optOut: 'Connection settings for the platforms, not business data.',
      }),
      async (context) => {
        try {
          return context.json({
            data: {
              secretsReady: connections.secretsReady(),
              connections: await connections.describe(),
            },
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.put(
      '/connections/:source',
      settingsGrant,
      docs.write({
        summary: 'Save a device management connection',
        operationId: 'saveDeviceSyncConnection',
        description: `The client secret goes in and never comes back out. ${SETTINGS}`,
        body: connectionInput,
      }),
      async (context) => {
        try {
          const source = sourceParam.parse(context.req.param('source'));
          const input = connectionInput.parse(await readJsonObject(context));
          return context.json({
            data: await connections.save(source, input, principalId(context)),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.delete(
      '/connections/:source',
      settingsGrant,
      docs.write({
        summary: 'Remove a device management connection',
        operationId: 'removeDeviceSyncConnection',
        description: SETTINGS,
      }),
      async (context) => {
        try {
          const source = sourceParam.parse(context.req.param('source'));
          await connections.remove(source, principalId(context));
          return context.json({ data: { source } });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // Signs in and reads one page, storing nothing. A refused sign-in or a
    // missing permission is the answer the person asked for, not an error.
    routes.post(
      '/connections/:source/test',
      settingsGrant,
      docs.write({
        summary: 'Test a device management connection',
        operationId: 'testDeviceSyncConnection',
        description: `Signs in and reads one page, storing nothing; a refused sign-in is answered \`ok: false\`. ${SETTINGS}`,
        body: connectionInput,
      }),
      async (context) => {
        try {
          const source = sourceParam.parse(context.req.param('source'));
          const input = connectionInput.parse(await readJsonObject(context));
          try {
            const result = await connections.test(source, input);
            return context.json({ data: { ok: true, ...result } });
          } catch (error) {
            if (!(error instanceof SourceError)) throw error;
            return context.json({
              data: {
                ok: false,
                failureCode: error.code,
                failure: error.message,
              },
            });
          }
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    /** The ids among `ids` the caller may act on with `action`. */
    const devicesInScope = async (
      context: ItamContext,
      action: string,
      ids: readonly string[],
    ): Promise<Set<string>> => {
      const conditions = await decideFor(context, 'devices', action);
      if (ids.length === 0) return new Set();
      const rows = await database
        .query()
        .selectFrom('devices')
        .select('id')
        .where((eb) => compileAuthzScope(eb, conditions.scope))
        .where('id', 'in', [...ids])
        .execute<{ id: string }>();
      return new Set(rows.map((row) => row.id));
    };

    /** Refuses unless the caller may `action` this device. */
    const requireDevice = async (
      context: ItamContext,
      action: string,
      deviceId: string,
    ) => {
      const conditions = await decideFor(context, 'devices', action);
      if (!(await devices.get(deviceId, conditions)))
        throw new BusinessRuleError('Device not found', 'deviceSync.noDevice');
    };

    // MDM 核对: one view at a time. Everything here concerns devices, so
    // it is listed to whoever may read them.
    routes.get(
      '/review',
      docs.closedRead({
        summary: 'List the devices of one MDM review view',
        operationId: 'listDeviceSyncReview',
        parameters: [
          {
            name: 'view',
            in: 'query',
            description: '`checks` when left out.',
            schema: { type: 'string', enum: [...VIEWS] },
          },
        ],
        optOut: REVIEW_OPT_OUT,
      }),
      async (context) => {
        try {
          const view = z
            .enum(VIEWS)
            .parse(
              new URL(context.req.url).searchParams.get('view') ?? 'checks',
            );
          if (view === 'checks' || view === 'dismissed') {
            const checks = await review.checks({
              dismissed: view === 'dismissed',
            });
            const visible = await devicesInScope(
              context,
              'read',
              checks.map((check) => check.deviceId),
            );
            return context.json({
              data: checks.filter((check) => visible.has(check.deviceId)),
            });
          }
          if (view === 'linked') {
            const rows = await review.linkedByHand();
            const visible = await devicesInScope(
              context,
              'read',
              rows.map((row) => row.linkedDevice.id),
            );
            return context.json({
              data: rows.filter((row) => visible.has(row.linkedDevice.id)),
            });
          }
          if (view === 'unmanaged' || view === 'exempted') {
            const rows =
              view === 'unmanaged'
                ? await review.unmanaged()
                : await review.exempted();
            const visible = await devicesInScope(
              context,
              'read',
              rows.map((row) => row.id),
            );
            return context.json({
              data: rows.filter((row) => visible.has(row.id)),
            });
          }
          await decideFor(context, 'devices', 'read');
          return context.json({
            data:
              view === 'unregistered'
                ? await review.unregistered()
                : view === 'silent'
                  ? await review.silent()
                  : await review.ignored(),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // MDM 跟进 on MDM 核对 (2026-10-17): the reader's own items worked out
    // now rather than after the next pull, for their 收件箱. Whoever may
    // read devices may ask; the run reads only what they may read.
    routes.post(
      '/followUp',
      docs.write({
        summary: "Work out the reader's MDM follow-up now",
        operationId: 'askDeviceSyncFollowUp',
        description: 'Rather than after the next pull; needs read on devices.',
        body: followUpInput,
      }),
      async (context) => {
        try {
          await decideFor(context, 'devices', 'read');
          const body: unknown = await context.req.json().catch(() => ({}));
          const { part, tab } = followUpInput.parse(body ?? {});
          return context.json({
            data: await followUp.ask(principalId(context), part, tab),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // Steps a follow-up carried out left out, ticked on its card afterwards
    // and carried out now (2026-10-22). Its person alone.
    routes.post(
      '/followUps/:id/resume',
      docs.write({
        summary: 'Carry out steps a follow-up left out',
        operationId: 'resumeDeviceSyncFollowUp',
        description: 'Its person alone.',
        body: resumeInput,
      }),
      async (context) => {
        try {
          await decideFor(context, 'devices', 'read');
          const body: unknown = await context.req.json().catch(() => ({}));
          const { steps } = resumeInput.parse(body ?? {});
          return context.json({
            data: await followUp.resume(
              context.req.param('id'),
              principalId(context),
              steps,
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // The other people's MDM 跟进 on MDM 核对, for an asset manager to read
    // (2026-10-17); an empty list for anybody else.
    routes.get(
      '/followUps',
      docs.closedRead({
        summary: "List other people's MDM follow-ups",
        operationId: 'listDeviceSyncFollowUps',
        description: 'For an asset manager; an empty list for anybody else.',
        optOut: REVIEW_OPT_OUT,
      }),
      async (context) => {
        try {
          await decideFor(context, 'devices', 'read');
          return context.json({
            data: await followUp.others(principalId(context)),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    const managedId = (context: ItamContext) => context.req.param('id') ?? '';

    routes.post(
      '/devices/:id/link',
      docs.write({
        summary: 'Link a platform record to a device',
        operationId: 'linkManagedDevice',
        description: "Needs the device's update grant.",
        body: linkInput,
      }),
      async (context) => {
        try {
          const { deviceId } = linkInput.parse(await readJsonObject(context));
          await requireDevice(context, 'update', deviceId);
          return context.json({
            data: await review.link(
              managedId(context),
              deviceId,
              principalId(context),
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.post(
      '/devices/:id/unlink',
      docs.write({
        summary: 'Unlink a platform record from its device',
        operationId: 'unlinkManagedDevice',
        description:
          "Needs the device update grant, then the linked device's own.",
      }),
      async (context) => {
        try {
          // Decided before the record is read, so a caller without the
          // grant cannot tell a missing, an unlinked and a linked record
          // apart by the response.
          await decideFor(context, 'devices', 'update');
          const row = await database
            .query()
            .selectFrom('managedDevices')
            .select('deviceId')
            .where('id', '=', managedId(context))
            .executeTakeFirst<{ deviceId: string | null }>();
          if (row?.deviceId)
            await requireDevice(context, 'update', row.deviceId);
          return context.json({
            data: await review.unlink(managedId(context), principalId(context)),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.post(
      '/devices/:id/ignore',
      docs.write({
        summary: 'Keep a platform record off the register',
        operationId: 'ignoreManagedDevice',
        description:
          'Needs the right to create devices, the act it stands in for.',
        body: reasonInput,
      }),
      async (context) => {
        try {
          const { reason } = reasonInput.parse(await readJsonObject(context));
          await decideFor(context, 'devices', 'create');
          return context.json({
            data: await review.ignore(
              managedId(context),
              reason,
              principalId(context),
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.post(
      '/devices/:id/restore',
      docs.write({
        summary: 'Take an ignored platform record back',
        operationId: 'restoreManagedDevice',
      }),
      async (context) => {
        try {
          await decideFor(context, 'devices', 'create');
          return context.json({
            data: await review.restore(
              managedId(context),
              principalId(context),
            ),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // 忽略: this difference, with what was seen, is not raised again.
    routes.post(
      '/checks/:deviceId/dismiss',
      docs.write({
        summary: 'Dismiss a device sync difference',
        operationId: 'dismissDeviceSyncCheck',
        body: checkInput,
      }),
      async (context) => {
        try {
          const deviceId = context.req.param('deviceId') ?? '';
          const { kind } = checkInput.parse(await readJsonObject(context));
          await requireDevice(context, 'update', deviceId);
          await review.dismiss(deviceId, kind, principalId(context));
          return context.json({ data: { deviceId, kind } });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // Taking 忽略 back (2026-10-16): the difference is raised again.
    routes.post(
      '/checks/:deviceId/undismiss',
      docs.write({
        summary: 'Raise a dismissed device sync difference again',
        operationId: 'undismissDeviceSyncCheck',
        body: checkInput,
      }),
      async (context) => {
        try {
          const deviceId = context.req.param('deviceId') ?? '';
          const { kind } = checkInput.parse(await readJsonObject(context));
          await requireDevice(context, 'update', deviceId);
          await review.undismiss(deviceId, kind, principalId(context));
          return context.json({ data: { deviceId, kind } });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // 不需要纳管 (2026-10-15): a 只在台账 device that rightly is on no
    // platform, with the reason; and taking that back. A decision about the
    // device, so its `update`.
    routes.post(
      '/unmanaged/:deviceId/exempt',
      docs.write({
        summary: 'Exempt a device from device management',
        operationId: 'exemptUnmanagedDevice',
        body: reasonInput,
      }),
      async (context) => {
        try {
          const deviceId = context.req.param('deviceId') ?? '';
          const { reason } = reasonInput.parse(await readJsonObject(context));
          await requireDevice(context, 'update', deviceId);
          await review.exempt(deviceId, reason, principalId(context));
          return context.json({ data: { deviceId } });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    routes.post(
      '/unmanaged/:deviceId/unexempt',
      docs.write({
        summary: "Take a device's management exemption back",
        operationId: 'unexemptUnmanagedDevice',
      }),
      async (context) => {
        try {
          const deviceId = context.req.param('deviceId') ?? '';
          await requireDevice(context, 'update', deviceId);
          await review.unexempt(deviceId, principalId(context));
          return context.json({ data: { deviceId } });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // A leaver's devices still online after they left (2026-10-15): what
    // their 归属 tab warns of. The person under people `read`, the devices
    // under devices `read`.
    routes.get(
      '/people/:personId/online',
      docs.closedRead({
        summary: "List a leaver's devices still online",
        operationId: 'listLeaverOnlineDevices',
        description: 'Devices a platform still saw after the person left.',
        errors: [404],
        optOut:
          "The person page's holdings warning; Asset Steward reads device-sync differences through its `itam device-sync review` command.",
      }),
      async (context) => {
        try {
          const personId = context.req.param('personId') ?? '';
          const people = await decideFor(context, 'people', 'read');
          const devicesRead = await decideFor(context, 'devices', 'read');
          const person = await database
            .query()
            .selectFrom('people')
            .select(['id', 'leaveDate', 'employmentStatus'])
            .where((eb) => compileAuthzScope(eb, people.scope))
            .where('id', '=', personId)
            .executeTakeFirst<{
              id: string;
              leaveDate: string | null;
              employmentStatus: string | null;
            }>();
          if (!person)
            return context.json(
              { code: 'NOT_FOUND', message: 'Person not found' },
              404,
            );
          const leaveDate =
            person.employmentStatus === 'left' ? person.leaveDate : null;
          if (
            !leaveDate ||
            outputFields(['id', 'leaveDate', 'employmentStatus'], people)
              .length !== 3 ||
            !outputFields(['id'], devicesRead).length
          )
            return context.json({ data: [] });
          const rows = await review.onlineAfterLeavingOf(personId, leaveDate);
          const allowed =
            devicesRead.scope === true
              ? undefined
              : await devicesInScope(
                  context,
                  'read',
                  rows.flatMap((row) => (row.deviceId ? [row.deviceId] : [])),
                );
          const fields = outputFields(['name', 'serialNo'], devicesRead);
          return context.json({
            data: rows
              .filter(
                (row) =>
                  !allowed || (row.deviceId && allowed.has(row.deviceId)),
              )
              .map((row) => ({
                ...row,
                deviceName: fields.includes('name') ? row.deviceName : null,
                serialNo: fields.includes('serialNo') ? row.serialNo : null,
              })),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    router.route('/itam/device-sync', routes);
    return router;
  });
