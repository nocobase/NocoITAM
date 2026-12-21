import {
  ONLINE_AGENT_CREDENTIAL,
  RUN_CREDENTIAL,
} from '@nocobase/app-plugin-agents/server/tokens';
import type { CredentialRoutePolicy } from '@nocobase/app-plugin-authentication';
import { describeRoute } from '@nocobase/app-server/router';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';

import { platformRoutePolicy } from '../../server/providers/itam-agents/gate.js';

type Credential = Parameters<CredentialRoutePolicy>[1];

const run = {
  type: RUN_CREDENTIAL,
  userId: 'u1',
  data: {
    run: { run: { id: 'r1', actorUserId: 'u1' } },
    agent: { id: 'a1', name: 'Steward', actions: [] },
  },
} as unknown as Credential;
const online = {
  type: ONLINE_AGENT_CREDENTIAL,
  userId: 'u1',
  data: { agent: { id: 'a1', name: 'Steward' } },
} as unknown as Credential;
const key = { type: 'api-key', userId: 'u1' } as unknown as Credential;

/** What the policy answers for a route declaring `cli`, by a caller holding `held`. */
async function decide(
  cli: Record<string, unknown> | undefined,
  held: readonly string[],
  credential: Credential = run,
) {
  const policy = platformRoutePolicy(async () => new Set(held));
  let answer: unknown;
  const app = new Hono().get(
    '/x',
    describeRoute({
      summary: 'A plugin route',
      responses: {},
      ...(cli ? { 'x-cli': cli } : {}),
    } as never),
    async (context) => {
      answer = await policy(context as never, credential);
      return context.json({});
    },
  );
  await app.request('/x');
  return answer;
}

// `undefined` leaves the request to the route's own security; `false` refuses.
describe('an agent calling a plugin route directly', () => {
  it('is refused an action it does not hold, as a run or online', async () => {
    const cli = { command: 'user list', action: 'users/view' };
    expect(await decide(cli, [])).toBe(false);
    expect(await decide(cli, [], online)).toBe(false);
    expect(await decide(cli, ['users/view'])).toBeUndefined();
  });

  it('needs every action of requiresAll and one of requiresAny', async () => {
    const all = { command: 'a', requiresAll: ['users/view', 'users/edit'] };
    expect(await decide(all, ['users/view'])).toBe(false);
    expect(await decide(all, ['users/view', 'users/edit'])).toBeUndefined();
    const any = { command: 'a', requiresAny: ['users/view', 'users/edit'] };
    expect(await decide(any, [])).toBe(false);
    expect(await decide(any, ['users/edit'])).toBeUndefined();
  });

  it('leaves ITAM routes, undeclared routes and people to the route', async () => {
    expect(
      await decide({ command: 'a', action: 'itam.records/view' }, []),
    ).toBeUndefined();
    expect(await decide(undefined, [])).toBeUndefined();
    expect(
      await decide({ command: 'a', action: 'users/view' }, [], key),
    ).toBeUndefined();
  });
});
