import { defineHook } from '@nocobase/app-plugin-approvals/hooks';
import type { Values } from '../approval-env';

export default defineHook<Values, 'afterEnd'>({
  id: 'settled',
  title: 'hook.settled.title',
  description: 'hook.settled.description',
  kind: 'write',
  async run(ctx) {
    await ctx.fn('itam.settleApproval', {
      approvalKey: 'purchase-order',
      number: ctx.values.number ?? '',
      outcome: ctx.outcome,
    });
  },
});
