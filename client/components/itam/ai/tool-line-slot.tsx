import type { AIToolRendererProps } from '@nocobase/app-plugin-agents/client/chat';
import { Suspense, type ReactElement } from 'react';

import { ChunkBoundary } from '#components/chunk-boundary';
import { lazyChunk } from '#lib/chunk-reload';

const ToolLine = lazyChunk(() =>
  import('./tool-lines.js').then((module) => ({ default: module.ToolLine })),
);

/**
 * The web search's line in a conversation (`ToolLine`), loaded the first
 * time a conversation shows one rather than with every page: the renderer
 * map the layout hands the Agents plugin holds this slot (2026-12-18).
 */
export function ToolLineSlot(props: AIToolRendererProps): ReactElement {
  return (
    // A search line that cannot load is left out of the conversation.
    <ChunkBoundary variant='quiet'>
      <Suspense fallback={null}>
        <ToolLine {...props} />
      </Suspense>
    </ChunkBoundary>
  );
}
