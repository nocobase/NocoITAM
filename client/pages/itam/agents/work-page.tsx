import { useTranslation } from '@nocobase/i18n/client';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';

import { Page, PageHeader } from '@/components/itam/page-header';
import { QueryState } from '@/components/itam/query-state';
import { RecordLink } from '@/components/itam/record-link';
import { StatusBadge } from '@/components/status-badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useAdviceRuns,
  useAgentRuns,
  useAgentsOverview,
  useSaveAgentSwitch,
  type AdviceStatus,
  type AgentName,
  type AgentOverview,
  type AgentRun,
  type RunCounts,
  type RunStatus,
  type WorkName,
} from '@/lib/itam/agents';
import { relativeTime } from '@/lib/itam/format';

import { ReceiptAgentCard } from '../settings/receipt-agent-card.js';
import { useCanSetUpAi, useWorkText, workState } from './lib.js';
import { StateTag, WorkSwitch } from './shared.js';
import { WorkSetupForm } from './work-setup.js';
import { failureText } from '@/lib/itam/failure-text';

/**
 * A work's page (`/agents/<slug>`, 2026-12-11, after NocoCRM's agent
 * pages; 智能体工作's tabs before): what it does and that it only suggests,
 * its switch beside its name; a Settings card with, for whoever may set up
 * the AI, the model it asks, the skills it follows and its instructions
 * (work-setup.tsx), and its triggers, each switched at once — 表单整理's
 * forms; then how it did over 7 or 30 days and its runs of the last 90 days
 * on records the reader may read, by status. 表单整理 keeps no runs: its page
 * shows how receiving by delivery document has done instead (设置 → 按送货单入库
 * until then). A person asking by hand is never switched off, but for
 * 入职建议 (2026-12-22), which runs only when asked.
 */
export function WorkPage({ work }: { readonly work: WorkName }): ReactElement {
  const overview = useAgentsOverview();
  const { name, description } = useWorkText(work);
  const [error, setError] = useState<Error | null>(null);
  const agent = overview.data?.find((item) => item.agent === work);
  return (
    <Page>
      <PageHeader
        back
        title={name}
        aside={agent ? <StateTag state={workState(agent)} /> : null}
        description={description}
        actions={agent ? <WorkSwitch agent={agent} onError={setError} /> : null}
      />
      {error ? (
        <p className='text-sm text-destructive'>{error.message}</p>
      ) : null}
      <QueryState query={overview}>
        {agent ? (
          <WorkBody agent={agent} name={name} />
        ) : (
          <Skeleton className='h-64 w-full rounded-xl' />
        )}
      </QueryState>
    </Page>
  );
}

function WorkBody({
  agent,
  name,
}: {
  readonly agent: AgentOverview;
  readonly name: string;
}): ReactElement {
  const { t } = useTranslation();
  const admin = useCanSetUpAi();
  const [days, setDays] = useState<7 | 30>(7);
  const forms = agent.agent === 'formCapture';
  const own = forms || agent.agent === 'onboardingAdvice';
  const counts = days === 7 ? agent.last7 : agent.last30;
  return (
    <div className='space-y-6'>
      <p className='text-sm text-muted-foreground'>
        {t(
          forms
            ? 'agentWork.formCapture.onlyFills'
            : own
              ? 'agentWork.onboardingAdvice.onlySuggests'
              : 'agentWork.onlySuggests',
          {
            name,
          },
        )}
      </p>
      <Card>
        <CardHeader>
          <CardTitle className='text-base'>
            {t('agentsPage.settings')}
          </CardTitle>
        </CardHeader>
        <CardContent className='grid gap-6 lg:grid-cols-2'>
          <div>
            {admin ? (
              <WorkSetupForm work={agent.agent} />
            ) : (
              <ReadOnlySetup agent={agent} />
            )}
          </div>
          <Triggers agent={agent} name={name} />
        </CardContent>
      </Card>
      {counts && agent.agent !== 'formCapture' ? (
        <>
          <section className='space-y-3'>
            <div className='flex items-center justify-between gap-3'>
              <h2 className='text-sm font-semibold'>
                {t('agentWork.howItDid')}
              </h2>
              <Tabs
                value={String(days)}
                onValueChange={(next) => setDays(next === '30' ? 30 : 7)}
              >
                <TabsList>
                  <TabsTrigger value='7'>{t('agentWork.last7')}</TabsTrigger>
                  <TabsTrigger value='30'>{t('agentWork.last30')}</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <Counts counts={counts} />
          </section>
          {agent.agent === 'onboardingAdvice' ? (
            <AdviceRuns />
          ) : (
            <Runs agent={agent.agent} />
          )}
        </>
      ) : null}
      {forms && admin ? (
        <section className='max-w-4xl'>
          <ReceiptAgentCard />
        </section>
      ) : null}
    </div>
  );
}

/** For a reader who may not set it up: the model and skills, as they are. */
function ReadOnlySetup({
  agent,
}: {
  readonly agent: AgentOverview;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm'>
      <dt className='text-muted-foreground'>{t('agentWork.model')}</dt>
      <dd className='font-mono text-xs leading-5'>
        {agent.model
          ? `${agent.model.modelService} · ${agent.model.model}`
          : t('agentWork.noModel')}
      </dd>
      <dt className='text-muted-foreground'>{t('agentWork.skill')}</dt>
      <dd className='font-mono text-xs leading-5'>
        {agent.skills.map((skill) => skill.name).join(', ') || '—'}
      </dd>
    </dl>
  );
}

/**
 * Its triggers, each switched at once for whoever may set up the AI (off
 * while the work is); 表单整理's are the forms it fills.
 */
function Triggers({
  agent,
  name,
}: {
  readonly agent: AgentOverview;
  readonly name: string;
}): ReactElement {
  const { t } = useTranslation();
  const admin = useCanSetUpAi();
  const save = useSaveAgentSwitch(agent.agent);
  const client = useQueryClient();
  const forms = agent.agent === 'formCapture';
  return (
    <div className='space-y-3 text-sm'>
      <div className='space-y-1'>
        <p className='font-medium'>
          {t(
            forms
              ? 'agentWork.formCapture.formsTitle'
              : agent.triggers.length
                ? 'agentsPage.triggers'
                : 'agentWork.whenItRuns',
          )}
        </p>
        <p className='text-xs text-muted-foreground'>
          {forms
            ? t('agentWork.formCapture.byHand')
            : t(`agentWork.${agent.agent}.byHand`, {
                defaultValue: t('agentWork.byHand', { name }),
              })}
        </p>
      </div>
      <ul className='divide-y'>
        {agent.triggers.map((trigger) => (
          <li
            key={trigger}
            className='flex items-start justify-between gap-4 py-2.5'
          >
            <span className='space-y-0.5'>
              <span className='block font-medium'>
                {t(`agentWork.${agent.agent}.triggers.${trigger}.title`)}
              </span>
              <span className='block text-xs text-muted-foreground'>
                {t(`agentWork.${agent.agent}.triggers.${trigger}.hint`)}
              </span>
            </span>
            <Switch
              aria-label={t(
                `agentWork.${agent.agent}.triggers.${trigger}.title`,
              )}
              checked={agent.switches.triggers[trigger] !== false}
              disabled={!admin || save.isPending || !agent.switches.enabled}
              onCheckedChange={(on) =>
                save.mutate(
                  { triggers: { [trigger]: on } },
                  {
                    onSuccess: () =>
                      void client.invalidateQueries({
                        queryKey: ['itam', 'itam/ai', 'status'],
                      }),
                  },
                )
              }
            />
          </li>
        ))}
      </ul>
      {failureText(save.error) ? (
        <p className='text-destructive'>{failureText(save.error)}</p>
      ) : null}
    </div>
  );
}

function Counts({ counts }: { readonly counts: RunCounts }): ReactElement {
  const { t } = useTranslation();
  const accepted = counts.accepted;
  const decided = (accepted ?? 0) + (counts.dismissed ?? 0);
  const items: readonly (readonly [string, number | string | undefined])[] = [
    ['runs', counts.runs],
    ['accepted', accepted],
    ['dismissed', counts.dismissed],
    ['waiting', counts.waiting],
    ['failed', counts.failed],
    [
      'acceptance',
      accepted === undefined
        ? undefined
        : decided
          ? `${Math.round((accepted / decided) * 100)}%`
          : '—',
    ],
  ];
  return (
    <div className='grid gap-4 sm:grid-cols-3 xl:grid-cols-6'>
      {items.map(([key, value]) =>
        value === undefined ? null : (
          <Card key={key} className='py-0'>
            <CardContent className='space-y-1 p-4'>
              <p className='text-xs text-muted-foreground'>
                {t(`agentWork.counts.${key}`)}
              </p>
              <p className='text-2xl font-semibold tabular-nums'>{value}</p>
            </CardContent>
          </Card>
        ),
      )}
    </div>
  );
}

const ADVICE_FILTERS: readonly (AdviceStatus | 'all')[] = [
  'all',
  'ready',
  'running',
  'failed',
];

/** 入职建议's runs (2026-12-22): the joiner each chose for, and what it said. */
function AdviceRuns(): ReactElement {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<AdviceStatus | 'all'>('all');
  const runs = useAdviceRuns(status === 'all' ? null : status);
  return (
    <section className='space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h2 className='text-sm font-semibold'>
          {t('agentWork.runs')}
          <span className='ml-2 text-xs font-normal text-muted-foreground'>
            {t('agentWork.onboardingAdvice.runsHint')}
          </span>
        </h2>
        <Tabs
          value={status}
          onValueChange={(next) => setStatus(next as AdviceStatus | 'all')}
        >
          <TabsList>
            {ADVICE_FILTERS.map((filter) => (
              <TabsTrigger key={filter} value={filter}>
                {t(
                  filter === 'ready'
                    ? 'agentWork.onboardingAdvice.ready'
                    : `agentWork.filters.${filter}`,
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <QueryState query={runs}>
        {runs.isLoading ? (
          <Skeleton className='h-24 w-full rounded-lg' />
        ) : !runs.data?.length ? (
          <p className='rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground'>
            {t('agentWork.noRuns')}
          </p>
        ) : (
          <ul className='divide-y rounded-lg border bg-card'>
            {runs.data.map((run) => (
              // ui-component-exception: a work's short run log, drawn as the other works' runs
              <li
                key={run.id}
                className='flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm'
              >
                <div className='min-w-0 flex-1 space-y-0.5'>
                  <RecordLink
                    to={`/people/${encodeURIComponent(run.personId)}`}
                    className='font-medium'
                  >
                    {run.personName ?? run.personId}
                  </RecordLink>
                  {run.status === 'ready' && run.summary ? (
                    <p className='truncate text-muted-foreground'>
                      {run.summary}
                    </p>
                  ) : null}
                </div>
                <StatusBadge
                  tone={
                    run.status === 'ready'
                      ? 'success'
                      : run.status === 'running'
                        ? 'info'
                        : 'warning'
                  }
                >
                  {t(
                    run.status === 'ready'
                      ? 'agentWork.onboardingAdvice.ready'
                      : `agentWork.status.${run.status}`,
                  )}
                </StatusBadge>
                <span className='w-20 text-right text-muted-foreground tabular-nums'>
                  {relativeTime(
                    run.createdAt,
                    i18n.language,
                    t('comments.justNow'),
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </section>
  );
}

const FILTERS: readonly (RunStatus | 'all')[] = [
  'all',
  'pending',
  'accepted',
  'dismissed',
  'running',
  'failed',
];

function Runs({ agent }: { readonly agent: AgentName }): ReactElement {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<RunStatus | 'all'>('all');
  const runs = useAgentRuns(agent, status === 'all' ? null : status);
  return (
    <section className='space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h2 className='text-sm font-semibold'>
          {t('agentWork.runs')}
          <span className='ml-2 text-xs font-normal text-muted-foreground'>
            {t('agentWork.runsHint')}
          </span>
        </h2>
        <Tabs
          value={status}
          onValueChange={(next) => setStatus(next as RunStatus | 'all')}
        >
          <TabsList>
            {FILTERS.map((filter) => (
              <TabsTrigger key={filter} value={filter}>
                {t(`agentWork.filters.${filter}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <QueryState query={runs}>
        {runs.isLoading ? (
          <Skeleton className='h-24 w-full rounded-lg' />
        ) : !runs.data?.length ? (
          <p className='rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground'>
            {t('agentWork.noRuns')}
          </p>
        ) : (
          <ul className='divide-y rounded-lg border bg-card'>
            {runs.data.map((run) => (
              <RunRow
                key={run.id}
                run={run}
                language={i18n.language}
                // Replaced by a review the approver redid in their words.
                redone={runs.data.some((other) => other.revisesId === run.id)}
              />
            ))}
          </ul>
        )}
      </QueryState>
    </section>
  );
}

function RunRow({
  run,
  language,
  redone,
}: {
  readonly run: AgentRun;
  readonly language: string;
  readonly redone: boolean;
}): ReactElement {
  const { t } = useTranslation();
  // MDM 跟进's runs are about a sync, settled on MDM 核对 (2026-10-17).
  const sync = run.agent === 'deviceSync';
  const to = sync
    ? '/device-sync'
    : `${run.subjectType === 'purchaseOrders' ? '/purchases' : '/disposals'}/${encodeURIComponent(run.subjectId)}`;
  return (
    <li className='flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm'>
      <div className='min-w-0 flex-1 space-y-0.5'>
        <RecordLink to={to} className='font-medium'>
          {sync ? t('deviceSyncRun.afterSync') : (run.title ?? run.subjectId)}
        </RecordLink>
        <p className='truncate text-muted-foreground'>
          {run.result
            ? run.agent === 'deviceSync'
              ? run.result.summary
              : `${t(`review.recommendation.${run.result.recommendation}`)} · ${run.result.summary}`
            : run.status === 'failed'
              ? t(`review.failed.${run.failure ?? 'failed'}`, {
                  defaultValue: t('review.failed.failed'),
                })
              : null}
        </p>
      </div>
      <span className='text-muted-foreground'>
        {t(`agentWork.startedBy.${run.trigger}`, { defaultValue: run.trigger })}
      </span>
      <StatusBadge
        tone={
          run.status === 'pending' || run.status === 'failed'
            ? 'warning'
            : run.status === 'accepted'
              ? 'success'
              : run.status === 'running'
                ? 'info'
                : 'neutral'
        }
      >
        {redone ? t('review.redone') : t(`agentWork.status.${run.status}`)}
      </StatusBadge>
      <span className='w-20 text-right text-muted-foreground tabular-nums'>
        {relativeTime(run.createdAt, language, t('comments.justNow'))}
      </span>
    </li>
  );
}
