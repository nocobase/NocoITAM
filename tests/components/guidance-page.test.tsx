import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import GuidancePage from '../../client/pages/itam/guidance.js';

// 业务指导 (系统设置 → AI since 2026-12-22): read laid out, edited as
// Markdown, and put back to the shipped text after asking.
const state = vi.hoisted(() => ({
  notes: '',
  canEdit: true,
  fail: false,
  saves: [] as { businessNotes: string; assistantDock: boolean }[],
}));
const SHIPPED = '## Shipped rules';

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../client/pages/itam/agents/lib.js', () => ({
  useCanSetUpAi: () => state.canEdit,
}));
vi.mock('../../client/lib/itam/api.js', async (original) => {
  const { useQuery } = await import('@tanstack/react-query');
  const request = async ({
    path,
    json,
  }: {
    path: string;
    json?: (typeof state.saves)[number];
  }) => {
    if (json) {
      if (state.fail) throw new Error('Not saved');
      state.saves.push(json);
      state.notes = json.businessNotes;
      return { data: json };
    }
    if (path.endsWith('defaultGuidance'))
      return { data: { guidance: SHIPPED } };
    return {
      data: { ai: { businessNotes: state.notes, assistantDock: true } },
    };
  };
  return {
    ...(await original<object>()),
    useApi: () => ({ request }),
    useItamSettings: () =>
      useQuery({
        queryKey: ['itam', 'settings'],
        queryFn: async () => (await request({ path: 'itam/settings' })).data,
      }),
    useDefaultGuidance: (enabled: boolean) =>
      useQuery({
        queryKey: ['itam', 'settings', 'defaultGuidance'],
        queryFn: async () => SHIPPED,
        enabled,
      }),
  };
});

beforeEach(() => {
  Object.assign(state, {
    notes: '## Our rules',
    canEdit: true,
    fail: false,
    saves: [],
  });
});

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GuidancePage />
    </QueryClientProvider>,
  );
const button = (name: string) => screen.getByRole('button', { name });

it('reads laid out, and saves what is written with the other AI settings', async () => {
  const user = userEvent.setup();
  open();
  expect(
    await screen.findByRole('heading', { name: 'Our rules' }),
  ).toBeTruthy();
  expect(screen.queryByRole('textbox')).toBeNull();

  // Cancelled, nothing changes.
  await user.click(button('actions.edit'));
  await user.type(screen.getByRole('textbox'), ' dropped');
  await user.click(button('actions.cancel'));
  expect(screen.getByRole('heading', { name: 'Our rules' })).toBeTruthy();
  expect(state.saves).toHaveLength(0);

  // Refused, what was typed stays; saved then, it reads laid out.
  await user.click(button('actions.edit'));
  await user.type(screen.getByRole('textbox'), ' now');
  state.fail = true;
  await user.click(button('guidance.save'));
  expect((await screen.findByRole('alert')).textContent).toBe('Not saved');
  expect(screen.getByRole('textbox')).toHaveProperty(
    'value',
    '## Our rules now',
  );
  state.fail = false;
  await user.click(button('guidance.save'));
  expect(
    await screen.findByRole('heading', { name: 'Our rules now' }),
  ).toBeTruthy();
  expect(state.saves).toEqual([
    { businessNotes: '## Our rules now', assistantDock: true },
  ]);
});

it('restores the shipped guidance after asking, and offers it no more', async () => {
  const user = userEvent.setup();
  open();
  await screen.findByRole('heading', { name: 'Our rules' });
  await waitFor(() =>
    expect(button('guidance.restore')).toHaveProperty('disabled', false),
  );
  await user.click(button('guidance.restore'));
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'actions.cancel',
    }),
  );
  expect(state.saves).toHaveLength(0);
  await user.click(button('guidance.restore'));
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'guidance.restore',
    }),
  );
  await waitFor(() => expect(state.saves.at(-1)?.businessNotes).toBe(SHIPPED));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.getByRole('heading', { name: 'Shipped rules' })).toBeTruthy();
  expect(button('guidance.restore')).toHaveProperty('disabled', true);
});

it('says when there is none, and only reads for whoever may not change it', async () => {
  state.notes = '';
  state.canEdit = false;
  open();
  expect(await screen.findByText('guidance.empty')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});
