import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import {
  DeviceSyncFollowUpBlock,
  DeviceSyncRunCard,
} from '../../client/components/itam/ai/device-sync-run.js';
import {
  FollowUpFocusContext,
  followUpTitle,
} from '../../client/lib/itam/device-sync-followup.js';
import type { DeviceSyncRun } from '../../client/lib/itam/agents.js';

const state = vi.hoisted(() => ({
  dismiss: vi.fn(),
  settle: vi.fn(),
  decide: vi.fn(),
  ask: vi.fn(),
  resume: vi.fn(),
  settleError: null as Error | null,
  settlePending: false,
  askError: null as Error | null,
  plan: null as unknown,
  inbox: { open: [] as unknown[], handled: [] as unknown[] },
  others: [] as unknown[],
  // What MDM 核对 lists now, by view; undefined while loading.
  review: undefined as Record<string, unknown[]> | undefined,
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en-US' },
  }),
}));
vi.mock('@tanstack/react-query', async (original) => ({
  ...(await original<object>()),
  useQuery: (options: { enabled?: boolean }) => ({
    data: options.enabled ? state.plan : undefined,
  }),
  useQueries: ({ queries }: { queries: { enabled?: boolean }[] }) =>
    queries.map((query) => ({
      data: query.enabled ? state.plan : undefined,
    })),
  useMutation: () => ({ mutate: state.decide, isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('@nocobase/app-client', async (original) => ({
  ...(await original<object>()),
  useOverlayBackDismiss: () => ({}),
  useToaster: () => ({ show: vi.fn() }),
}));
vi.mock('../../client/lib/itam/agents.js', () => ({
  useInbox: () => ({ data: state.inbox }),
  useOtherFollowUps: () => ({ data: state.others }),
  useDismissReview: () => ({
    mutate: state.dismiss,
    isPending: false,
    error: null,
  }),
  useSettleFollowUp: () => ({
    mutate: state.settle,
    isPending: state.settlePending,
    isError: state.settleError !== null,
    error: state.settleError,
  }),
  useAskFollowUp: () => ({
    mutate: state.ask,
    isPending: false,
    error: state.askError,
  }),
  useResumeFollowUp: () => ({ mutate: state.resume, isPending: false }),
}));
vi.mock('../../client/lib/itam/api.js', () => ({
  apiErrorBody: () => undefined,
  useApi: () => ({}),
}));
vi.mock('../../client/lib/itam/device-sync.js', () => ({
  useDeviceReview: (view: string) => ({ data: state.review?.[view] }),
}));
vi.mock('../../client/lib/itam/references.js', () => ({
  useReferenceNames: () => ({ users: new Map([['wujing', 'Wu Jing']]) }),
}));
// The plan's own card is tested with the chat; here, that it is shown.
vi.mock('../../client/components/itam/ai/plan-card.js', () => ({
  PlanCard: ({ plan }: { plan: { title: string } }) => <p>plan:{plan.title}</p>,
  PlanDecision: () => <button type='button'>decide</button>,
}));

const run = (overrides: Partial<DeviceSyncRun> = {}): DeviceSyncRun => ({
  id: 'run-1',
  agent: 'deviceSync',
  trigger: 'synced',
  startedById: null,
  subjectType: 'deviceSync',
  subjectId: 'owner:mia',
  refId: null,
  deciderId: 'mia',
  status: 'pending',
  result: {
    items: [
      {
        key: 'd1|userMismatch|p2',
        kind: 'userMismatch',
        subject: 'd1',
        label: 'DE-000001 / ThinkPad',
      },
    ],
    planId: 'plan-1',
    notes: ['PC-x: register it as a new device'],
    summary: '2 new differences: 1 can be carried out, 1 need a look.',
  },
  failure: null,
  revisesId: null,
  instruction: null,
  decision: null,
  comment: null,
  decidedById: null,
  decidedAt: null,
  model: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  title: null,
  ...overrides,
});

const show = (value: DeviceSyncRun) =>
  render(
    <MemoryRouter>
      <DeviceSyncRunCard run={value} />
    </MemoryRouter>,
  );

beforeEach(() => {
  state.dismiss.mockClear();
  state.settle.mockClear();
  state.inbox = { open: [], handled: [] };
  state.others = [];
  state.review = undefined;
  state.plan = { id: 'plan-1', title: 'MDM follow-up: 2 differences' };
});

// What a sync left: the plan to carry out, the rest for the reader, and
// the way to MDM 核对; 忽略 sets it aside.
it('shows the plan, what is left to the reader, and sets it aside', () => {
  show(run());
  expect(
    screen.getByText('plan:MDM follow-up: 2 differences'),
  ).toBeInTheDocument();
  expect(
    screen.getByText('PC-x: register it as a new device'),
  ).toBeInTheDocument();
  expect(
    screen.getByText('deviceSyncRun.openReview').closest('a'),
  ).toHaveAttribute('href', '/device-sync');
  fireEvent.click(
    screen.getByRole('button', { name: 'deviceSyncRun.setAside' }),
  );
  expect(state.dismiss).toHaveBeenCalled();
});

it('says it is working, and why it has nothing when it failed', () => {
  const { rerender } = show(run({ status: 'running', result: null }));
  expect(screen.getByText('deviceSyncRun.working')).toBeInTheDocument();
  rerender(
    <MemoryRouter>
      <DeviceSyncRunCard
        run={run({ status: 'failed', result: null, failure: 'unavailable' })}
      />
    </MemoryRouter>,
  );
  expect(screen.getByText('review.failed.unavailable')).toBeInTheDocument();
  expect(screen.getByText('deviceSyncRun.failedHint')).toBeInTheDocument();
  // On MDM 核对 itself, the way to try again is on the page (2026-10-21).
  rerender(
    <MemoryRouter>
      <DeviceSyncRunCard
        run={run({ status: 'failed', result: null, failure: 'unavailable' })}
        onReview
      />
    </MemoryRouter>,
  );
  expect(screen.getByText('deviceSyncRun.failedHintHere')).toBeInTheDocument();
});

it('offers nothing to set aside once it is carried out', () => {
  show(run({ status: 'accepted' }));
  expect(screen.getByText('deviceSyncRun.accepted')).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'deviceSyncRun.setAside' }),
  ).not.toBeInTheDocument();
});

// On MDM 核对 itself (2026-10-17): no way to the page it is on.
it('leaves out the way to MDM 核对 when shown there', () => {
  show(run());
  expect(screen.getByText('deviceSyncRun.openReview')).toBeInTheDocument();
  render(
    <MemoryRouter>
      <DeviceSyncRunCard run={run({ id: 'run-2' })} onReview />
    </MemoryRouter>,
  );
  expect(screen.getAllByText('deviceSyncRun.openReview')).toHaveLength(1);
});

it('lists the reader’s open follow-ups under MDM 差异跟进, and nothing else', () => {
  state.inbox = {
    open: [
      run({ id: 'mine', status: 'running', result: null }),
      { ...run({ id: 'review' }), agent: 'approvalReview' },
    ],
    handled: [
      run({ id: 'old', status: 'accepted' }),
      run({ id: 'replaced', status: 'superseded' }),
    ],
  };
  // The others' stay beneath while the reader's own works (2026-10-22).
  state.others = [
    {
      id: 'zoe',
      deciderId: 'zoe',
      status: 'pending',
      failure: null,
      createdAt: '2026-10-22T10:00:00.000Z',
      decidedAt: null,
      items: [{ key: 'k', kind: 'stale', subject: 'd', label: 'DE-1' }],
      summary: '',
      notes: [],
      steps: [],
      handledNotes: [],
      allHandled: false,
    },
  ];
  const { unmount } = render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.getByText('deviceSyncRun.title')).toBeInTheDocument();
  expect(screen.getAllByText('deviceSyncRun.working')).toHaveLength(1);
  expect(
    screen.getByRole('button', { name: /^deviceSyncRun\.others/ }),
  ).toBeInTheDocument();
  state.others = [];
  expect(screen.queryByText('deviceSyncRun.accepted')).not.toBeInTheDocument();
  expect(screen.queryByText('review.superseded')).not.toBeInTheDocument();
  unmount();
  state.inbox = { open: [], handled: [run({ status: 'accepted' })] };
  render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.queryByText('deviceSyncRun.title')).not.toBeInTheDocument();
});

// On MDM 核对 (2026-10-21): the plan's decision in the header line,
// declining standing for 忽略; the steps open while it waits.
it('heads a waiting plan with its decision, its steps open beneath', () => {
  state.plan = {
    id: 'plan-1',
    title: 'MDM follow-up: 2 differences',
    status: 'pending',
    steps: [{ position: 0 }, { position: 1 }],
  };
  state.inbox = { open: [run()], handled: [] };
  render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.getByRole('button', { name: 'decide' })).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'deviceSyncRun.setAside' }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByText('plan:MDM follow-up: 2 differences'),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByText('deviceSyncRun.ownDevices'));
  expect(
    screen.queryByText('plan:MDM follow-up: 2 differences'),
  ).not.toBeInTheDocument();
});

// Beside a run in 收件箱, that run alone (2026-10-17).
it('shows the run picked in 收件箱 alone', () => {
  state.inbox = {
    open: [run({ id: 'a' }), run({ id: 'b', subjectId: 'shared:mia' })],
    handled: [],
  };
  render(
    <MemoryRouter>
      <FollowUpFocusContext.Provider value='b'>
        <DeviceSyncFollowUpBlock />
      </FollowUpFocusContext.Provider>
    </MemoryRouter>,
  );
  expect(screen.getByText('deviceSyncRun.sharedDevices')).toBeInTheDocument();
  expect(
    screen.queryByText('deviceSyncRun.ownDevices'),
  ).not.toBeInTheDocument();
});

// For an asset manager (2026-10-17): the others' follow-ups, to read.
it('lists the other owners’ follow-ups to read, with nothing to act on', () => {
  state.others = [
    {
      id: 'o1',
      deciderId: 'wujing',
      status: 'pending',
      failure: null,
      createdAt: '2026-10-17T08:00:00.000Z',
      items: [{ key: 'k', kind: 'stale', subject: 'd', label: 'DE-1' }],
      summary: '1 difference',
      notes: ['DE-1: ask its user\nNo sync for 40 days', 'DE-3: look'],
      steps: [
        { title: 'Transfer DE-2 to Liu Yang', handled: false },
        { title: 'Ignore DE-4', handled: true },
      ],
      // DE-3 settled on its row since (2026-10-22).
      handledNotes: [1],
      allHandled: false,
    },
  ];
  render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  fireEvent.click(
    screen.getByRole('button', { name: /^deviceSyncRun\.others/ }),
  );
  expect(screen.getByText('deviceSyncRun.otherDevices')).toBeInTheDocument();
  expect(screen.getByText('Transfer DE-2 to Liu Yang')).toBeInTheDocument();
  // Settled on its row since: muted, tagged (2026-10-22).
  expect(screen.getByText('Ignore DE-4')).toHaveClass('text-muted-foreground');
  expect(screen.getByText('DE-3: look')).toHaveClass('text-muted-foreground');
  expect(screen.getAllByText('deviceSyncRun.stepHandledBelow')).toHaveLength(2);
  expect(screen.getByText('DE-1: ask its user')).toBeInTheDocument();
  expect(screen.queryByText('1 difference')).not.toBeInTheDocument();
  // The reason sits beneath, on its own line.
  expect(screen.getByText('No sync for 40 days')).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'deviceSyncRun.setAside' }),
  ).not.toBeInTheDocument();
});

// The asset managers' follow-up says what it holds, in devices (2026-10-21).
it('titles the asset managers’ follow-up by kind, in devices', () => {
  const t = (key: string, options?: Record<string, unknown>) =>
    key.endsWith('separator')
      ? ', '
      : `${key.split('.').at(-1) ?? key}(${Object.values(options ?? {}).join()})`;
  const item = (kind: string, subject: string) => ({
    key: `${subject}|${kind}`,
    kind,
    subject,
    label: subject,
  });
  const shared = (items: ReturnType<typeof item>[]) =>
    run({
      subjectId: 'shared:mia',
      result: { items, planId: null, notes: [], summary: '' },
    });
  expect(
    followUpTitle(
      shared([item('unregistered', 'r1'), item('unregistered', 'r2')]),
      t,
    ),
  ).toBe('sharedDevices(onlyInMdm(2))');
  expect(
    followUpTitle(
      shared([
        item('unregistered', 'r1'),
        item('stale', 'd1'),
        item('userMismatch', 'd1'),
      ]),
      t,
    ),
  ).toBe('sharedDevices(onlyInMdm(1), unowned(1))');
  // A person's, by MDM 核对's tabs.
  expect(
    followUpTitle(
      run({
        result: {
          items: [
            item('stale', 'd1'),
            item('userMismatch', 'd1'),
            item('statusMismatch', 'd2'),
            item('unmanaged', 'd3'),
          ],
          planId: null,
          notes: [],
          summary: '',
        },
      }),
      t,
    ),
  ).toBe('ownDevices(onlyOnRegister(1), mismatch(2))');
});

// Settled on its row below (2026-10-21): its steps are left out, and once
// every one is, the follow-up closes by itself, as handled.
it('leaves out the steps settled on their rows, and closes once all are', () => {
  state.plan = {
    id: 'plan-1',
    title: 'MDM follow-up',
    status: 'pending',
    steps: [{ position: 1 }, { position: 2 }],
  };
  const advised = () =>
    run({
      result: {
        items: ['r1', 'r2'].map((subject) => ({
          key: `${subject}|unregistered`,
          kind: 'unregistered' as const,
          subject,
          label: subject,
        })),
        planId: 'plan-1',
        notes: [],
        summary: '',
        advice: ['r1', 'r2'].map((subject, index) => ({
          subject,
          kind: 'unregistered' as const,
          action: 'ignore' as const,
          reason: null,
          target: null,
          planned: true,
          steps: [index + 1],
        })),
      },
    });
  // r1 is gone from 只在 MDM: settled below.
  state.review = { checks: [], unregistered: [{ id: 'r2' }], unmanaged: [] };
  state.inbox = { open: [advised()], handled: [] };
  const { unmount } = render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.getByText(/deviceSyncRun\.handledBelow/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'decide' })).toBeInTheDocument();
  expect(state.settle).not.toHaveBeenCalled();
  unmount();
  state.review = { checks: [], unregistered: [], unmanaged: [] };
  render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(state.settle).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'run-1' }),
  );
  expect(screen.queryByRole('button', { name: 'decide' })).toBeNull();
});

// Her own and the shared one waiting are each its own card, decided apart
// (2026-10-22; one card for a day).
it('shows the reader’s waiting follow-ups as a card each', () => {
  state.plan = null;
  state.inbox = {
    open: [run({ id: 'own' }), run({ id: 'shared', subjectId: 'shared:mia' })],
    handled: [],
  };
  render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.getByText('deviceSyncRun.ownDevices')).toBeInTheDocument();
  expect(screen.getByText('deviceSyncRun.sharedDevices')).toBeInTheDocument();
  expect(
    screen.getAllByRole('button', { name: 'deviceSyncRun.setAside' }),
  ).toHaveLength(2);
  // The reader's own first, wherever the newest is (2026-10-22), and each
  // worked out again alone, on its tab.
  const again = screen.getAllByRole('button', { name: 'deviceSyncRun.rerun' });
  fireEvent.click(again[0]!);
  expect(state.ask).toHaveBeenCalledWith({ part: 'own', tab: 'checks' });
  fireEvent.click(again[1]!);
  expect(state.ask).toHaveBeenCalledWith({ part: 'shared', tab: 'checks' });
});

// Decided here, a card stays folded until a newer follow-up of the same
// subject comes (2026-10-22): asking again left it under the new one.
it('drops a card decided here once a newer follow-up comes', () => {
  state.plan = null;
  state.inbox = { open: [run({ id: 'old' })], handled: [] };
  const view = render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  state.inbox = {
    open: [],
    handled: [run({ id: 'old', status: 'accepted' })],
  };
  view.rerender(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.getByText(/deviceSyncRun\.accepted/)).toBeInTheDocument();
  state.inbox = {
    open: [
      run({ id: 'new', createdAt: new Date(Date.now() + 1000).toISOString() }),
    ],
    handled: [run({ id: 'old', status: 'accepted' })],
  };
  view.rerender(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.queryByText(/deviceSyncRun\.accepted/)).toBeNull();
});

// Set aside, it stays folded with a 暂不处理 tag while what it was about is
// still listed, and goes once it is not (2026-10-22).
it('keeps a follow-up set aside while its items are listed', () => {
  state.plan = null;
  const setAside = run({
    id: 'aside',
    status: 'dismissed',
    decidedAt: '2026-10-22T10:00:00.000Z',
    result: {
      items: [
        {
          key: 'r1|unregistered',
          kind: 'unregistered',
          subject: 'r1',
          label: 'r1',
        },
      ],
      planId: null,
      notes: [],
      summary: '',
    },
  });
  state.inbox = { open: [], handled: [setAside] };
  state.review = { checks: [], unregistered: [{ id: 'r1' }], unmanaged: [] };
  const { unmount } = render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.getByText('deviceSyncRun.setAside')).toBeInTheDocument();
  expect(screen.getByText('deviceSyncRun.rerun')).toBeInTheDocument();
  unmount();
  state.review = { checks: [], unregistered: [], unmanaged: [] };
  render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.queryByText('deviceSyncRun.setAside')).toBeNull();
});

// Carried out with notes left to do: it stays, open on them, tagged
// (2026-10-22).
it('keeps a follow-up carried out open while its notes are listed', () => {
  state.plan = null;
  state.inbox = {
    open: [],
    handled: [
      run({
        id: 'done',
        status: 'accepted',
        decision: 'executed',
        decidedAt: '2026-10-22T10:00:00.000Z',
        result: {
          items: [
            {
              key: 'r1|unregistered',
              kind: 'unregistered',
              subject: 'r1',
              label: 'r1',
            },
          ],
          planId: null,
          notes: ['r1: register it by hand'],
          summary: '',
        },
      }),
    ],
  };
  state.review = { checks: [], unregistered: [{ id: 'r1' }], unmanaged: [] };
  render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.getByText('deviceSyncRun.accepted')).toBeInTheDocument();
  expect(screen.getByText('r1: register it by hand')).toBeVisible();
});

// Left out when carried out, a step is ticked again on the card as at first
// and carried out from its header (2026-10-22).
it('carries out the steps a plan left out, ticked again', () => {
  state.plan = {
    id: 'plan-1',
    title: 'MDM follow-up',
    status: 'executed',
    steps: [
      { position: 1, status: 'done' },
      { position: 2, status: 'removed' },
    ],
  };
  state.review = { checks: [], unregistered: [{ id: 'r2' }], unmanaged: [] };
  state.inbox = {
    open: [],
    handled: [
      run({
        status: 'accepted',
        decision: 'executed',
        result: {
          items: [
            {
              key: 'r2|unregistered',
              kind: 'unregistered',
              subject: 'r2',
              label: 'r2',
            },
          ],
          planId: 'plan-1',
          notes: [],
          summary: '',
          advice: ['r1', 'r2'].map((subject, index) => ({
            subject,
            kind: 'unregistered' as const,
            action: 'ignore' as const,
            reason: null,
            target: null,
            planned: true,
            steps: [index + 1],
          })),
        },
      }),
    ],
  };
  render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'ai.plans.execute' }));
  expect(state.resume).toHaveBeenCalledWith(
    { id: 'run-1', steps: [2] },
    expect.anything(),
  );
});

// A note's item settled on its row is 已处理; every item settled, the
// follow-up closes by itself (2026-10-22).
it('marks a note settled below, and closes once every item is', () => {
  state.plan = null;
  state.settle.mockReset();
  const noted = run({
    result: {
      items: ['r1', 'r2'].map((subject) => ({
        key: `${subject}|unregistered`,
        kind: 'unregistered' as const,
        subject,
        label: subject,
      })),
      planId: null,
      notes: ['r1: register it by hand', 'r2: register it by hand'],
      summary: '',
    },
  });
  state.inbox = { open: [noted], handled: [] };
  state.review = { checks: [], unregistered: [{ id: 'r2' }], unmanaged: [] };
  const { unmount } = render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.getByText('r1: register it by hand').closest('li')).toHaveClass(
    'text-muted-foreground',
  );
  expect(screen.getAllByText('deviceSyncRun.stepHandledBelow')).toHaveLength(1);
  expect(state.settle).not.toHaveBeenCalled();
  unmount();
  state.review = { checks: [], unregistered: [], unmanaged: [] };
  render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(state.settle).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'run-1' }),
  );
});

// Every step settled but a note's item still listed: it stays open
// (2026-10-22); and a close that fails says why, with 暂不处理 back.
it('waits for the notes before closing, and shows a failed close', () => {
  state.settle.mockReset();
  state.plan = null;
  const noted = run({
    result: {
      items: ['r1', 'r2'].map((subject) => ({
        key: `${subject}|unregistered`,
        kind: 'unregistered' as const,
        subject,
        label: subject,
      })),
      planId: null,
      notes: ['r2: register it by hand'],
      noteItems: ['r2|unregistered'],
      summary: '',
    },
  });
  state.inbox = { open: [noted], handled: [] };
  state.review = { checks: [], unregistered: [{ id: 'r2' }], unmanaged: [] };
  const { unmount } = render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(state.settle).not.toHaveBeenCalled();
  unmount();
  state.review = { checks: [], unregistered: [], unmanaged: [] };
  state.settleError = new Error(
    'Some of what it suggests is still to be settled',
  );
  render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(
    screen.getByText('Some of what it suggests is still to be settled'),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'deviceSyncRun.setAside' }),
  ).toBeInTheDocument();
  state.settleError = null;
});

// Tried once by itself however often the inbox is read again (2026-12-24);
// refused, it says why and is tried again only when asked.
it('closes a settled follow-up once, and again only when asked', () => {
  state.settle.mockReset();
  state.plan = null;
  const settled = () =>
    run({
      result: {
        items: [
          {
            key: 'r1|unregistered',
            kind: 'unregistered' as const,
            subject: 'r1',
            label: 'r1',
          },
        ],
        planId: null,
        notes: ['r1: register it by hand'],
        noteItems: ['r1|unregistered'],
        summary: '',
      },
    });
  state.review = { checks: [], unregistered: [], unmanaged: [] };
  const block = () => {
    // A new object each time, as each read of the inbox gives.
    state.inbox = { open: [settled()], handled: [] };
    return (
      <MemoryRouter>
        <DeviceSyncFollowUpBlock />
      </MemoryRouter>
    );
  };
  const { rerender } = render(block());
  expect(state.settle).toHaveBeenCalledTimes(1);
  state.settleError = new Error('Some of it is still to be settled');
  rerender(block());
  rerender(block());
  expect(state.settle).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Some of it is still to be settled',
  );
  fireEvent.click(screen.getByRole('button', { name: 'listFeedback.retry' }));
  expect(state.settle).toHaveBeenCalledTimes(2);
  // While that runs the last reason is gone, and it cannot be asked again.
  state.settleError = null;
  state.settlePending = true;
  rerender(block());
  const busy = screen.getByRole('button', { name: 'listFeedback.retry' });
  expect(busy).toBeDisabled();
  fireEvent.click(busy);
  expect(state.settle).toHaveBeenCalledTimes(2);
  state.settlePending = false;
});

it('says why a follow-up asked for again was not started', () => {
  state.askError = new Error('No model is set up');
  state.inbox = { open: [run()], handled: [] };
  render(
    <MemoryRouter>
      <DeviceSyncFollowUpBlock />
    </MemoryRouter>,
  );
  expect(screen.getByRole('alert')).toHaveTextContent('No model is set up');
  state.askError = null;
});
