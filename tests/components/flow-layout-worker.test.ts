import { afterEach, expect, it, vi } from 'vitest';

vi.mock('elkjs/lib/elk-worker.min.js?url', () => ({
  default: '/assets/elk-worker.min.js',
}));

/**
 * A worker that starts, takes the layout request, and then fails to load
 * its script — asynchronously, as a browser reports a missing or refused
 * script — without ever answering.
 */
class FailingWorker extends EventTarget {
  static created = 0;
  terminated = false;
  constructor(readonly url: string) {
    super();
    FailingWorker.created += 1;
    setTimeout(() => this.dispatchEvent(new Event('error')), 5);
  }
  postMessage(): void {}
  terminate(): void {
    this.terminated = true;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const graph = {
  nodes: [
    { id: 'draft', label: 'Draft' },
    { id: 'done', label: 'Done' },
  ],
  edges: [{ id: 'finish', source: 'draft', target: 'done' }],
};

/**
 * A page of several diagrams lays them out in a worker (2026-12-18). A worker
 * whose script never loads must not leave the diagram waiting: the layout
 * finishes on the main thread, and later ones do not try the worker again.
 */
it('lays out on the main thread when the worker fails after starting', async () => {
  FailingWorker.created = 0;
  vi.stubGlobal('Worker', FailingWorker);
  const { layoutFlowDiagram } =
    await import('../../client/components/flow-layout.js');

  const first = await layoutFlowDiagram(graph as never);
  expect(first.nodes.map((node) => node.id)).toEqual(['draft', 'done']);
  expect(FailingWorker.created).toBe(1);

  const second = await layoutFlowDiagram(graph as never);
  expect(second.nodes).toHaveLength(2);
  expect(FailingWorker.created).toBe(1);
});
