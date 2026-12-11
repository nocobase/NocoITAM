import type { AuthorizationEnv } from '@nocobase/app-plugin-authorization/server';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';
import { z } from 'zod';

import { receiptRunServiceToken } from '../../providers/index.js';
import { readSnapshotsToken } from '../../providers/itam-agents/index.js';
import { CONTEXT_KINDS } from '../../providers/itam-agents/context.js';
import { scopeFor } from '../../providers/itam/ai-bridge.js';
import {
  aiAvailable,
  itamModel,
  openSession,
  readSkill,
} from '../../providers/itam/ai-model.js';
import { BusinessRuleError } from '../../providers/itam/errors.js';
import { agentSwitches } from '../../providers/itam/agent-switches.js';
import {
  FORM_GROUPS,
  FORM_GROUP_KEYS,
  assistantModels,
  assistantSetting,
} from '../../providers/itam/ai-setup.js';
import { settingsServiceToken } from '../../providers/itam/settings.js';
import { webSearchAvailable } from '../../providers/itam/web-search.js';
import { EVAL_SKILLS, runEval } from '../../providers/itam/skill-evals.js';
import {
  READING_GRANTS,
  READING_TASKS,
  readForForm,
} from '../../providers/itam/ai-reading.js';
import { ITAM_SETTINGS_RESOURCE } from '../../providers/itam/collections.js';
import {
  ForbiddenError,
  errorResponse,
  itamAccess,
  itamApi,
  principalId,
  readJsonObject,
  requireGrant,
} from './http.js';

const readInput = z
  .object({
    task: z.enum(READING_TASKS),
    material: z.string().min(1).max(200_000),
    context: z.record(z.string(), z.unknown()).default({}),
    instruction: z.string().max(2000).optional(),
    language: z.string().min(2).max(32).default('en-US'),
  })
  .strict();

const docs = itamApi('ITAM AI');

/**
 * `/api/itam/ai`: whether the assistant is available, the readings AI 整理
 * and receiving by delivery document ask for, and what those readings have
 * done. The chat itself is the Agents plugin's (template 1.0.0-beta.64).
 */
export const aiRoutes: AppApiRouteContribution<Application> = defineApiRoutes(
  (app) => {
    const router = new Hono();
    const routes = new Hono<AuthorizationEnv>();

    routes.use('*', ...itamAccess(app.container));

    // Available means a model to ask: Asset Steward's, else the system's default
    // chat model (`itamModel` in ai-model.ts). The shell asks on every load,
    // so this is also where the collections the reader may read are noted
    // for the chat's page context, which is resolved where authorization
    // cannot be asked (itam-agents/context.ts).
    routes.get(
      '/status',
      docs.closedRead({
        summary: 'Get whether the assistant is available',
        operationId: 'getItamAiStatus',
        description:
          'Whether a model answers for Asset Steward, which one, and whether AI fill can search the web. The shell asks on every load.',
        optOut:
          "The shell's own check, which also notes what the reader may read for the chat's page context; nothing an agent reads.",
      }),
      async (context) => {
        try {
          const userId = principalId(context);
          if (app.container.has(readSnapshotsToken)) {
            const scope = scopeFor(app.container, userId);
            const readable: string[] = [];
            for (const collection of Object.keys(CONTEXT_KINDS))
              if (await scope.may(collection, 'read').catch(() => undefined))
                readable.push(collection);
            app.container.resolve(readSnapshotsToken).set(userId, readable);
          }
          // The model too, so the ask box offers it first (Agents plugin 1.0:
          // the client's model catalog does not say which is the default).
          const model = await itamModel(app.container).catch(() => null);
          // Whether AI 整理 can search the web: the Agents plugin searches
          // with the default chat model (web-search.ts).
          const webSearch = await webSearchAvailable(app.container);
          // What the Agents page switched (2026-12-11): whether Asset
          // Steward answers, and the forms 表单整理 fills.
          const db = app.container.resolve(databaseManagerToken);
          const assistant = await assistantSetting(db);
          const forms = (await agentSwitches(db)).formCapture;
          // The models Asset Steward's conversations may answer with, the
          // default first (2026-12-11), so the ask box and the global
          // search start on one the plugin takes (`useStartConversation`).
          const models = app.container.has(agentsToken)
            ? await assistantModels(
                app.container.resolve(agentsToken),
                db,
              ).catch(() => [])
            : [];
          return context.json({
            data: {
              available: model !== null,
              model,
              webSearch,
              assistant: assistant.enabled,
              models,
              forms: Object.fromEntries(
                FORM_GROUP_KEYS.flatMap((group) =>
                  FORM_GROUPS[group].map((task) => [
                    task,
                    forms.enabled && forms.triggers[group] !== false,
                  ]),
                ),
              ),
            },
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // A form filled from material (AI 整理, a delivery document): the model
    // answers in the shape the form's handler takes, which then checks it
    // as it always has. Each task asks the grant its form needs.
    routes.post(
      '/read',
      docs.write({
        summary: 'Fill a form from material',
        operationId: 'readItamMaterial',
        description:
          'AI fill and receiving by delivery document: the model answers in the shape the form takes. Each task needs the grant its form needs.',
        body: readInput,
      }),
      async (context) => {
        try {
          const input = readInput.parse(await readJsonObject(context));
          const userId = principalId(context);
          const scope = scopeFor(app.container, userId);
          let granted = false;
          for (const [collection, action] of READING_GRANTS[input.task])
            if (await scope.may(collection, action)) granted = true;
          if (!granted) throw new ForbiddenError('Not allowed');
          return context.json({
            data: await readForForm(app.container, userId, input),
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // What the assistant has done reading delivery documents: every run by
    // how it ended, what the receivers kept of its proposals field by field
    // — the record the trust ladder reads — and the latest
    // runs, each naming who started it. Shown on the settings page, so it
    // takes the settings grant.
    routes.get(
      '/receipt-runs',
      docs.closedRead({
        summary: 'Summarise receiving by delivery document',
        operationId: 'getItamReceiptRunSummary',
        description:
          'Every run by how it ended, what receivers kept of its proposals, and the latest runs. Needs the right to change the ITAM settings.',
        optOut:
          "An administrator's settings page on how the assistant's readings did; not business data.",
      }),
      requireGrant(ITAM_SETTINGS_RESOURCE, 'update'),
      async (context) => {
        try {
          const runs = app.container.resolve(receiptRunServiceToken);
          return context.json({
            data: {
              summary: await runs.summary(),
              recent: await runs.recent(10),
            },
          });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    // A method skill's eval set, run against the model Asset Steward answers with
    // (device sync, step 4, 2026-10-15): what to run before changing a
    // skill, its instructions or the model, and attach to the change.
    // Slow — one model call per case — and an
    // administrator's, so it takes the settings grant.
    routes.post(
      '/evals/:skill',
      docs.write({
        summary: "Run a method skill's eval set",
        operationId: 'runItamSkillEval',
        description: `Against the model Asset Steward answers with; slow, one model call per case. \`skill\` is one of ${EVAL_SKILLS.join(', ')}. Needs the right to change the ITAM settings.`,
      }),
      requireGrant(ITAM_SETTINGS_RESOURCE, 'update'),
      async (context) => {
        try {
          const skill = context.req.param('skill');
          if (!EVAL_SKILLS.includes(skill))
            return context.json(
              { code: 'NOT_FOUND', message: `No eval set for ${skill}` },
              404,
            );
          if (!(await aiAvailable(app.container)))
            throw new BusinessRuleError(
              'No model is configured for the assistant',
              'ai.unavailable',
            );
          const { timeZone } = await app.container
            .resolve(settingsServiceToken)
            .get('general');
          const report = await runEval({
            skill,
            instructions: await readSkill(app.container, skill),
            open: (system) => openSession(app.container, { timeZone, system }),
            signal: AbortSignal.timeout(10 * 60_000),
          });
          return context.json({ data: report });
        } catch (error) {
          return errorResponse(context, error);
        }
      },
    );

    router.route('/itam/ai', routes);
    return router;
  },
);
