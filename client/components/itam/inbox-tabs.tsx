import {
  categoriesOfRegistry,
  inboxFilterParams,
  readInboxFilter,
  useInboxUnreadCount,
  type InboxRegistry,
  type InboxView,
} from '@nocobase/app-plugin-notification-in-app/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Bell, Sparkles } from 'lucide-react';
import type { ReactElement } from 'react';
import { useSearchParams } from 'react-router';

import { cn } from '@/lib/utils';

/**
 * The inbox's two views as tabs over its list, in place of the in-app
 * plugin's rail (template 2.0, after NocoCRM's `inbox-tabs.tsx`; ITAM's copy
 * of the inbox block drew the same tabs before): AI 建议 (the plugin's To do)
 * first, then 通知 (its All), drawn as a record page's tabs are, each with
 * its count in muted figures — the suggestions waiting on the reader and the
 * unread notifications. Named by the plugin's own view keys, which ITAM's
 * locale files override (`overrides` in `client/locales/<L>.ts`). Picking a
 * tab sets the address as the rail does: the view, no kind or category,
 * nothing selected, 通知 as `view=all`, since the page opens on the
 * suggestions without one (`client/pages/itam/inbox.tsx`, which hides the
 * rail and the list's kind filter and passes these as the list's footer).
 */
export function ItamInboxTabs({
  registry,
  waiting,
}: {
  readonly registry: InboxRegistry;
  /** The suggestions waiting on the reader. */
  readonly waiting: number;
}): ReactElement {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const categories = categoriesOfRegistry(registry);
  const { view } = readInboxFilter(params, categories);
  const unread = useInboxUnreadCount().data ?? 0;
  const open = (next: InboxView): void => {
    const current = new URLSearchParams(params);
    current.delete('item');
    const nextParams = inboxFilterParams(
      current,
      { view: next, kind: 'all', category: null },
      categories,
    );
    if (next === 'all') nextParams.set('view', 'all');
    setParams(nextParams);
  };
  const tabs = [
    {
      view: 'todo',
      label: t('inbox.views.todo'),
      icon: Sparkles,
      count: waiting,
    },
    { view: 'all', label: t('inbox.views.all'), icon: Bell, count: unread },
  ] as const;
  return (
    <div
      data-itam-inbox-tabs=''
      role='tablist'
      className='flex w-full min-w-0 shrink-0 gap-x-5 border-b border-border px-6'
    >
      {tabs.map((tab) => {
        const selected = (view === 'todo') === (tab.view === 'todo');
        const Icon = tab.icon;
        return (
          <button
            key={tab.view}
            type='button'
            role='tab'
            aria-selected={selected}
            onClick={() => open(tab.view)}
            className={cn(
              '-mb-px flex h-11 items-center gap-1.5 border-b-2 text-sm font-medium transition-colors outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset',
              selected
                ? 'border-primary text-primary'
                : 'border-transparent text-foreground hover:text-primary',
            )}
          >
            <Icon className='size-4' />
            {tab.label}
            {tab.count > 0 ? (
              <span className='text-xs text-muted-foreground tabular-nums'>
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
