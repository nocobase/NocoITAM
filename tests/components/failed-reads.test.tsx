import { ApiClientError } from '@nocobase/app-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DeviceListEmbed } from '../../client/components/itam/device-list-embed.js';
import {
  EntitlementSeatsList,
  StockHoldingsList,
} from '../../client/components/itam/holdings-lists.js';
import { MasterDataTree } from '../../client/components/itam/master-data-tree.js';
import { RepairsList } from '../../client/components/itam/repairs-list.js';
import { createStatusBoard } from '../../client/components/itam/status-board.js';
import { masterDataByName } from '../../client/lib/itam/master-data.js';
import { AssistantPage } from '../../client/pages/itam/agents/assistant-page.js';
import { WorkPage } from '../../client/pages/itam/agents/work-page.js';
import AuditItemsTab from '../../client/pages/itam/audits/items-tab.js';
import DeviceSyncReviewPage from '../../client/pages/itam/device-sync.js';
import DeviceDetailPage from '../../client/pages/itam/devices/device-detail.js';
import { DomainDetailPage } from '../../client/pages/itam/domain-detail.js';
import { masterDomain } from '../../client/pages/itam/master/master-domain.js';
import { RelatedListTab } from '../../client/pages/itam/master/related-list-tab.js';
import ReportsPage from '../../client/pages/itam/reports/reports.js';
import { StockHoldersTab } from '../../client/pages/itam/stock/stock-domain.js';
import WorkbenchPage from '../../client/pages/itam/workbench.js';

// A read that failed is never drawn as "nothing here" (2026-12-24): it says
// so with a retry, and a refused one says that, with none. The pages' own
// hooks and queries run here; only the API's answers are the test's.

interface Call {
  readonly path: string;
  readonly query?: Readonly<Record<string, unknown>>;
  readonly method?: string;
}
const state = vi.hoisted(() => ({
  calls: [] as Call[],
  fail: undefined as ((call: Call) => number | undefined) | undefined,
  total: 0,
  // One client for every caller, as the application has.
  api: { request: undefined as unknown },
}));

const row = {
  id: 'x1',
  name: 'Row one',
  label: 'Row one',
  deviceNo: 'DE-000001',
  repairNo: 'RE-000001',
  parentId: null,
};
const answer = (call: Call): unknown => {
  const { path, query = {} } = call;
  if (path === 'itam/settings/permissions')
    return {
      data: Object.fromEntries(
        String(query.actions)
          .split(',')
          .map((action) => [action, true]),
      ),
    };
  if (path === 'itam/settings')
    return {
      data: {
        general: { currency: 'USD' },
        thresholds: { warrantyDays: 30 },
        ai: {},
      },
    };
  if (path === 'itam/workbench/reminders' || path.endsWith('/review'))
    return { data: [] };
  if (path === 'itam/workbench/my-work') return { data: [] };
  if (path.endsWith('/stats'))
    return { data: { counts: {}, devicesByStatus: {} } };
  if (path.startsWith('itam/reports/'))
    return query.format === 'csv'
      ? 'a,b'
      : { data: { name: 'overview', filters: {}, sections: [], totals: {} } };
  if (path === 'itam/agents')
    return {
      data: [
        {
          agent: 'deviceSync',
          switches: { enabled: true, triggers: {} },
          triggers: [],
          last7: { runs: 0 },
          last30: { runs: 0 },
        },
      ],
    };
  if (/\/(?:items|runs|counts)$/.test(path)) return { data: [] };
  if (/^itam\/(?:master\/\w+|devices)\/r1$/.test(path))
    return { data: { ...row, id: 'r1' } };
  if (path.includes('-of/')) return { data: [row] };
  return state.total
    ? { data: [row], total: state.total }
    : { data: [], total: 0 };
};

vi.mock('@nocobase/app-client', async (original) => ({
  ...(await original<object>()),
  useService: () => state.api,
  useToaster: () => ({ show: vi.fn() }),
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en-US' },
  }),
}));
vi.mock('@nocobase/app-plugin-authorization/client', () => ({
  useCan: () => ({ can: true, isPending: false }),
}));
vi.mock('@nocobase/app-plugin-authentication/client', () => ({
  useAuthentication: () => ({ session: { user: { id: 'u1' } } }),
}));
vi.mock('../../client/lib/itam/ai-chat.js', () => ({
  useItamAi: () => ({ available: true, ask: vi.fn() }),
  useAiPageContext: () => ({ available: true }),
  useFormAi: () => ({ available: false }),
  useAiReading: () => vi.fn(),
}));
vi.mock('../../client/lib/itam/assistant-models.js', () => ({
  useCanManageModels: () => false,
  useAssistantModels: () => ({
    data: undefined,
    error: null,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));
// The rest of an agent's page, which reads on its own.
vi.mock('../../client/pages/itam/agents/work-setup.js', () => ({
  WorkSetupForm: () => null,
}));
vi.mock('../../client/pages/itam/agents/shared.js', () => ({
  AssistantControls: () => null,
  StateTag: () => null,
  WorkSwitch: () => null,
}));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  state.calls = [];
  state.fail = undefined;
  state.total = 0;
  state.api.request = async (call: Call) => {
    state.calls.push(call);
    const status = state.fail?.(call);
    if (status)
      throw new ApiClientError('It broke', {
        status,
        payload: { message: 'It broke' },
      });
    return answer(call);
  };
});

const page = (element: ReactElement, at: string, client: QueryClient) => (
  <QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path='/:id' element={element} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>
);
const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });
const show = (element: ReactElement, at = '/r1') =>
  render(page(element, at, newClient()));

const Board = createStatusBoard({
  path: 'itam/repairs',
  route: 'repairs',
  statuses: ['open'],
  fields: [],
} as unknown as Parameters<typeof createStatusBoard>[0]);

const VIEWS: readonly [
  name: string,
  element: ReactElement,
  fails: (call: Call) => boolean,
  at?: string,
][] = [
  ...(
    [
      ['checks', 'checks'],
      ['checks', 'dismissed'],
      ['unregistered', 'unregistered'],
      ['unregistered', 'silent'],
      ['unregistered', 'linked'],
      ['unregistered', 'ignored'],
      ['unmanaged', 'unmanaged'],
      ['unmanaged', 'exempted'],
    ] as const
  ).map(
    ([tab, view]) =>
      [
        `MDM 核对, ${view}`,
        <DeviceSyncReviewPage key={view} />,
        (call: Call) =>
          call.path.endsWith('/review') && call.query?.view === view,
        `/r1?view=${tab}`,
      ] as const,
  ),
  [
    'the workbench’s to-dos',
    <WorkbenchPage key='w' />,
    (call) => call.path === 'itam/workbench/my-work',
  ],
  [
    'a report',
    <ReportsPage key='r' />,
    (call) => call.path.startsWith('itam/reports/'),
  ],
  [
    'an agent’s runs',
    <WorkPage key='a' work='deviceSync' />,
    (call) => call.path.endsWith('/runs'),
  ],
  [
    'Asset Steward’s settings',
    <AssistantPage key='s' />,
    (call) => call.path === 'itam/settings',
  ],
  [
    'a stocktake’s items',
    <AuditItemsTab key='i' />,
    (call) => call.path.endsWith('/items'),
  ],
  [
    'a column of a status board',
    <Board key='b' filter={{}} q='' />,
    (call) => call.path === 'itam/repairs',
  ],
  [
    'the stock somebody holds',
    <StockHoldingsList key='h' holderType='person' holderId='p1' />,
    (call) => call.path.includes('holdings-of'),
  ],
  [
    'the seats somebody holds',
    <EntitlementSeatsList key='e' holderType='person' holderId='p1' />,
    (call) => call.path.includes('seats-of'),
  ],
  [
    'a device’s repairs',
    <RepairsList key='rl' deviceId='d1' />,
    (call) => call.path === 'itam/repairs',
  ],
  [
    'a master-data tree',
    <MasterDataTree key='t' collection={masterDataByName('locations')!} />,
    (call) => call.path === 'itam/master/locations',
  ],
  [
    'a record’s related list',
    <RelatedListTab key='rt' collection='models' filterField='categoryId' />,
    (call) => call.path === 'itam/master/models',
  ],
  [
    'a stock item’s movements',
    <StockHoldersTab key='m' kind='accessory' id='s1' />,
    (call) => call.path.endsWith('/movements'),
  ],
  [
    'a record’s devices',
    <DeviceListEmbed key='d' filter={{ modelId: 'm1' }} />,
    (call) => call.path === 'itam/devices',
  ],
];

describe.each(VIEWS)('%s', (_name, element, fails, at) => {
  it('says the read failed, and reads again when asked', async () => {
    state.fail = (call) => (fails(call) ? 500 : undefined);
    show(element, at);
    expect(await screen.findByText('listFeedback.failed')).toBeInTheDocument();
    state.fail = undefined;
    const before = state.calls.filter(fails).length;
    fireEvent.click(screen.getByRole('button', { name: 'listFeedback.retry' }));
    await waitFor(() =>
      expect(screen.queryByText('listFeedback.failed')).toBeNull(),
    );
    expect(state.calls.filter(fails).length).toBeGreaterThan(before);
  });

  it('says a refused read is denied, with no retry', async () => {
    state.fail = (call) => (fails(call) ? 403 : undefined);
    show(element, at);
    expect(
      await screen.findByText('listFeedback.forbidden'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'listFeedback.retry' }),
    ).toBeNull();
  });
});

describe('需要关注', () => {
  const reminders = (call: Call) => call.path === 'itam/workbench/reminders';
  it('says the check failed rather than that nothing is at risk', async () => {
    state.fail = (call) => (reminders(call) ? 500 : undefined);
    show(<WorkbenchPage />);
    expect(
      await screen.findByRole('region', { name: 'workbench.attention' }),
    ).toBeInTheDocument();
    state.fail = undefined;
    fireEvent.click(
      await screen.findByRole('button', { name: 'listFeedback.retry' }),
    );
    // Read, and nothing found: no band, as ever.
    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: 'workbench.attention' }),
      ).toBeNull(),
    );
  });

  it('is left out for a reader who may not see the risks', async () => {
    state.fail = (call) => (reminders(call) ? 403 : undefined);
    show(<WorkbenchPage />);
    await waitFor(() => expect(state.calls.some(reminders)).toBe(true));
    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: 'workbench.attention' }),
      ).toBeNull(),
    );
  });
});

// A record's page said "not found" whatever went wrong (2026-12-25).
describe.each([
  ['a device', <DeviceDetailPage key='d' />, 'itam/devices/r1'],
  [
    'any other record',
    <DomainDetailPage key='v' domain={masterDomain('vendors')} />,
    'itam/master/vendors/r1',
  ],
])('the page of %s', (_name, element, path) => {
  const reads = (call: Call) => call.path === path;

  it('says the record is not there, with no retry', async () => {
    state.fail = (call) => (reads(call) ? 404 : undefined);
    show(element);
    expect(await screen.findByText('common.notFound')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'listFeedback.retry' }),
    ).toBeNull();
  });

  it('says the record is refused, with no retry', async () => {
    state.fail = (call) => (reads(call) ? 403 : undefined);
    show(element);
    expect(
      await screen.findByText('listFeedback.forbidden'),
    ).toBeInTheDocument();
    expect(screen.queryByText('common.notFound')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'listFeedback.retry' }),
    ).toBeNull();
  });

  it('says the read failed, and reads again when asked', async () => {
    state.fail = (call) => (reads(call) ? 500 : undefined);
    show(element);
    expect(await screen.findByText('common.loadFailed')).toBeInTheDocument();
    expect(screen.queryByText('common.notFound')).toBeNull();
    state.fail = undefined;
    fireEvent.click(screen.getByRole('button', { name: 'listFeedback.retry' }));
    expect(await screen.findByText('Row one')).toBeInTheDocument();
    expect(screen.queryByText('common.loadFailed')).toBeNull();
  });

  it('keeps the record on screen when reading it again fails', async () => {
    const client = newClient();
    render(page(element, '/r1', client));
    expect(await screen.findByText('Row one')).toBeInTheDocument();
    state.fail = (call) => (reads(call) ? 500 : undefined);
    await client.invalidateQueries({ queryKey: ['itam'] });
    expect(
      await screen.findByText('listFeedback.refreshFailed'),
    ).toBeInTheDocument();
    expect(screen.getByText('Row one')).toBeInTheDocument();
    state.fail = undefined;
    fireEvent.click(screen.getByRole('button', { name: 'listFeedback.retry' }));
    await waitFor(() =>
      expect(screen.queryByText('listFeedback.refreshFailed')).toBeNull(),
    );
  });
});

it('keeps what was read when a refresh fails, and says so', async () => {
  const client = newClient();
  render(
    page(
      <StockHoldingsList holderType='person' holderId='p1' />,
      '/r1',
      client,
    ),
  );
  expect(await screen.findByText('Row one')).toBeInTheDocument();
  state.fail = (call) => (call.path.includes('holdings-of') ? 500 : undefined);
  await client.invalidateQueries({ queryKey: ['itam'] });
  expect(
    await screen.findByText('listFeedback.refreshFailed'),
  ).toBeInTheDocument();
  expect(screen.getByText('Row one')).toBeInTheDocument();
});

it('says why a report could not be exported, and exports when asked again', async () => {
  const created = vi.fn(() => 'blob:x');
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: created, revokeObjectURL: vi.fn() }),
  );
  state.fail = (call) => (call.query?.format === 'csv' ? 500 : undefined);
  show(<ReportsPage />);
  const button = await screen.findByRole('button', {
    name: 'reports.exportCsv',
  });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'reports.exportFailed',
  );
  expect(created).not.toHaveBeenCalled();
  state.fail = undefined;
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(created).toHaveBeenCalled());
  expect(screen.queryByRole('alert')).toBeNull();
  vi.unstubAllGlobals();
});

// Kept past the end of the new list, the page read as an empty one.
describe('the page asked for', () => {
  const pagesOf = (path: string) =>
    state.calls
      .filter((call) => call.path.endsWith(path))
      .map((call) => call.query?.page);
  const next = async () => {
    const button = await screen.findByRole('button', {
      name: 'pagination.next',
    });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
  };

  beforeEach(() => {
    state.total = 45;
  });

  it('is the first again under another filter or view of a stock item', async () => {
    show(<StockHoldersTab kind='accessory' id='s1' />);
    await next();
    await waitFor(() => expect(pagesOf('/movements')).toEqual([1, 2]));
    fireEvent.click(
      screen.getByRole('tab', { name: 'stock.movementTypes.in' }),
    );
    await waitFor(() => expect(pagesOf('/movements')).toEqual([1, 2, 1]));
    await next();
    await waitFor(() => expect(pagesOf('/movements')).toEqual([1, 2, 1, 2]));
    fireEvent.click(screen.getByRole('tab', { name: 'stock.currentHolders' }));
    await waitFor(() => expect(pagesOf('/movements')).toEqual([1, 2, 1, 2, 1]));
  });

  it.each([
    [
      'related list',
      (id: string) => (
        <RelatedListTab
          collection='models'
          filterField='categoryId'
          filterValue={id}
        />
      ),
      'itam/master/models',
    ],
    [
      'device list',
      (id: string) => <DeviceListEmbed filter={{ modelId: id }} />,
      'itam/devices',
    ],
    ['repairs', (id: string) => <RepairsList deviceId={id} />, 'itam/repairs'],
  ])('is the first again on another record’s %s', async (_name, of, path) => {
    const client = newClient();
    const { rerender } = render(page(of('a'), '/r1', client));
    await next();
    await waitFor(() => expect(pagesOf(path)).toEqual([1, 2]));
    rerender(page(of('b'), '/r1', client));
    await waitFor(() => expect(pagesOf(path)).toEqual([1, 2, 1]));
  });
});
