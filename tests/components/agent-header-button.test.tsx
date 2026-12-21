import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { AgentHeaderButton } from '../../client/components/itam/agent-header-button.js';

const state = vi.hoisted(() => ({
  assistant: undefined as boolean | undefined,
}));
vi.mock('@nocobase/app-plugin-agents/client', () => ({
  AgentHeaderButton: () => <button type='button'>chat</button>,
}));
vi.mock('../../client/lib/itam/ai.js', () => ({
  useAiStatus: () => ({ data: { assistant: state.assistant } }),
}));

beforeEach(() => {
  state.assistant = undefined;
});

it("shows the Agents plugin's own button", () => {
  state.assistant = true;
  render(<AgentHeaderButton />);
  expect(screen.getByRole('button', { name: 'chat' })).toBeTruthy();
});

it('hides it while Asset Steward is switched off', () => {
  state.assistant = false;
  render(<AgentHeaderButton />);
  expect(screen.queryByRole('button')).toBeNull();
});
