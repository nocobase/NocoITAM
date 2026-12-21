// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createPlanAttention,
  type PlanAttention,
} from '../../server/providers/itam-agents/plan-attention.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

const HOUR = 60 * 60 * 1000;

/** A conversation whose plan waits for its person counts as 需要我. */
describe('the mark of a conversation whose plan waits', () => {
  let app: TestApp;
  let attention: PlanAttention;
  let changed: ((event: { conversationId: string }) => void) | undefined;

  const query = () => app.db.database.query();
  const mark = async (id = 'c1') =>
    query()
      .selectFrom('agConversations')
      .select(['needsYou', 'needsYouText'])
      .where('id', '=', id)
      .executeTakeFirst<{ needsYou: unknown; needsYouText: unknown }>();
  const set = (values: Record<string, unknown>, id = 'c1') =>
    query()
      .updateTable('agConversations')
      .set(values)
      .where('id', '=', id)
      .execute();
  const plan = (id: string, values: Record<string, unknown> = {}) =>
    query()
      .insertInto('itamPlans')
      .values({
        id,
        title: `Plan ${id}`,
        status: 'pending',
        revision: 1,
        proposerUserId: 'mia',
        conversationId: 'c1',
        expiresAt: new Date(Date.now() + HOUR),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...values,
      })
      .execute();
  const update = (id: string, values: Record<string, unknown>) =>
    query().updateTable('itamPlans').set(values).where('id', '=', id).execute();

  beforeEach(async () => {
    app = await createTestApp();
    // The Agents plugin's table, as far as the mark reads and writes it.
    await app.db.database
      .connection()
      .builder.createCollection('agConversations', (c) => {
        c.string('id', { length: 64 }).primary().notNull();
        c.string('userId', { length: 255 }).nullable();
        c.string('needsYou', { length: 32 }).nullable();
        c.string('needsYouText', { length: 500 }).nullable();
        c.json('metadata').nullable();
        c.datetime('archivedAt').nullable();
      });
    await query()
      .insertInto('agConversations')
      .values({ id: 'c1', userId: 'mia' })
      .execute();
    attention = createPlanAttention(
      {
        events: {
          emit: () => undefined,
          onAny: () => () => undefined,
          on: (_type, listener) => {
            changed = listener as typeof changed;
            return () => {
              changed = undefined;
            };
          },
        },
        conversations: {
          askOwnerFromRun: async (run, question, issue) => {
            await set(
              {
                needsYou: 'confirm',
                needsYouText: question,
                metadata: {
                  ownerQuestion: { issue, askedAt: new Date().toISOString() },
                },
              },
              run.subject.id,
            );
            return undefined as never;
          },
          settleOwnerQuestion: async (id) => {
            await set(
              { needsYou: null, needsYouText: null, metadata: null },
              id,
            );
            return true;
          },
        },
      },
      () => app.db.database,
    );
  });

  afterEach(async () => {
    attention.stop();
    await app.destroy();
  });

  it('waits from the proposal until every plan is decided', async () => {
    await plan('p1');
    await plan('p2', { createdAt: new Date(Date.now() - HOUR) });
    await attention.sync('c1');
    expect(await mark()).toEqual({
      needsYou: 'confirm',
      needsYouText: 'Plan p1',
    });
    await update('p1', { status: 'executed' });
    await attention.sync('c1');
    expect((await mark())?.needsYouText).toBe('Plan p2');
    await update('p2', { status: 'voided' });
    await attention.sync('c1');
    expect((await mark())?.needsYou).toBeNull();
  });

  it('is put back when the person writes something else meanwhile', async () => {
    await plan('p1');
    attention.start();
    await vi.waitFor(async () =>
      expect((await mark())?.needsYou).toBe('confirm'),
    );
    await set({ needsYou: null, needsYouText: null });
    changed?.({ conversationId: 'c1' });
    await vi.waitFor(async () =>
      expect((await mark())?.needsYou).toBe('confirm'),
    );
  });

  it('goes once the plan expires', async () => {
    await plan('p1');
    await attention.sync('c1');
    await update('p1', { expiresAt: new Date(Date.now() - 1000) });
    await attention.sweep();
    expect((await mark())?.needsYou).toBeNull();
  });

  it('leaves a failed run, the agent’s own question and an archived conversation', async () => {
    await plan('p1');
    await set({ needsYou: 'failed' });
    await attention.sync('c1');
    expect((await mark())?.needsYou).toBe('failed');
    await set({ needsYou: 'confirm', needsYouText: 'Which one?' });
    await attention.sync('c1');
    expect((await mark())?.needsYouText).toBe('Which one?');
    await update('p1', { status: 'voided' });
    await attention.sync('c1');
    expect((await mark())?.needsYouText).toBe('Which one?');
    await update('p1', { status: 'pending' });
    await set({ needsYou: null, archivedAt: new Date() });
    await attention.sync('c1');
    expect((await mark())?.needsYou).toBeNull();
  });

  it('leaves a conversation of someone else’s plan alone', async () => {
    await plan('p1', { proposerUserId: 'li' });
    await attention.sync('c1');
    expect((await mark())?.needsYou).toBeNull();
  });
});
