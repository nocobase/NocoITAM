import { cleanup, render } from '@testing-library/react';
import { lifecycleDescriptionView } from '@nocobase/lifecycle';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import type {
  FlowDiagramLayout,
  FlowDiagramLayoutInput,
} from '../../client/components/flow-layout.js';
import locales from '../../client/locales/index.js';
import FlowsSettingsPage from '../../client/pages/itam/settings/flows.js';
import { AUDIT_TASK_LIFECYCLE } from '../../server/lifecycles/audit-tasks.js';
import { DEVICE_LIFECYCLE } from '../../server/lifecycles/devices.js';
import { DISPOSAL_LIFECYCLE } from '../../server/lifecycles/disposals.js';
import { PURCHASE_ORDER_LIFECYCLE } from '../../server/lifecycles/purchase-orders.js';
import { REPAIR_LIFECYCLE } from '../../server/lifecycles/repairs.js';
import { createItamLifecycleRuntime } from '../../server/providers/itam/lifecycles.js';

/**
 * 设置 → 流程 draws its five flowcharts from layouts generated ahead of
 * time, one file per language under client/pages/itam/settings/flow-layouts/
 * (2026-12-19), so the page does not download ELK. This renders the page's
 * every chart in every language, as the server describes each lifecycle and
 * the locale files label it, lays each chart out with ELK as the browser
 * would, and compares the result with the files. After a lifecycle or one of
 * its labels changes, `-u` writes them again.
 */

const state = vi.hoisted(() => ({
  language: 'en-US',
  messages: {} as Record<string, unknown>,
  english: {} as Record<string, unknown>,
  descriptions: new Map<string, unknown>(),
  inputs: [] as unknown[],
}));

vi.mock('@nocobase/i18n/client', () => {
  const lookup = (messages: Record<string, unknown>, key: string) => {
    const value = key
      .split('.')
      .reduce<unknown>(
        (node, part) =>
          node && typeof node === 'object'
            ? (node as Record<string, unknown>)[part]
            : undefined,
        messages,
      );
    return typeof value === 'string' ? value : undefined;
  };
  return {
    useTranslation: () => ({
      // As the application's i18next does: the language, then English.
      t: (key: string, options?: { defaultValue?: string }) =>
        lookup(state.messages, key) ??
        lookup(state.english, key) ??
        options?.defaultValue ??
        key,
      i18n: { language: state.language },
    }),
  };
});
// The chart asks for its layout and is never answered: only what it asks for counts here.
vi.mock('../../client/components/flow-layout.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  layoutFlowDiagram: (input: unknown) => {
    state.inputs.push(input);
    return new Promise(() => undefined);
  },
}));
vi.mock('../../client/pages/itam/settings/flow-layouts.js', () => ({
  useFlowLayouts: () => ({}),
}));
vi.mock('#components/page-container', () => ({
  PageContainer: ({ children }: { children: unknown }) => (
    <div>{children as never}</div>
  ),
}));
vi.mock('#components/page-header', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
vi.mock('../../client/lib/itam/lifecycle.js', () => ({
  newRequestId: () => 'req',
  useLifecycleDescription: (path: string) => ({
    data: state.descriptions.get(path),
  }),
  useApproverRange: () => ({ data: undefined }),
  useSaveApproverRange: () => ({}),
}));

afterEach(cleanup);

// The chart measures its width; jsdom has nothing to measure.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  },
);

/** Each tab of the page, by its `?kind=`, with the lifecycle its path describes. */
const FLOWS = {
  procurement: ['itam/purchase-orders', PURCHASE_ORDER_LIFECYCLE],
  repairs: ['itam/repairs', REPAIR_LIFECYCLE],
  audits: ['itam/audits', AUDIT_TASK_LIFECYCLE],
  disposals: ['itam/disposals', DISPOSAL_LIFECYCLE],
  devices: ['itam/devices', DEVICE_LIFECYCLE],
} as const;

const runtime = createItamLifecycleRuntime({
  database: {} as never,
  approvals: {} as never,
  notifier: {} as never,
});
for (const [path, name] of Object.values(FLOWS))
  // As the browser receives it: JSON.
  state.descriptions.set(
    path,
    JSON.parse(
      JSON.stringify(lifecycleDescriptionView(runtime, name).description),
    ),
  );

const messagesOf = async (language: string) =>
  (
    (await locales[language as keyof typeof locales]!()) as {
      default: Record<string, unknown>;
    }
  ).default;

it.each(Object.keys(locales))(
  'holds the layout of every flowchart in %s',
  async (language) => {
    const { flowDiagramLayoutKey, layoutFlowDiagram } = await vi.importActual<
      typeof import('../../client/components/flow-layout.js')
    >('../../client/components/flow-layout.js');
    state.language = language;
    state.english = await messagesOf('en-US');
    state.messages = await messagesOf(language);
    const layouts: Record<string, FlowDiagramLayout> = {};
    for (const kind of Object.keys(FLOWS)) {
      state.inputs = [];
      render(
        <MemoryRouter initialEntries={[`/settings/flows?kind=${kind}`]}>
          <FlowsSettingsPage />
        </MemoryRouter>,
      );
      cleanup();
      expect(state.inputs.length, kind).toBeGreaterThan(0);
      for (const input of state.inputs as FlowDiagramLayoutInput[])
        layouts[flowDiagramLayoutKey(input)] ??= await layoutFlowDiagram(
          input,
          input.direction,
          input.compact,
        );
    }
    await expect(`${JSON.stringify(layouts)}\n`).toMatchFileSnapshot(
      `../../client/pages/itam/settings/flow-layouts/${language}.json`,
    );
  },
  60_000,
);
