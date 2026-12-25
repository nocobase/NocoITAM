import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import { OnboardingPlanCard } from '../../client/components/itam/onboarding-plan.js';
import type { OnboardingPlan } from '../../client/lib/itam/onboarding.js';

const state = vi.hoisted(() => ({
  plan: undefined as unknown,
  requests: [] as { path: string; method?: string; json?: unknown }[],
  /** A request whose path contains this is refused. */
  failOn: undefined as string | undefined,
  me: 'u1' as string | undefined,
  aiAvailable: false,
  opened: [] as string[],
  asked: [] as string[],
  /** The devices the reader may read, with their notes. */
  devices: [] as { id: string; notes: string }[],
  toasts: [] as { type: string; title: string }[],
  /** Why a choosing run is not started, when it is not. */
  refused: undefined as string | undefined,
  /** What the reader holds no grant for, as `collection.action`. */
  denied: [] as string[],
}));

vi.mock('@nocobase/app-client', async (original) => ({
  ...(await original<object>()),
  useToaster: () => ({
    show: (toast: { type: string; title: string }) => state.toasts.push(toast),
  }),
}));

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../client/lib/itam/onboarding.js', async (original) => ({
  ...(await original<object>()),
  useOnboardingPlan: () => ({ data: state.plan }),
}));
vi.mock('../../client/lib/itam/ai-chat.js', () => ({
  useAiPageContext: () => ({
    available: state.aiAvailable,
    ask: (prompt: string) => state.asked.push(prompt),
  }),
  useItamAi: () => ({
    available: state.aiAvailable,
    openConversation: (id: string) => state.opened.push(id),
  }),
}));
// The category and maker under each name come from master data the card
// reads on its own; the card's behaviour here does not depend on them.
vi.mock('../../client/lib/itam/kit-items.js', async (original) => ({
  ...(await original<object>()),
  useItemFacts: () => ({
    kindOf: () => undefined,
    detailOf: () => [
      { route: 'categories', id: 'cat-laptop', name: '笔记本电脑' },
    ],
  }),
}));
vi.mock('../../client/lib/itam/permissions.js', () => ({
  useCurrentUserId: () => state.me,
  useCollectionPermissions: (collection: string, actions: string[]) =>
    Object.fromEntries(
      actions.map((action) => [
        action,
        !state.denied.includes(`${collection}.${action}`),
      ]),
    ),
}));
vi.mock('../../client/lib/itam/announce.js', () => ({
  useAnnounce: () => async () => undefined,
}));
vi.mock('../../client/lib/itam/api.js', async (original) => ({
  ...(await original<object>()),
  useItamList: () => ({ data: { data: state.devices } }),
  useApi: () => ({
    request: async (request: {
      path: string;
      method?: string;
      json?: unknown;
    }) => {
      state.requests.push(request);
      if (state.failOn && request.path.includes(state.failOn))
        throw new Error('Not enough in stock');
      return request.path.endsWith('/advise')
        ? {
            data: state.refused
              ? { started: false, reason: state.refused }
              : { started: true, runId: 'r2' },
          }
        : {};
    },
  }),
}));
// The picker fetches its own options; choosing one is what matters here.
vi.mock('../../client/components/itam/reference-select.js', () => ({
  ReferenceSelect: ({
    onChange,
  }: {
    onChange: (value: string, record: Record<string, unknown>) => void;
  }) => (
    <button
      type='button'
      onClick={() =>
        onChange('d2', { id: 'd2', deviceNo: 'DE-000002', name: 'Mac 2' })
      }
    >
      pick another
    </button>
  ),
}));
vi.mock('../../client/lib/itam/record-drawer.js', async (original) => ({
  ...(await original<object>()),
  useOpenRecord: () => () => undefined,
}));

const plan = (hireDate: string): OnboardingPlan => ({
  personId: 'p1',
  hireDate,
  kit: {
    id: 'kit-rd',
    name: 'R&D standard kit',
    departmentId: 'dept-rd',
    position: null,
  },
  prepared: 0,
  required: 3,
  hasDevice: false,
  orders: [],
  waived: 0,
  advice: null,
  lines: [
    {
      key: 'model:m1',
      missing: 1,
      waived: false,
      target: { type: 'model', id: 'm1', name: 'MacBook Pro 14' },
      kind: 'device',
      itemType: 'device',
      required: 1,
      prepared: [],
      preparedCount: 0,
      proposals: [{ type: 'device', id: 'd1', label: 'DE-000001 / Mac' }],
      planned: [],
      onOrder: 0,
      returning: 0,
      orderBy: null,
      shortfall: 0,
    },
    {
      key: 'model:m2',
      missing: 1,
      waived: false,
      target: { type: 'model', id: 'm2', name: 'MX Keys' },
      kind: 'stock',
      itemType: 'accessory',
      required: 1,
      prepared: [],
      preparedCount: 0,
      proposals: [{ type: 'stock', id: 's1', label: 'MX Keys', quantity: 1 }],
      planned: [],
      onOrder: 0,
      returning: 0,
      orderBy: null,
      shortfall: 0,
    },
    {
      key: 'softwareProduct:sp1',
      missing: 1,
      waived: false,
      target: { type: 'softwareProduct', id: 'sp1', name: 'Figma' },
      kind: 'entitlement',
      itemType: null,
      required: 1,
      prepared: [],
      preparedCount: 0,
      proposals: [],
      planned: [],
      onOrder: 0,
      returning: 0,
      orderBy: null,
      shortfall: 1,
    },
  ],
});

let queries = new QueryClient();
const show = (ownerId = 'u1') =>
  render(
    <QueryClientProvider client={(queries = new QueryClient())}>
      <MemoryRouter>
        <OnboardingPlanCard
          personId='p1'
          personName='Sun Hao'
          ownerId={ownerId}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
const today = () => new Date().toLocaleDateString('sv');
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  state.requests = [];
  state.denied = [];
  state.failOn = undefined;
  state.me = 'u1';
  state.aiAvailable = false;
  state.devices = [];
  state.opened = [];
  state.asked = [];
});

/** The plan with Asset Steward's pick on the laptop, from a run made as `u1`. */
const advised = (): OnboardingPlan => {
  const base = plan('2099-01-10');
  return {
    ...base,
    advice: {
      runId: 'r1',
      status: 'ready',
      summary: 'Chose the laptop with no repairs.',
      failure: null,
      sessionId: 's1',
      actorId: 'u1',
      createdAt: '2099-01-01T08:00:00.000',
      finishedAt: '2099-01-01T08:01:00.000',
    },
    lines: base.lines.map((line) =>
      line.key === 'model:m1'
        ? {
            ...line,
            proposals: [
              {
                type: 'device',
                id: 'd1',
                label: 'DE-000001 / Mac',
                source: 'noco',
                reason: 'Never repaired, same office',
              },
            ],
          }
        : line,
    ),
  };
};

it('reserves a device until the joining date, before they start', async () => {
  state.plan = plan('2099-01-10');
  show();
  fireEvent.click(screen.getByRole('button', { name: 'onboarding.reserve' }));
  await settle();
  expect(state.requests).toEqual([
    {
      path: 'itam/devices/d1/reserve',
      method: 'POST',
      json: {
        reservedForType: 'person',
        reservedForId: 'p1',
        reservedUntil: '2099-01-10',
      },
    },
  ]);
  // What stock cannot cover is said, not hidden.
  expect(screen.getByText('onboarding.shortfall')).toBeTruthy();
});

it('assigns once they have started, and does everything in order', async () => {
  state.plan = plan('2020-01-10');
  show();
  fireEvent.click(screen.getByRole('button', { name: 'onboarding.runAll' }));
  await settle();
  await settle();
  expect(state.requests.map((request) => request.path)).toEqual([
    'itam/devices/d1/assign',
    'itam/stock/s1/issue',
  ]);
  expect(state.requests[1]?.json).toEqual({
    holderType: 'person',
    holderId: 'p1',
    quantity: 1,
  });
});

it('carries on past a refused item, and gives a subscription seat its account', async () => {
  const base = plan('2020-01-10');
  state.plan = {
    ...base,
    lines: [
      ...base.lines,
      {
        key: 'softwareProduct:sp2',
        missing: 1,
        waived: false,
        target: { type: 'softwareProduct', id: 'sp2', name: 'Zoom' },
        kind: 'entitlement',
        itemType: 'subscription',
        required: 1,
        prepared: [],
        preparedCount: 0,
        proposals: [
          {
            type: 'seat',
            id: 'e1',
            label: 'Zoom Pro',
            needsAccount: true,
            account: 'sun.hao@example.com',
          },
        ],
        planned: [],
        onOrder: 0,
        returning: 0,
        orderBy: null,
        shortfall: 0,
      },
    ],
  };
  state.failOn = '/issue';
  show();
  fireEvent.click(screen.getByRole('button', { name: 'onboarding.runAll' }));
  await settle();
  await settle();
  await settle();
  // The stock issue was refused; the device before it and the seat after
  // it still went through.
  expect(state.requests.map((request) => request.path)).toEqual([
    'itam/devices/d1/assign',
    'itam/stock/s1/issue',
    'itam/entitlements/e1/assign-seats',
  ]);
  expect(state.requests[2]?.json).toEqual({
    seats: [
      {
        holderType: 'person',
        holderId: 'p1',
        account: 'sun.hao@example.com',
      },
    ],
  });
  // The refusal is named.
  expect(screen.getByText(/MX Keys — Not enough in stock/)).toBeTruthy();
});

it('reserves the device the person chose instead of the proposed one', async () => {
  state.plan = plan('2099-01-10');
  show();
  // 更换 is in the row's ⋯ menu (2026-10-28).
  // The first row's menu: the laptop's.
  fireEvent.click(screen.getAllByRole('button', { name: 'common.more' })[0]!);
  fireEvent.click(
    await screen.findByRole('menuitem', { name: 'onboarding.change' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'pick another' }));
  fireEvent.click(screen.getByRole('button', { name: 'onboarding.reserve' }));
  await settle();
  expect(state.requests).toEqual([
    expect.objectContaining({ path: 'itam/devices/d2/reserve' }),
  ]);
  // And 全部执行 takes the chosen one too.
  state.requests = [];
  fireEvent.click(screen.getByRole('button', { name: 'onboarding.runAll' }));
  await settle();
  await settle();
  expect(state.requests[0]?.path).toBe('itam/devices/d2/reserve');
});

it('shows Asset Steward’s reason under its pick, and the run under the heading', async () => {
  state.plan = advised();
  state.aiAvailable = true;
  show();
  expect(screen.getByText('Never repaired, same office')).toBeTruthy();
  expect(screen.getByText('onboarding.advice.ready')).toBeTruthy();
  expect(screen.getByText('Chose the laptop with no repairs.')).toBeTruthy();
  // A run is one call to the model, with no conversation to open.
  expect(
    screen.queryByRole('button', { name: 'onboarding.advice.conversation' }),
  ).toBeNull();
  // The 入职负责人 may ask again.
  fireEvent.click(
    screen.getByRole('button', { name: 'onboarding.advice.again' }),
  );
  await settle();
  expect(state.requests).toEqual([
    expect.objectContaining({
      path: 'itam/master/people/p1/onboarding/advise',
      method: 'POST',
    }),
  ]);
  // A pick replaced by 更换 is the person's choice, and its reason goes.
  // 更换 is in the row's ⋯ menu (2026-10-28).
  // The first row's menu: the laptop's.
  fireEvent.click(screen.getAllByRole('button', { name: 'common.more' })[0]!);
  fireEvent.click(
    await screen.findByRole('menuitem', { name: 'onboarding.change' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'pick another' }));
  expect(screen.queryByText('Never repaired, same office')).toBeNull();
});

it('lets nobody but the onboarding owner ask again', () => {
  state.plan = advised();
  state.aiAvailable = true;
  state.me = 'u2';
  show();
  expect(screen.getByText('Never repaired, same office')).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: 'onboarding.advice.again' }),
  ).toBeNull();
});

it('says where planned things come from, with no button, and when to order the rest', () => {
  const base = plan('2099-01-10');
  state.plan = {
    ...base,
    lines: base.lines.map((line) =>
      line.key === 'model:m1'
        ? {
            ...line,
            proposals: [],
            planned: [
              {
                type: 'device',
                id: 'd9',
                label: 'DE-000009 / Mac',
                supply: {
                  kind: 'return',
                  availableOn: '2099-01-05',
                  fromId: 'p9',
                  fromName: 'Chen Jie',
                },
              },
            ],
            returning: 1,
          }
        : line.key === 'softwareProduct:sp1'
          ? { ...line, orderBy: '2000-01-01' }
          : line,
    ),
  };
  show();
  expect(screen.getByText('onboarding.planned.return')).toBeTruthy();
  // Not here yet: nothing to reserve for it.
  expect(
    screen.queryByRole('button', { name: 'onboarding.reserve' }),
  ).toBeNull();
  // A shortfall whose last order day has passed is to be ordered now.
  expect(screen.getByText(/onboarding\.orderNow/)).toBeTruthy();
});

it('says what is short without buying it from the card', () => {
  state.aiAvailable = true;
  state.plan = plan('2099-01-10');
  show();
  // 创建采购单 left the row on 2026-10-23.
  expect(
    screen.queryByRole('button', { name: /onboarding\.draftOrder/ }),
  ).toBeNull();
  expect(screen.getAllByText(/onboarding\.shortfall/).length).toBeGreaterThan(
    0,
  );
});

it('lets a proposed device be looked at before it is reserved', () => {
  state.plan = plan('2099-01-10');
  show();
  // Its name opens its record (2026-10-22); the button beside it reserves.
  expect(
    screen.getByRole('link', { name: 'DE-000001 / Mac' }).getAttribute('href'),
  ).toBe('/devices/d1');
  expect(
    screen.getByRole('button', { name: 'onboarding.reserve' }),
  ).toBeTruthy();
});

it('reads the plan again once a choosing run has started, so the press shows', async () => {
  state.plan = plan('2099-01-10');
  state.aiAvailable = true;
  show();
  const invalidate = vi.spyOn(queries, 'invalidateQueries');
  fireEvent.click(
    screen.getByRole('button', { name: 'onboarding.advice.first' }),
  );
  await settle();
  await settle();
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: ['itam', 'itam/master/people', 'onboarding', 'p1'],
  });
});

it('says what is noted of a proposed device, whoever proposed it', () => {
  // The rule's own proposal: nothing asked Asset Steward about it.
  state.plan = plan('2099-01-10');
  const shown = show();
  expect(screen.queryByText('A dead pixel at the bottom')).toBeNull();
  shown.unmount();
  state.devices = [{ id: 'd1', notes: 'A dead pixel at the bottom' }];
  show();
  expect(screen.getByText('A dead pixel at the bottom')).toBeTruthy();
});

it('says why asking for a choosing run failed', async () => {
  state.aiAvailable = true;
  state.failOn = '/advise';
  state.plan = plan('2999-01-01');
  show();
  fireEvent.click(
    screen.getByRole('button', { name: 'onboarding.advice.first' }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Not enough in stock',
  );
});

it('warns, rather than ticks, when a choosing run is not started', async () => {
  state.plan = advised();
  state.aiAvailable = true;
  state.refused = 'disabled';
  state.toasts = [];
  show();
  fireEvent.click(
    screen.getByRole('button', { name: 'onboarding.advice.again' }),
  );
  await vi.waitFor(() =>
    expect(state.toasts).toEqual([
      { type: 'warning', title: 'onboarding.advice.notStarted.disabled' },
    ]),
  );
  state.refused = undefined;
});

it('shows a spinner while Asset Steward is choosing', () => {
  const base = advised();
  state.plan = {
    ...base,
    advice: { ...base.advice!, status: 'running', finishedAt: null },
  };
  state.aiAvailable = true;
  show();
  const running = screen.getByText('onboarding.advice.running');
  expect(running.querySelector('[data-slot=spinner]')).not.toBeNull();
});

// Each button under its own operation's grant (2026-12-24).
/** The plan with a seat to assign as well, so each kind has its button. */
const withSeat = (hireDate: string): OnboardingPlan => {
  const base = plan(hireDate);
  return {
    ...base,
    lines: base.lines.map((line) =>
      line.key === 'softwareProduct:sp1'
        ? {
            ...line,
            shortfall: 0,
            proposals: [
              { type: 'seat', id: 'e1', label: 'Figma Organization' },
            ],
          }
        : line,
    ),
  };
};
const names = () =>
  screen.queryAllByRole('button').map((button) => button.textContent);

it('offers nothing to hand over to whoever may only read the plan', () => {
  state.plan = withSeat('2099-01-10');
  state.denied = [
    'devices.assign',
    'devices.reserve',
    'stockItems.issue',
    'entitlements.assignSeat',
    'people.update',
  ];
  show();
  // The plan itself is still theirs to read.
  expect(screen.getByText('DE-000001 / Mac')).toBeInTheDocument();
  expect(screen.queryByText('onboarding.reserve')).toBeNull();
  expect(screen.queryByText('onboarding.issue')).toBeNull();
  expect(screen.getByText('Figma Organization')).toBeInTheDocument();
  expect(screen.queryByText('onboarding.seat')).toBeNull();
  expect(screen.queryByText('onboarding.waive')).toBeNull();
  expect(screen.queryByRole('button', { name: 'common.more' })).toBeNull();
  expect(names().filter((name) => name.includes('onboarding.runAll'))).toEqual(
    [],
  );
});

it.each([
  ['2099-01-10', 'devices.reserve', 'onboarding.reserve', 'onboarding.issue'],
  ['2000-01-10', 'devices.assign', 'onboarding.assign', 'onboarding.issue'],
  ['2099-01-10', 'stockItems.issue', 'onboarding.issue', 'onboarding.reserve'],
  [
    '2099-01-10',
    'entitlements.assignSeat',
    'onboarding.seat',
    'onboarding.reserve',
  ],
  ['2099-01-10', 'stockItems.issue', 'onboarding.issue', 'onboarding.seat'],
])(
  'joining %s, leaves out only what %s allows',
  (hireDate, denied, gone, kept) => {
    state.plan = withSeat(hireDate.startsWith('2000') ? today() : hireDate);
    state.denied = [denied];
    show();
    expect(names()).not.toContain(gone);
    expect(names()).toContain(kept);
  },
);
