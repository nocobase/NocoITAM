import {
  defaultInboxRegistry,
  infoCategory,
  InboxPage as PluginInboxPage,
  todayCategory,
  useInboxRenderers,
  type InboxRegistry,
} from '@nocobase/app-plugin-notification-in-app/client';
import { useMemo, type ReactElement } from 'react';
import { Navigate, useSearchParams } from 'react-router';

/**
 * 站内信 (2026-12-22, as NocoCRM's `pages/inbox.tsx`): the in-app
 * notification plugin's inbox page, opened from its bell in the header and
 * not in the menu. It is notifications alone: what the agents leave for the
 * reader to decide is 待决定 (`decisions.tsx`), so nothing fills the plugin's
 * 待处理 tab or its decisions group, and both are left out — the tab by the
 * wrapper (the first of the plugin's `inbox-views` tabs; the plugin has no
 * option for it, so recheck after a plugin update), the group by the
 * registry, which keeps the plugin's Today and Earlier and the renderers
 * registered (ITAM's notices', client/service-provider.ts). The plugin's own
 * route is off (`client/plugins.ts`) so this one can pass that registry.
 * An address of the AI 建议 tab this page had until then (`view=todo`, a
 * picked `review`) leads to 待决定.
 */
export default function InboxPage(): ReactElement {
  const renderers = useInboxRenderers();
  const registry = useMemo<InboxRegistry>(
    () => ({
      ...defaultInboxRegistry,
      renderers: [...renderers],
      categories: [todayCategory, infoCategory],
    }),
    [renderers],
  );
  const [params] = useSearchParams();
  if (params.get('view') === 'todo' || params.has('review')) {
    const review = params.get('review');
    return (
      <Navigate
        replace
        to={
          review
            ? `/decisions?entry=${encodeURIComponent(review)}`
            : '/decisions'
        }
      />
    );
  }
  return (
    <div className='h-full min-h-0 [&_[data-testid$=inbox-views]>:first-child]:hidden'>
      <PluginInboxPage registry={registry} />
    </div>
  );
}
