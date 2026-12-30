import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { Activity } from 'react';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';

import AssistantDock from '../../client/components/itam/ai/assistant-dock.js';
import { AssistantDock as AssistantDockSlot } from '../../client/components/itam/ai/assistant-dock-slot.js';

const state = vi.hoisted(() => ({
  panelOpen: false,
  record: undefined as { kind: string; id: string; label: string } | undefined,
  dock: true as boolean | undefined,
  ready: true,
  ask: vi.fn(() => Promise.resolve()),
  toast: vi.fn(),
  demo: false,
  mobile: false,
  openChat: vi.fn(),
  statusReads: 0,
}));
vi.mock('@nocobase/app-plugin-demo-mode/client', () => ({
  useDemoMode: () => state.demo,
}));
vi.mock('@nocobase/app-client', () => ({
  useOverlayBackDismiss: () => ({}),
  useToaster: () => ({ show: state.toast }),
}));
vi.mock('@nocobase/app-plugin-agents/client/chat', () => ({
  useChatPanel: () => ({
    open: state.panelOpen,
    clearPinned: vi.fn(),
    openChat: state.openChat,
  }),
  useChatSources: () => ({ items: state.record ? [state.record] : [] }),
}));
vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { name?: string }) =>
      options?.name ? `${key}:${options.name}` : key,
  }),
}));
vi.mock('#hooks/use-mobile', () => ({ useIsMobile: () => state.mobile }));
// The slot reads the screen's width itself, on its first render.
Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: (query: string) => ({
    matches: state.mobile && query.includes('max-width'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }),
});
vi.mock('../../client/lib/itam/api.js', () => ({
  useItamSettings: () => ({ data: { ai: { assistantDock: state.dock } } }),
}));
// Asset Steward switched on (the Agents page, 2026-12-11).
vi.mock('../../client/lib/itam/ai.js', () => ({
  useAiStatus: () => {
    state.statusReads += 1;
    return { data: { available: true, assistant: true } };
  },
}));
vi.mock('../../client/lib/itam/ask.js', () => ({
  useAgentReadiness: () =>
    state.demo
      ? {
          state: 'unavailable',
          agent: { id: 'chat-1', mode: 'online' },
          reason: 'demo',
        }
      : state.ready
        ? { state: 'ready', agent: { id: 'chat-1', mode: 'online' } }
        : { state: 'unavailable', agent: null, reason: 'ai.unavailable' },
  useAskAgents: () => ({
    agents: [],
    agent: undefined,
    select: vi.fn(),
    reset: vi.fn(),
  }),
  useAskAgent: () => state.ask,
  useAskFiles: () => ({
    files: [],
    uploading: false,
    ready: [],
    upload: vi.fn(),
    remove: vi.fn(),
    clear: vi.fn(),
    restore: vi.fn(),
  }),
}));

beforeEach(() => {
  state.panelOpen = false;
  state.record = undefined;
  state.dock = true;
  state.ready = true;
  state.ask.mockReset();
  state.ask.mockImplementation(() => Promise.resolve());
  state.toast.mockClear();
  state.demo = false;
  state.mobile = false;
  state.openChat.mockClear();
  state.statusReads = 0;
});

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AssistantDock />
    </MemoryRouter>,
  );

// The ask box at the bottom of pages, after NocoCRM's dock.
it('loads on a page it is shown on', async () => {
  render(
    <MemoryRouter initialEntries={['/devices']}>
      <AssistantDockSlot />
    </MemoryRouter>,
  );
  expect(
    await screen.findByRole('textbox', { name: 'ai.dock.placeholder' }),
  ).toBeTruthy();
});

it('asks about the page, with the page suggesting questions', () => {
  at('/devices');
  const box = screen.getByRole('textbox', { name: 'ai.dock.placeholder' });
  fireEvent.focus(box);
  fireEvent.click(
    screen.getByRole('button', { name: /ai.dock.q.devices.idle/ }),
  );
  expect(state.ask).toHaveBeenCalledWith(
    expect.objectContaining({ text: 'ai.dock.q.devices.idle', items: [] }),
  );
});

it('asks about the record the page offers', () => {
  state.record = { kind: 'devices', id: 'd1', label: 'DE-000004' };
  at('/devices/d1');
  const box = screen.getByRole('textbox', {
    name: 'ai.dock.placeholder',
  });
  fireEvent.change(box, { target: { value: 'Is it under warranty?' } });
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(state.ask).toHaveBeenCalledWith(
    expect.objectContaining({
      text: 'Is it under warranty?',
      items: [state.record],
    }),
  );
});

it('stays away where it would cover the page, and when switched off', () => {
  // Decided before the dock mounts: those pages neither load it nor ask for
  // the assistant's status (2026-12-18).
  for (const path of ['/', '/settings/itam', '/agent-chat/c1']) {
    const { container, unmount } = render(
      <MemoryRouter initialEntries={[path]}>
        <AssistantDockSlot />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
    unmount();
  }
  expect(state.statusReads).toBe(0);
  state.dock = false;
  const { container } = at('/devices');
  expect(container.querySelector('textarea')).toBeNull();
});

/**
 * Leaving for a page without the dock and coming back keeps what was typed
 * (2026-12-18): the dock stays mounted, hidden, rather than being dropped
 * and loaded again empty.
 */
it('keeps the draft across a page without the dock', async () => {
  let navigate: NavigateFunction = () => undefined;
  function Navigator() {
    navigate = useNavigate();
    return null;
  }
  render(
    <MemoryRouter initialEntries={['/devices']}>
      <Navigator />
      <AssistantDockSlot />
    </MemoryRouter>,
  );
  const box = await screen.findByRole('textbox', {
    name: 'ai.dock.placeholder',
  });
  fireEvent.change(box, { target: { value: 'Which laptops are idle?' } });
  expect(document.documentElement.dataset.askDock).toBe('');

  await act(() => navigate('/'));
  expect(
    screen.queryByRole('textbox', { name: 'ai.dock.placeholder' }),
  ).toBeNull();
  // Hidden, it keeps no room at the foot of the page.
  expect(document.documentElement.dataset.askDock).toBeUndefined();

  await act(() => navigate('/devices'));
  expect(
    screen.getByRole('textbox', { name: 'ai.dock.placeholder' }),
  ).toHaveValue('Which laptops are idle?');
});

// What keeps the hidden dock's queries quiet: a hidden `Activity` runs no
// effects, so its queries are not observed and a refresh leaves them be.
it('does not refetch a query under a hidden Activity', async () => {
  const client = new QueryClient();
  let reads = 0;
  function Reader() {
    useQuery({
      queryKey: ['itam', 'probe'],
      queryFn: () => {
        reads += 1;
        return reads;
      },
    });
    return null;
  }
  const view = (mode: 'visible' | 'hidden') => (
    <QueryClientProvider client={client}>
      <Activity mode={mode}>
        <Reader />
      </Activity>
    </QueryClientProvider>
  );
  const { rerender } = render(view('visible'));
  await waitFor(() => expect(reads).toBe(1));
  rerender(view('hidden'));
  await act(() => client.invalidateQueries({ queryKey: ['itam'] }));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(reads).toBe(1);
  rerender(view('visible'));
  await waitFor(() => expect(reads).toBe(2));
});

// The header's ✨ button opens the assistant on a phone; the round button
// the dock was there sat over the page's corner (2026-11-03, as NocoCRM's).
it('shows nothing on a phone', () => {
  state.mobile = true;
  const { container } = render(
    <MemoryRouter initialEntries={['/devices']}>
      <AssistantDockSlot />
    </MemoryRouter>,
  );
  expect(container).toBeEmptyDOMElement();
  expect(state.statusReads).toBe(0);
  expect(document.documentElement.dataset.askDock).toBeUndefined();
});

it('says why it cannot answer, and takes no input', () => {
  state.ready = false;
  at('/devices');
  const box = screen.getByRole('textbox', { name: 'ai.unavailable' });
  expect(box).toBeDisabled();
  // One line shows the short form; the reason is its name and its tooltip.
  expect(box).toHaveAttribute('placeholder', 'ai.dock.unavailable');
});

it('closes once a question is sent, its suggestions not coming back', () => {
  at('/devices');
  const box = screen.getByRole('textbox', { name: 'ai.dock.placeholder' });
  fireEvent.focus(box);
  expect(screen.getByRole('list')).toBeTruthy();
  fireEvent.change(box, { target: { value: 'Which are idle?' } });
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(state.ask).toHaveBeenCalled();
  expect(screen.queryByRole('list')).toBeNull();
});

it('gets focus back, still one line, when the panel closes', () => {
  const { rerender } = at('/devices');
  state.panelOpen = true;
  rerender(
    <MemoryRouter initialEntries={['/devices']}>
      <AssistantDock />
    </MemoryRouter>,
  );
  state.panelOpen = false;
  rerender(
    <MemoryRouter initialEntries={['/devices']}>
      <AssistantDock />
    </MemoryRouter>,
  );
  const box = screen.getByRole('textbox', { name: 'ai.dock.placeholder' });
  expect(box).toHaveFocus();
  // Not opened by itself: no suggestions until pressed.
  expect(screen.queryByRole('list')).toBeNull();
  fireEvent.pointerDown(box);
  expect(screen.getByRole('list')).toBeTruthy();
});

// A refused send (Demo Mode refuses every write, 2026-10-25) used to leave
// the question in the box, open, without a word.
it('says why a question was not sent, and gives it back', async () => {
  state.ask.mockImplementation(() =>
    Promise.reject(new Error('This is a demo. Changes cannot be saved.')),
  );
  at('/devices');
  const box = screen.getByRole('textbox', { name: 'ai.dock.placeholder' });
  fireEvent.change(box, { target: { value: 'hi' } });
  fireEvent.keyDown(box, { key: 'Enter' });
  await waitFor(() =>
    expect(state.toast).toHaveBeenCalledWith({
      type: 'error',
      title: 'ai.askFailed',
      description: 'This is a demo. Changes cannot be saved.',
    }),
  );
  expect(box).toHaveValue('hi');
});

// A Demo Mode deployment cannot start a conversation, yet asking from a page
// still opens the panel, the question in its composer (2026-10-25).
it('opens the panel on the question in Demo Mode, sending nothing', () => {
  state.demo = true;
  state.record = { kind: 'devices', id: 'd1', label: 'DE-000004' };
  at('/devices/d1');
  const box = screen.getByRole('textbox', { name: 'ai.dock.placeholder' });
  expect(box).toBeEnabled();
  fireEvent.change(box, { target: { value: 'Is it under warranty?' } });
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(state.ask).not.toHaveBeenCalled();
  expect(state.openChat).toHaveBeenCalledWith(
    expect.objectContaining({
      conversationId: null,
      draft: 'Is it under warranty?',
    }),
  );
  expect(state.openChat).toHaveBeenCalledWith({ pin: state.record });
  expect(box).toHaveValue('');
});
