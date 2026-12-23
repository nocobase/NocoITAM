import type { ApprovalCheckExtension } from '@nocobase/app-plugin-approvals/server/spi';

/**
 * Application change (ITAM, 2026-12-22): what `approvals check` and the
 * build need to know of ITAM without starting it — the one way of choosing
 * an approver its flows use, which the running application registers with
 * the Users plugin (`server/providers/itam/approval-plugin.ts`).
 */
export async function approvalCheckExtension(): Promise<ApprovalCheckExtension> {
  const [{ ApprovalExtensionRegistry }, { z }] = await Promise.all([
    import('@nocobase/app-plugin-approvals/server/spi'),
    import('zod'),
  ]);
  const runtime = new ApprovalExtensionRegistry();
  // The names are stored in the flows: see CHOSEN_APPROVER.
  runtime.assignees.set('itam.chosenApprover', {
    key: 'itam.chosenApprover',
    positions: ['assignee'],
    params: z.strictObject({ field: z.string().min(1) }),
    resolve: () => Promise.resolve([]),
  });
  return { runtime };
}
