import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseManager } from '@nocobase/db';

/** Marks an owner question of the plugin's as one of ITAM's plans. */
const ISSUE_PREFIX = 'itam-plan:';

/** How often a plan that expired undecided stops waiting for its person. */
const SWEEP_MS = 60 * 60 * 1000;

export interface PlanAttention {
  /** Makes one conversation's mark agree with its plans. */
  sync(conversationId: string): Promise<void>;
  /** The same for every conversation with a mark or a waiting plan. */
  sweep(): Promise<void>;
  /** Sweeps now and every hour, and follows each conversation's changes. */
  start(): void;
  stop(): void;
}

/**
 * A conversation whose plan waits for the person counts as 需要我
 * (2026-12-21): the plan cards are ITAM's, so the Agents plugin, which knows
 * unread replies, failed runs and an agent's questions, left them out. A
 * waiting plan is told to it as such a question (`needsYou: 'confirm'`),
 * which its conversations page and its panel both show and which reading the
 * conversation does not clear.
 *
 * The plugin settles a question as soon as the person writes anything; a
 * plan still waits then, so the mark is put back when the conversation
 * changes. A failed run and a question of the agent's own stay in front
 * until they are settled.
 */
export function createPlanAttention(
  agents: Pick<Agents, 'events'> & {
    readonly conversations: Pick<
      Agents['conversations'],
      'askOwnerFromRun' | 'settleOwnerQuestion'
    >;
  },
  database: () => DatabaseManager,
  onError: (error: unknown) => void = () => undefined,
): PlanAttention {
  const query = () => database().query();
  const running = new Map<string, { again: boolean }>();
  let stopListening: (() => void) | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;

  async function reconcile(conversationId: string): Promise<void> {
    const conversation = await query()
      .selectFrom('agConversations')
      .select(['userId', 'needsYou', 'metadata', 'archivedAt'])
      .where('id', '=', conversationId)
      .executeTakeFirst<Record<string, unknown>>();
    if (!conversation) return;
    const plans = (
      await query()
        .selectFrom('itamPlans')
        .select(['id', 'title', 'expiresAt'])
        .where('conversationId', '=', conversationId)
        .where('proposerUserId', '=', String(conversation.userId))
        .where('status', '=', 'pending')
        .orderBy('createdAt', 'desc')
        .execute<{ id: unknown; title: unknown; expiresAt: unknown }>()
    ).filter((plan) => timeOf(plan.expiresAt) > Date.now());
    const asked =
      conversation.needsYou === 'confirm'
        ? issueOf(conversation.metadata)
        : null;
    if (asked && plans.some((plan) => ISSUE_PREFIX + String(plan.id) === asked))
      return;
    const next = plans[0];
    if (!next || conversation.archivedAt) {
      if (asked)
        await agents.conversations.settleOwnerQuestion(
          conversationId,
          asked,
          // Only a question asked before this moment is settled.
          new Date(Date.now() + 1).toISOString(),
        );
      return;
    }
    const own = asked !== null;
    if (
      conversation.needsYou === 'failed' ||
      (conversation.needsYou === 'confirm' && !own)
    )
      return;
    await agents.conversations.askOwnerFromRun(
      {
        subject: { kind: 'conversation', id: conversationId },
        actorUserId: String(conversation.userId),
      },
      String(next.title),
      ISSUE_PREFIX + String(next.id),
    );
  }

  /** One at a time per conversation; a change meanwhile runs it once more. */
  async function sync(conversationId: string): Promise<void> {
    const current = running.get(conversationId);
    if (current) {
      current.again = true;
      return;
    }
    const state = { again: false };
    running.set(conversationId, state);
    try {
      do {
        state.again = false;
        await reconcile(conversationId);
      } while (state.again);
    } finally {
      running.delete(conversationId);
    }
  }

  async function sweep(): Promise<void> {
    const marked = await query()
      .selectFrom('agConversations')
      .select(['id'])
      .where('needsYou', '=', 'confirm')
      .execute<{ id: unknown }>();
    const waiting = await query()
      .selectFrom('itamPlans')
      .select(['conversationId'])
      .where('status', '=', 'pending')
      .execute<{ conversationId: unknown }>();
    const ids = new Set(
      [
        ...marked.map((row) => row.id),
        ...waiting.map((row) => row.conversationId),
      ].filter((id): id is string => typeof id === 'string' && id !== ''),
    );
    for (const id of ids) await sync(id);
  }

  return {
    sync,
    sweep,
    start() {
      if (timer) return;
      stopListening = agents.events.on('conversation.changed', (event) => {
        void sync(event.conversationId).catch(onError);
      });
      timer = setInterval(() => void sweep().catch(onError), SWEEP_MS);
      timer.unref();
      void sweep().catch(onError);
    },
    stop() {
      stopListening?.();
      stopListening = undefined;
      if (timer) clearInterval(timer);
      timer = undefined;
    },
  };
}

function timeOf(value: unknown): number {
  return value instanceof Date ? value.getTime() : Date.parse(String(value));
}

/** The plan a conversation's open question is about, when it is one. */
function issueOf(metadata: unknown): string | null {
  let value = metadata;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  const issue = (value as { ownerQuestion?: { issue?: unknown } | null } | null)
    ?.ownerQuestion?.issue;
  return typeof issue === 'string' && issue.startsWith(ISSUE_PREFIX)
    ? issue
    : null;
}
