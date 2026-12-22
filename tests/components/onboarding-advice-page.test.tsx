import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { WorkPage } from '../../client/pages/itam/agents/work-page.js';

// 入职建议 as a work of the Agents page (2026-12-22): run by hand only, its
// runs named by the joiner, and no acceptance, which is not kept.
const asked = vi.hoisted(() => [] as (string | null)[]);

vi.mock('@nocobase/i18n/client', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en-US' },
  }),
}));
vi.mock('@tanstack/react-query', async (original) => ({
  ...(await original<object>()),
  useQueryClient: () => ({}),
}));
vi.mock('../../client/components/itam/page-header.js', () => ({
  Page: ({ children }: { children: unknown }) => <div>{children as never}</div>,
  PageHeader: ({ title, aside }: { title: string; aside: unknown }) => (
    <h1>
      {title} {aside as never}
    </h1>
  ),
}));
vi.mock('../../client/components/itam/record-link.js', () => ({
  RecordLink: ({ to, children }: { to: string; children: unknown }) => (
    <a href={to}>{children as never}</a>
  ),
}));
vi.mock('../../client/pages/itam/agents/lib.js', async (original) => ({
  ...(await original<object>()),
  useCanSetUpAi: () => false,
}));
vi.mock('../../client/lib/itam/agents.js', async (original) => ({
  ...(await original<object>()),
  useSaveAgentSwitch: () => ({ mutate: vi.fn(), isPending: false }),
  useAgentsOverview: () => ({
    data: [
      {
        agent: 'onboardingAdvice',
        model: null,
        skills: [],
        triggers: [],
        switches: { enabled: true, triggers: {} },
        working: 0,
        last7: { runs: 4, failed: 1 },
        last30: { runs: 9, failed: 2 },
        lastRunAt: null,
      },
    ],
  }),
  useAdviceRuns: (status: string | null) => {
    asked.push(status);
    return {
      data: [
        {
          id: 'r1',
          personId: 'p1',
          personName: 'Sun Hao',
          status: 'ready',
          summary: 'One laptop chosen.',
          createdAt: new Date().toISOString(),
        },
      ],
    };
  },
}));

it('shows joiner advice as run by hand, with its runs and no acceptance', () => {
  render(<WorkPage work='onboardingAdvice' />, { wrapper: MemoryRouter });
  expect(screen.getByText('agentsPage.manualOnly')).toBeVisible();
  expect(
    screen.getByText('agentWork.onboardingAdvice.onlySuggests'),
  ).toBeVisible();
  expect(screen.getByText('agentWork.whenItRuns')).toBeVisible();
  expect(screen.getByText('agentWork.counts.runs')).toBeVisible();
  expect(screen.getByText('agentWork.counts.failed')).toBeVisible();
  expect(screen.queryByText('agentWork.counts.acceptance')).toBeNull();
  expect(screen.getByRole('link', { name: 'Sun Hao' })).toHaveAttribute(
    'href',
    '/people/p1',
  );
  expect(screen.getByText('One laptop chosen.')).toBeVisible();
  fireEvent.click(
    screen.getByRole('tab', { name: 'agentWork.filters.failed' }),
  );
  expect(asked.at(-1)).toBe('failed');
});
