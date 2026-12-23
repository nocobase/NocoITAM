import { authenticationToken } from '@nocobase/app-plugin-authentication';
import {
  authorizationToken,
  type AuthorizationEnv,
} from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  describeRoute,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { z } from 'zod';

import { readerFor } from '../../providers/itam-agents/reads.js';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import {
  WORKS,
  WORK_AGENTS,
  workInstructions,
} from '../../providers/itam-agents/work-agents.js';
import {
  assistantOn,
  chatModels,
  chatCatalog,
  selectWorkModel,
  selectWorkSkills,
  modelKeyOf,
  saveWork,
  switchAssistant,
  workModel,
  workSettings,
  workSkills,
} from '../../providers/itam/ai-setup.js';
import {
  AGENTS,
  RUN_STATUSES,
  agentRunServiceToken,
  type AgentName,
  type AgentRun,
} from '../../providers/itam/agent-runs.js';
import {
  AGENT_TRIGGERS,
  SWITCHED,
  agentSwitches,
  saveAgentSwitch,
} from '../../providers/itam/agent-switches.js';
import { approvalReviewerToken } from '../../providers/itam/approval-review.js';
import {
  ADVICE_STATUSES,
  adviceOverview,
  adviceRuns,
} from '../../providers/itam/onboarding-advisor.js';
import { deviceSyncFollowUpToken } from '../../providers/itam/device-sync-followup.js';
import { ITAM_SETTINGS_RESOURCE } from '../../providers/itam/collections.js';
import {
  RecordNotFoundError,
  ValidationError,
} from '../../providers/itam/errors.js';
import {
  decideCollection,
  errorResponse,
  operationContextOf,
  principalId,
  readJsonObject,
  requireGrant,
  type ItamContext,
} from './http.js';

/**
 * The work agents (2026-10-16):
 *
 * - `/itam/agents` — 智能体工作: each agent with its model, skill,
 *   switches and how it did over 7 and 30 days; its runs, on the records the
 *   reader may read; switching it is an `itam.settings` update.
 * - `/itam/inbox` — 收件箱's 待我决定: the runs the reader decides,
 *   waiting first, then those handled lately; and how many wait.
 * - `/itam/agentRuns` — one review: the newest on a record (its result for
 *   its decider alone), asking for one or redoing it, and deciding on it.
 *   Approving or rejecting from a review is the request's own decision,
 *   under the same `approve` grant its page's button needs.
 *
 * Every path needs a session; what each run says goes to its decider.
 */

const tags = ['ITAM agents'];
const AgentParam = z.enum(AGENTS);
const SwitchParam = z.enum(SWITCHED);
const WorkParam = z.enum(WORKS);
const ModelInput = z
  .object({ modelService: z.string().min(1), model: z.string().min(1) })
  .strict();
const DAY = 24 * 60 * 60_000;

export const agentRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const router = new Hono();
    const container = app.container;
    const runs = () => container.resolve(agentRunServiceToken);
    const database = () => container.resolve(databaseManagerToken);
    // Each prefix owns its session check, scoped to its own paths.
    const scoped = () => {
      const routes = new Hono<AuthorizationEnv>();
      routes.use(
        '*',
        container.resolve(authenticationToken).required(),
        container.resolve(authorizationToken).middleware(),
      );
      return routes;
    };
    const agents = scoped();
    const inbox = scoped();
    const agentRuns = scoped();

    /** The request a run is about, named as its decider reads it. */
    const subjectsOf = async (
      list: readonly AgentRun[],
    ): Promise<Map<string, string>> => {
      const ids = [...new Set(list.map((run) => run.refId).filter(Boolean))];
      if (!ids.length) return new Map();
      const rows = await database()
        .query()
        .selectFrom('approvals')
        .select(['id', 'title'])
        .where('id', 'in', ids as string[])
        .execute<{ id: unknown; title: unknown }>();
      return new Map(rows.map((row) => [String(row.id), String(row.title)]));
    };

    /** A run as the reader may see it: its result only when they decide it. */
    const shown = (
      run: AgentRun,
      reader: string,
      titles: Map<string, string>,
    ) => ({
      ...run,
      result: run.deciderId === reader ? run.result : null,
      comment: run.deciderId === reader ? run.comment : null,
      instruction: run.deciderId === reader ? run.instruction : null,
      title: (run.refId && titles.get(run.refId)) ?? null,
    });

    agents.get(
      '/',
      describeRoute({
        tags,
        summary: 'The works',
        operationId: 'itamAgents',
        'x-agent-read-opt-out':
          "The Agents page: each work's configuration and how it did, not business data.",
        description:
          'Each work (the work agents and form capture) with the model it asks, the skills its runs follow, its switches, the runs at work now, its runs counted over the last 7 and 30 days and when it last ran; form capture keeps no runs, and the onboarding suggestions count no acceptance.',
      }),
      requireGrant({ type: 'page', id: 'agent-work' }, 'access'),
      async (context) => {
        try {
          const now = Date.now();
          const plugin = container.has(agentsToken)
            ? container.resolve(agentsToken)
            : null;
          const library = plugin
            ? await plugin.skills.list().catch(() => [])
            : [];
          const switches = await agentSwitches(database());
          const overview = await runs().overview(new Date(now));
          const advice = await adviceOverview(database(), new Date(now));
          const catalog = plugin
            ? await chatCatalog(plugin).catch(() => null)
            : null;
          const settings = await workSettings(database());
          const data = WORKS.map((work) => {
            const model = catalog
              ? selectWorkModel(catalog, settings[work]?.model)
              : null;
            const chosen = plugin
              ? selectWorkSkills(library, work, settings[work])
              : null;
            // Unless others were chosen, its method skills, by name alone
            // where the library lacks them.
            const skills =
              chosen && (chosen.custom || chosen.chosen.length)
                ? chosen.chosen.map((skill) => ({
                    id: skill.id,
                    name: skill.name,
                  }))
                : WORK_AGENTS[work].skills.map((name) => ({
                    id: null,
                    name,
                  }));
            const stats =
              work === 'formCapture'
                ? null
                : work === 'onboardingAdvice'
                  ? advice
                  : overview.get(work);
            return {
              agent: work,
              model,
              skills,
              triggers: AGENT_TRIGGERS[work],
              switches: switches[work],
              working: stats?.working ?? 0,
              last7: stats?.last7 ?? null,
              last30: stats?.last30 ?? null,
              lastRunAt: stats?.lastRunAt ?? null,
            };
          });
          return context.json({ data });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // Asset Steward on the Agents page (2026-12-11, after NocoCRM's
    // assistant): its switch, an administrator's. The models its
    // conversations may answer with are the plugin's Chat Agents, set up
    // through the plugin's own routes (2026-12-21).
    agents.get(
      '/assistant',
      describeRoute({
        tags,
        summary: "Asset Steward's setup",
        operationId: 'itamAssistantSetup',
        'x-agent-read-opt-out':
          "Asset Steward's configuration on the Agents page, not business data.",
        description:
          'Whether Asset Steward answers, and every chat model of the enabled services, which the works choose from. Needs the right to change the ITAM settings.',
      }),
      requireGrant(ITAM_SETTINGS_RESOURCE, 'update'),
      async (context) => {
        try {
          const plugin = container.has(agentsToken)
            ? container.resolve(agentsToken)
            : null;
          const catalog = plugin
            ? await chatModels(plugin).catch(() => [])
            : [];
          return context.json({
            data: {
              enabled: await assistantOn(database()),
              catalog: catalog.map((model) => ({
                key: modelKeyOf(model),
                serviceTitle: model.serviceTitle,
                label: model.label,
              })),
            },
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    agents.put(
      '/assistant',
      describeRoute({
        tags,
        summary: 'Switch Asset Steward',
        operationId: 'itamAssistantSave',
        description:
          'Switches Asset Steward on or off. The models its conversations may answer with are the Chat Agents of the Agents plugin. Needs the right to change the ITAM settings.',
      }),
      requireGrant(ITAM_SETTINGS_RESOURCE, 'update'),
      async (context) => {
        try {
          const input = z
            .object({ enabled: z.boolean() })
            .strict()
            .parse(await readJsonObject(context));
          await switchAssistant(database(), input.enabled);
          return context.json({ data: { enabled: input.enabled } });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // A work's setup (2026-12-11, after NocoCRM's): the model it asks, the
    // skills its runs follow and its instructions, with the defaults each
    // goes back to and the library to choose from. An administrator's.
    agents.get(
      '/:work/setup',
      describeRoute({
        tags,
        summary: "A work's setup",
        operationId: 'itamWorkSetup',
        'x-agent-read-opt-out':
          "A work's configuration on the Agents page, not business data.",
        description:
          "The model chosen (null: the default) and the one asked now, its skills and the defaults, its instructions and the shipped ones, and the library's skills. Needs the right to change the ITAM settings.",
      }),
      requireGrant(ITAM_SETTINGS_RESOURCE, 'update'),
      async (context) => {
        try {
          const work = WorkParam.parse(context.req.param('work'));
          const plugin = container.has(agentsToken)
            ? container.resolve(agentsToken)
            : null;
          const setting = (await workSettings(database()))[work];
          const skills = plugin
            ? await workSkills(plugin, database(), work).catch(() => null)
            : null;
          const shipped = workInstructions(work);
          return context.json({
            data: {
              model: setting?.model ?? null,
              effectiveModel: plugin
                ? await workModel(plugin, database(), work).catch(() => null)
                : null,
              instructions: setting?.instructions ?? shipped,
              defaultInstructions: shipped,
              custom: Boolean(setting?.instructions),
              skills: skills?.chosen.map((skill) => skill.id) ?? [],
              defaultSkills: skills?.defaults ?? [],
              library: (skills?.library ?? []).map((skill) => ({
                id: skill.id,
                name: skill.name,
                description: skill.description,
              })),
            },
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    agents.put(
      '/:work/setup',
      describeRoute({
        tags,
        summary: 'Set up a work',
        operationId: 'itamWorkSetupSave',
        description:
          'Sets the model a work asks, the skills its runs follow and its instructions; null for any goes back to its default. A model no enabled service offers is refused. Needs the right to change the ITAM settings.',
      }),
      requireGrant(ITAM_SETTINGS_RESOURCE, 'update'),
      async (context) => {
        try {
          const work = WorkParam.parse(context.req.param('work'));
          const input = z
            .object({
              model: ModelInput.nullable(),
              skills: z.array(z.string().min(1)).max(100).nullable(),
              instructions: z.string().max(20_000).nullable(),
            })
            .strict()
            .parse(await readJsonObject(context));
          if (input.model) {
            const plugin = container.has(agentsToken)
              ? container.resolve(agentsToken)
              : null;
            const offered = plugin
              ? (await chatModels(plugin)).map(modelKeyOf)
              : [];
            if (!offered.includes(modelKeyOf(input.model)))
              throw new ValidationError(
                'The model is not offered by an enabled service',
              );
          }
          await saveWork(database(), work, input);
          return context.json({ data: { saved: true } });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    agents.put(
      '/:agent/switches',
      describeRoute({
        tags,
        summary: "Switch a work agent's triggers",
        operationId: 'itamAgentSwitches',
        description:
          'Whether the agent runs on its own at all, and on each of its triggers. A person asking by hand is never switched off, except for the onboarding suggestions, which only start by hand.',
      }),
      requireGrant(ITAM_SETTINGS_RESOURCE, 'update'),
      async (context) => {
        try {
          const agent = SwitchParam.parse(context.req.param('agent'));
          const input = z
            .object({
              enabled: z.boolean().optional(),
              triggers: z.record(z.string(), z.boolean()).optional(),
            })
            .strict()
            .parse(await readJsonObject(context));
          const saved = await saveAgentSwitch(database(), agent, input);
          return context.json({ data: saved[agent] });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // 入职建议's runs are about a person, and kept apart from the work
    // agents' (`onboardingRuns`); before `/:agent/runs`, which would refuse it.
    agents.get(
      '/onboardingAdvice/runs',
      describeRoute({
        tags,
        summary: 'The onboarding suggestions made',
        operationId: 'itamOnboardingAdviceRuns',
        'x-agent-read-opt-out':
          "The run log of a work on the Agents page, for whoever configures it; an agent does not review agents' runs.",
        description:
          'The runs of the last 90 days for the people the reader may read, newest first, at most 100; `status` narrows them.',
      }),
      async (context) => {
        try {
          const { status } = z
            .object({ status: z.enum(ADVICE_STATUSES).optional() })
            .parse(context.req.query());
          const now = new Date();
          const listed = (
            await adviceRuns(database(), {
              since: new Date(now.getTime() - 90 * DAY),
              now,
              limit: 200,
            })
          ).filter((run) => !status || run.status === status);
          const reader = readerFor(container, principalId(context));
          const readable = new Map<string, boolean>();
          const visible: typeof listed = [];
          for (const run of listed) {
            if (!readable.has(run.personId))
              readable.set(
                run.personId,
                Boolean(
                  await reader
                    .get('people', run.personId)
                    .catch(() => undefined),
                ),
              );
            if (readable.get(run.personId)) visible.push(run);
            if (visible.length >= 100) break;
          }
          return context.json({ data: visible });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    agents.get(
      '/:agent/runs',
      describeRoute({
        tags,
        summary: "A work agent's runs",
        operationId: 'itamAgentRuns',
        'x-agent-read-opt-out':
          "The work agents' run log, for whoever configures the work agents; an agent does not review agents' runs.",
        description:
          'The runs of the last `days` (at most 90) on records the reader may read, newest first; `status` narrows them.',
      }),
      async (context) => {
        try {
          const agent: AgentName = AgentParam.parse(context.req.param('agent'));
          const query = z
            .object({
              status: z.enum(RUN_STATUSES).optional(),
              days: z.coerce.number().int().min(1).max(90).default(90),
            })
            .parse(context.req.query());
          const me = principalId(context);
          const listed = await runs().list(agent, {
            since: new Date(Date.now() - query.days * DAY),
            ...(query.status ? { statuses: [query.status] } : {}),
            limit: 200,
          });
          // A run on a record the reader may not read is not theirs to see.
          const reader = readerFor(container, me);
          const readable = new Map<string, boolean>();
          const visible: AgentRun[] = [];
          for (const run of listed) {
            const key = `${run.subjectType}:${run.subjectId}`;
            if (!readable.has(key))
              readable.set(
                key,
                // MDM 跟进's runs are about a sync, not one record: seen by
                // whoever may read devices (2026-10-17).
                run.subjectType === 'deviceSync'
                  ? Boolean(await reader.scope.may('devices', 'read'))
                  : Boolean(
                      await reader
                        .get(run.subjectType, run.subjectId)
                        .catch(() => undefined),
                    ),
              );
            if (readable.get(key)) visible.push(run);
            if (visible.length >= 100) break;
          }
          const titles = await subjectsOf(visible);
          return context.json({
            data: visible.map((run) => shown(run, me, titles)),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    inbox.get(
      '/',
      describeRoute({
        tags,
        summary: '待我决定',
        operationId: 'itamInbox',
        'x-agent-read-opt-out':
          "The signed-in person's own inbox of runs waiting on their decision; an agent does not decide for them.",
        description:
          'The runs the reader decides: waiting, running and failed first — with an MDM follow-up carried out while items it noted are still listed (`leftToDo`) — then those handled in the last 30 days.',
      }),
      async (context) => {
        try {
          const me = principalId(context);
          const inbox = await runs().inbox(me);
          // An MDM 跟进 carried out with work left by hand waits still
          // (2026-10-22), saying how many items are left.
          const left = await container
            .resolve(deviceSyncFollowUpToken)
            .leftToDo(me);
          // Every one the count counts, even past the handled list's
          // window or length.
          const known = new Set(inbox.handled.map((run) => run.id));
          const fetched = (
            await Promise.all(
              [...left.keys()]
                .filter((id) => !known.has(id))
                .map((id) => runs().get(id)),
            )
          ).filter((run): run is AgentRun => run !== undefined);
          const open = [
            ...inbox.open,
            ...inbox.handled.filter((run) => left.has(run.id)),
            ...fetched,
          ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          const handled = inbox.handled.filter((run) => !left.has(run.id));
          const titles = await subjectsOf([...open, ...handled]);
          const entry = (run: AgentRun) => ({
            ...shown(run, me, titles),
            leftToDo: left.get(run.id) ?? 0,
          });
          return context.json({
            data: { open: open.map(entry), handled: handled.map(entry) },
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    inbox.get(
      '/count',
      describeRoute({
        tags,
        summary: 'How many wait for the reader',
        operationId: 'itamInboxCount',
        'x-agent-read-opt-out':
          "The header's count for the signed-in person's own inbox.",
        description:
          "The number of runs waiting for the reader's decision, and MDM follow-ups carried out with work left by hand.",
      }),
      async (context) => {
        try {
          const me = principalId(context);
          const left = await container
            .resolve(deviceSyncFollowUpToken)
            .leftToDo(me);
          return context.json({
            data: { waiting: (await runs().waitingCount(me)) + left.size },
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    agentRuns.get(
      '/latest',
      describeRoute({
        tags,
        summary: "A record's newest review",
        operationId: 'itamLatestAgentRun',
        'x-agent-read-opt-out':
          "A record page's review card, shown to the person who decides it; agents read the record itself.",
        description:
          'The newest run of an agent on a record the reader may read; its result only for its decider. Null when there is none.',
      }),
      async (context) => {
        try {
          const query = z
            .object({
              agent: AgentParam,
              subjectType: z.enum(['purchaseOrders', 'disposals']),
              subjectId: z.string().min(1).max(64),
            })
            .parse(context.req.query());
          await decideCollection(context, query.subjectType, 'read');
          const me = principalId(context);
          const record = await readerFor(container, me)
            .get(query.subjectType, query.subjectId)
            .catch(() => undefined);
          if (!record)
            throw new RecordNotFoundError(query.subjectType, query.subjectId);
          const run = await runs().latest(
            query.agent,
            query.subjectType,
            query.subjectId,
          );
          if (!run) return context.json({ data: null });
          return context.json({
            data: shown(run, me, await subjectsOf([run])),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    agentRuns.post(
      '/',
      describeRoute({
        tags,
        summary: 'Ask for a review',
        operationId: 'itamAskAgentRun',
        description:
          'The approver asks for a review of a request waiting on them, or redoes a waiting one with their own words (`revise`).',
      }),
      async (context) => {
        try {
          const input = z
            .object({
              agent: z.literal('approvalReview'),
              subjectType: z.enum(['purchaseOrders', 'disposals']),
              subjectId: z.string().min(1).max(64),
              revise: z
                .object({
                  runId: z.string().min(1).max(64),
                  instruction: z.string().min(1).max(1000),
                })
                .strict()
                .optional(),
            })
            .strict()
            .parse(await readJsonObject(context));
          await decideCollection(context, input.subjectType, 'approve');
          const approval = await database()
            .query()
            .selectFrom('approvals')
            .select(['id'])
            .where(
              'subjectType',
              '=',
              input.subjectType === 'purchaseOrders'
                ? 'purchaseOrder'
                : 'disposal',
            )
            .where('subjectId', '=', input.subjectId)
            .where('status', '=', 'pending')
            .executeTakeFirst<{ id: unknown }>();
          if (!approval)
            throw new RecordNotFoundError('approvals', input.subjectId);
          const run = await container.resolve(approvalReviewerToken).request({
            approvalId: String(approval.id),
            trigger: 'asked',
            by: principalId(context),
            ...(input.revise ? { revise: input.revise } : {}),
          });
          return context.json({ data: run }, 201);
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    agentRuns.post(
      '/:id/decide',
      describeRoute({
        tags,
        summary: 'Decide on a review',
        operationId: 'itamDecideAgentRun',
        description:
          "The approver approves or rejects the request from its review, with the comment as they leave it; the review is accepted. Needs the request's `approve`.",
      }),
      async (context) => {
        try {
          const input = z
            .object({
              decision: z.enum(['approved', 'rejected']),
              comment: z.string().max(2000).default(''),
            })
            .strict()
            .parse(await readJsonObject(context));
          const run = await runs().get(context.req.param('id'));
          if (!run)
            throw new RecordNotFoundError(
              'itamAgentRuns',
              context.req.param('id'),
            );
          const conditions = await decideCollection(
            context,
            run.subjectType,
            'approve',
          );
          const decided = await container
            .resolve(approvalReviewerToken)
            .decide(
              run.id,
              input,
              operationContextOf(context as ItamContext),
              conditions,
            );
          return context.json({ data: decided });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    agentRuns.post(
      '/:id/dismiss',
      describeRoute({
        tags,
        summary: 'Set a run aside',
        operationId: 'itamDismissAgentRun',
        description:
          "Its decider sets a review or a suggestion aside: a request still waits on them; MDM 跟进's plan is withdrawn, and what it was about comes back with the next follow-up while MDM 核对 still lists it.",
      }),
      async (context) => {
        try {
          const id = context.req.param('id');
          const me = principalId(context);
          const found = await runs().get(id);
          // MDM 跟进 whose every step was settled on its row ends as
          // handled rather than set aside (2026-10-21).
          const input = z
            .object({ settled: z.boolean().default(false) })
            .strict()
            .parse(await readJsonObject(context));
          const run =
            found?.agent === 'deviceSync'
              ? await container
                  .resolve(deviceSyncFollowUpToken)
                  .dismiss(id, me, { settled: input.settled })
              : await container.resolve(approvalReviewerToken).dismiss(id, me);
          return context.json({ data: run });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    router.route('/itam/agents', agents);
    router.route('/itam/inbox', inbox);
    router.route('/itam/agentRuns', agentRuns);
    return router;
  });
