import { Suspense, type ReactElement } from 'react';

import { ChunkBoundary } from '#components/chunk-boundary';
import { lazyChunk } from '#lib/chunk-reload';

import type { Plan } from '@/lib/itam/plans';

const PlanCard = lazyChunk(() =>
  import('./plan-card.js').then((module) => ({ default: module.PlanCard })),
);

/**
 * A proposed plan's card among a conversation's messages (`PlanCard`),
 * loaded with the first conversation that has one rather than with every
 * page the chat's state wraps (2026-12-18).
 */
export function PlanCardSlot({ plan }: { readonly plan: Plan }): ReactElement {
  return (
    <ChunkBoundary>
      <Suspense fallback={null}>
        <PlanCard plan={plan} />
      </Suspense>
    </ChunkBoundary>
  );
}
