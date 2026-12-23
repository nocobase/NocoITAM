import { defineHook } from '@nocobase/app-plugin-approvals/hooks';
import type { Values } from '../approval-env';

export default defineHook<Values, 'afterStart'>({
  id: 'submitted',
  title: 'hook.submitted.title',
  description: 'hook.submitted.description',
  kind: 'write',
  async run(ctx) {
    await ctx.fn('itam.settleApproval', {
      approvalKey: 'purchase-order',
      number: ctx.values.number ?? '',
      outcome: 'submitted',
    });
  },
});
