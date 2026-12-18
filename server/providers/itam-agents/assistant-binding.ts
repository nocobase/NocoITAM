import type {
  OnlineAgentContext,
  OnlineAgentJson,
} from '@nocobase/app-plugin-agents/server/online-agent';
import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';

/**
 * What a tool hands back must already be plain JSON (dates as ISO strings);
 * the register's rows are, once serialized.
 */
export const asJson = (value: unknown): OnlineAgentJson =>
  JSON.parse(JSON.stringify(value ?? null)) as OnlineAgentJson;

/**
 * The OnlineAgent metadata a new Asset Steward conversation of `userId` is
 * saved with, resolved by the plugin from the global scope in assistant.ts as the chat
 * panel's own would be. The demo writes its conversations with it
 * (`demo-conversations.ts`) so one carried on answers as Asset Steward; the
 * envelope is the plugin's `OnlineAgentMetadata`, which it does not export a
 * builder for.
 */
export async function assistantBinding(
  agents: Agents,
  userId: string,
): Promise<OnlineAgentJson> {
  const config = await agents.onlineAgent.configurator.resolve(
    // The global scope reads nobody's context; resolving needs only the user.
    { user: { id: userId } } as OnlineAgentContext,
    { agentId: 'online' },
  );
  return asJson({
    onlineAgent: { version: 1, kind: 'realtime', config, call: null },
  });
}
