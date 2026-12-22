import {
  useChatAgents,
  useChatPanel,
} from '@nocobase/app-plugin-agents/client/chat';
import { useTranslation } from '@nocobase/i18n/client';
import { BrainCircuit, Clock3, ScrollText, Sparkles } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { Link, useLocation } from 'react-router';

import { FadingText } from '#components/long-text';
import { Page, PageHeader } from '@/components/itam/page-header';
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAiStatus } from '@/lib/itam/ai';
import { useAgentsOverview, type AgentOverview } from '@/lib/itam/agents';
import { relativeTime } from '@/lib/itam/format';

import GuidancePage from '../guidance.js';
import { AssistantPage } from './assistant-page.js';
import {
  SLUGS,
  useCanSetUpAi,
  useWorkText,
  workOfSlug,
  workState,
} from './lib.js';
import { AssistantControls, StateTag, WorkSwitch } from './shared.js';
import { WorkPage } from './work-page.js';

/**
 * Agents (`/agents`, 2026-12-11, after NocoCRM's Agents page): every AI of
 * ITAM on one page, a card each, the same size — under 对话, Asset Steward;
 * under 后台工作, the work agents, 入职建议 and 表单整理 — whether each runs, how it
 * did over the last 30 days and when it last ran. A card opens its page
 * (`/agents/<slug>`), where it is set up and its runs are listed; the
 * business notes open at `/agents/guidance`. It took the place of 智能体工作
 * (`/agent-work`), 业务说明 (`/ai-guidance`) and 设置 → 按送货单入库. The
 * child route draws nothing (`tab.tsx`): this page reads the address.
 */
export default function AgentsPage(): ReactElement {
  const { pathname } = useLocation();
  const admin = useCanSetUpAi();
  const slug = /\/agents\/([^/]+)/u.exec(pathname)?.[1];
  if (slug === SLUGS.assistant) return <AssistantPage />;
  // The business notes are a setting: whoever may change the settings.
  if (slug === SLUGS.guidance && admin) return <GuidancePage back />;
  const work = slug ? workOfSlug(slug) : undefined;
  if (work) return <WorkPage work={work} />;
  return <Overview />;
}

const FRAME = 'border border-border shadow-xs ring-0';
const CARD = `${FRAME} relative h-full transition-colors hover:border-primary/40 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring`;
// Both groups' cards in the same columns, Asset Steward's as wide as one.
const GRID = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3';
// A card's name opens its page, the whole card answering a click.
const OPENS =
  'min-w-0 truncate after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none';

function Overview(): ReactElement {
  const { t } = useTranslation();
  const overview = useAgentsOverview();
  const status = useAiStatus();
  const admin = useCanSetUpAi();
  return (
    <Page>
      <PageHeader
        title={t('agentsPage.title')}
        description={t('agentsPage.description')}
        actions={
          admin ? (
            <Button
              variant='outline'
              render={<Link to={`/agents/${SLUGS.guidance}`} />}
              nativeButton={false}
            >
              <ScrollText aria-hidden />
              {t('guidance.title')}
            </Button>
          ) : null
        }
      />
      {status.data && !status.data.available ? <NoModelBanner /> : null}
      <section className='space-y-3'>
        <h2 className='text-sm font-medium text-muted-foreground'>
          {t('agentsPage.chatTitle')}
        </h2>
        <div className={GRID}>
          <AssistantCard />
        </div>
      </section>
      <section className='space-y-3'>
        <h2 className='text-sm font-medium text-muted-foreground'>
          {t('agentsPage.workTitle')}
        </h2>
        {overview.isLoading ? (
          <Skeleton className='h-40 w-full rounded-xl' />
        ) : overview.error ? (
          <p className='text-sm text-destructive'>{overview.error.message}</p>
        ) : (
          <div className={GRID}>
            {(overview.data ?? []).map((agent) => (
              <WorkCard key={agent.agent} agent={agent} />
            ))}
          </div>
        )}
      </section>
    </Page>
  );
}

/**
 * Over the cards while no model answers: one banner for every agent, whose
 * cards keep their switches; whoever may set up the AI is led to the model
 * services.
 */
function NoModelBanner(): ReactElement {
  const { t } = useTranslation();
  const admin = useCanSetUpAi();
  return (
    <Alert className='border-(--status-warning)/25 bg-(--status-warning-background) *:[svg]:text-(--status-warning)'>
      <BrainCircuit />
      <AlertTitle>{t('agentsPage.noModel')}</AlertTitle>
      <AlertDescription>{t('agentsPage.noModelHint')}</AlertDescription>
      {admin ? (
        <AlertAction>
          <Button
            variant='outline'
            render={<Link to='/settings/models' />}
            nativeButton={false}
          >
            {t('agentsPage.configureModels')}
          </Button>
        </AlertAction>
      ) : null}
    </Alert>
  );
}

/**
 * Asset Steward: its name and what it does, its switch and tag, and the
 * models its conversations may answer with, the default named. It offers no
 * conversation: the header's button and the ask box do.
 */
function AssistantCard(): ReactElement {
  const { t } = useTranslation();
  const [error, setError] = useState<Error | null>(null);
  const admin = useCanSetUpAi();
  const agents = useChatAgents(useChatPanel().available);
  const offered = (agents.data ?? []).filter(
    (agent) => agent.mode === 'online',
  );
  const start = offered.find((agent) => agent.isSystemDefault) ?? offered[0];
  return (
    <Card className={CARD}>
      <CardHeader>
        <CardTitle className='flex items-center gap-2 text-base'>
          <span className='grid size-6 shrink-0 place-items-center rounded-full bg-muted'>
            <Sparkles className='size-3.5' aria-hidden />
          </span>
          <Link to={`/agents/${SLUGS.assistant}`} className={OPENS}>
            {t('ai.assistantName')}
          </Link>
          <span className='relative z-10 ml-auto flex min-w-0 items-center gap-2'>
            <AssistantControls onError={setError} />
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className='flex h-full flex-col gap-3 text-sm'>
        <FadingText lines={2} className='text-muted-foreground'>
          {t('ai.assistantDescription')}
        </FadingText>
        {error ? (
          <p className='relative z-10 text-destructive'>{error.message}</p>
        ) : null}
        {admin && start ? (
          <div className='mt-auto border-t border-border pt-3 text-xs text-muted-foreground'>
            {t('agentsPage.modelsSummary', {
              count: offered.length,
              model: start.name,
            })}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/**
 * A work: its name, the runs at work now, its switch and tag; what it does;
 * its runs and acceptance over the last 30 days and when it last ran, on one
 * line — 表单整理, keeping no runs, names the forms it fills instead.
 */
function WorkCard({ agent }: { readonly agent: AgentOverview }): ReactElement {
  const { t, i18n } = useTranslation();
  const { name, description } = useWorkText(agent.agent);
  const [error, setError] = useState<Error | null>(null);
  const month = agent.last30;
  const accepted = month?.accepted;
  const decided = (accepted ?? 0) + (month?.dismissed ?? 0);
  return (
    <Card className={CARD}>
      <CardHeader>
        <CardTitle className='flex items-center gap-2 text-base'>
          <Link to={`/agents/${SLUGS[agent.agent]}`} className={OPENS}>
            {name}
          </Link>
          {agent.working > 0 ? (
            <span
              className='inline-flex items-center gap-1 text-xs font-normal text-primary tabular-nums'
              title={t('agentsPage.running', { count: agent.working })}
            >
              <span className='size-1.5 animate-pulse rounded-full bg-primary' />
              {agent.working}
            </span>
          ) : null}
          <span className='relative z-10 ml-auto flex shrink-0 items-center gap-2'>
            <WorkSwitch agent={agent} onError={setError} />
            <StateTag state={workState(agent)} />
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className='flex h-full flex-col gap-3 text-sm'>
        <FadingText lines={2} className='text-muted-foreground'>
          {description}
        </FadingText>
        {error ? (
          <p className='relative z-10 text-destructive'>{error.message}</p>
        ) : null}
        {month ? (
          <div className='mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground'>
            <span className='flex flex-wrap items-center gap-x-2 gap-y-1'>
              <span>{t('agentWork.last30')}</span>
              <span aria-hidden className='h-3 w-px bg-border' />
              <span className='whitespace-nowrap'>
                {t('agentsPage.runs')}{' '}
                <span className='font-medium text-foreground tabular-nums'>
                  {month.runs}
                </span>
              </span>
              {accepted !== undefined ? (
                <span className='whitespace-nowrap'>
                  {t('agentWork.counts.acceptance')}{' '}
                  <span className='font-medium text-foreground tabular-nums'>
                    {decided
                      ? `${Math.round((accepted / decided) * 100)}%`
                      : '—'}
                  </span>
                </span>
              ) : null}
            </span>
            <span
              className='flex items-center gap-1 whitespace-nowrap'
              title={
                agent.lastRunAt
                  ? t('agentsPage.lastRun', {
                      time: relativeTime(
                        agent.lastRunAt,
                        i18n.language,
                        t('comments.justNow'),
                      ),
                    })
                  : undefined
              }
            >
              <Clock3 className='size-3 shrink-0' aria-hidden />
              {agent.lastRunAt
                ? relativeTime(
                    agent.lastRunAt,
                    i18n.language,
                    t('comments.justNow'),
                  )
                : t('agentsPage.neverRun')}
            </span>
          </div>
        ) : (
          <div className='mt-auto border-t border-border pt-3 text-xs text-muted-foreground'>
            {t('agentsPage.formsWhere')}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
