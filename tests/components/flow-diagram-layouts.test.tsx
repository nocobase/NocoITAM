import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { FlowDiagram } from '../../client/components/flow-diagram.js';
import {
  flowDiagramLayoutKey,
  type FlowDiagramLayout,
} from '../../client/components/flow-layout.js';
import { loadFlowLayouts } from '../../client/pages/itam/settings/flow-layouts.js';

const state = vi.hoisted(() => ({ layouts: 0 }));

vi.mock('../../client/components/flow-layout.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  layoutFlowDiagram: () => {
    state.layouts += 1;
    return new Promise(() => undefined);
  },
}));

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  },
);

afterEach(() => {
  cleanup();
  state.layouts = 0;
});

const nodes = [
  { id: 'draft', label: 'Draft' },
  { id: 'done', label: 'Done' },
];
const edges = [{ id: 'finish', source: 'draft', target: 'done' }];
const key = flowDiagramLayoutKey({
  nodes: nodes.map(({ id }) => ({ id, label: '' })),
  edges: edges.map((edge) => ({ ...edge, label: undefined })),
  direction: 'RIGHT',
  compact: false,
});
const layout: FlowDiagramLayout = {
  width: 400,
  height: 128,
  nodes: [
    { id: 'draft', label: '', x: 12, y: 12, width: 232, height: 104 },
    { id: 'done', label: '', x: 316, y: 12, width: 232, height: 104 },
  ],
  edges: [
    {
      id: 'finish',
      source: 'draft',
      target: 'done',
      points: [
        { x: 244, y: 64 },
        { x: 316, y: 64 },
      ],
    },
  ],
};

/**
 * A chart whose layout was generated ahead of time draws it without asking
 * ELK (2026-12-19); any other chart is laid out as before.
 */
it('uses a layout computed ahead of time and lays out any other graph', () => {
  render(
    <FlowDiagram
      ariaLabel='Flow'
      nodes={nodes}
      edges={edges}
      layouts={{ [key]: layout }}
    />,
  );
  expect(state.layouts).toBe(0);
  cleanup();
  render(
    <FlowDiagram
      ariaLabel='Flow'
      nodes={nodes}
      edges={[{ ...edges[0]!, label: 'Finish' }]}
      layouts={{ [key]: layout }}
    />,
  );
  expect(state.layouts).toBe(1);
});

it('reads the layouts of the language shown, and none for a language without a file', async () => {
  expect(Object.keys(await loadFlowLayouts('zh-CN'))).toHaveLength(5);
  expect(await loadFlowLayouts('xx-XX')).toEqual({});
});
