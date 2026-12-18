import { lazy, Suspense, type ReactElement } from 'react';

import type { Plan } from '@/lib/itam/plans';

const PlanCard = lazy(() =>
  import('./plan-card.js').then((module) => ({ default: module.PlanCard })),
);

/**
 * A proposed plan's card among a conversation's messages (`PlanCard`),
 * loaded with the first conversation that has one rather than with every
 * page the chat's state wraps (2026-12-18).
 */
export function PlanCardSlot({ plan }: { readonly plan: Plan }): ReactElement {
  return (
    <Suspense fallback={null}>
      <PlanCard plan={plan} />
    </Suspense>
  );
}
