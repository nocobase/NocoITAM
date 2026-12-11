import { useApiClient } from '@nocobase/app-client';
import {
  agentsQueryClient,
  chatKeys,
  useChatController,
} from '@nocobase/app-plugin-agents/client/chat';
import { chatPath } from '@nocobase/app-plugin-agents/shared/conversations';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useMemo, type ReactElement } from 'react';
import { useHref } from 'react-router';

import { useOpenRecord } from './record-drawer.js';

/**
 * What a conversation is tied to, on ITAM (2026-12-11). The server registers
 * each record kind of a message's page context as a link kind as well
 * (`registerLinkKinds`, `itam-agents/context.ts`), and the plugin lists a
 * conversation's links in its details.
 *
 * A conversation started from a record's page (its ask box, a suggested
 * question, 问问资产管家, a record pinned in the panel) is tied to the
 * records its first message names: the plugin's submissions say when one is
 * created and what it was sent with. The plugin gives a section the kind's
 * key as its heading and opens a link by loading its address; its options
 * for either are not exported (Agents 2.0.0-beta.29), so ITAM names the
 * sections from its own strings and opens the records in its drawer.
 */
const LINK_LABELS: Readonly<Record<string, string>> = {
  devices: 'references.devices',
  stockItems: 'references.stockItems',
  entitlements: 'references.entitlements',
  purchaseOrders: 'references.purchaseOrders',
  auditTasks: 'references.auditTasks',
  disposals: 'references.disposals',
  repairs: 'references.repairs',
  people: 'references.people',
  models: 'references.models',
  softwareProducts: 'references.softwareProducts',
  categories: 'navigation.categories',
  manufacturers: 'navigation.manufacturers',
  vendors: 'navigation.vendors',
  locations: 'navigation.locations',
  departments: 'navigation.departments',
};

/** Ties a new conversation to the ITAM records its first message names. */
function useLinkNewConversations(): void {
  const controller = useChatController();
  const api = useApiClient();
  useEffect(
    () =>
      controller.submissions.onUpdated((detail, record, created) => {
        if (!created) return;
        const targets = (record.context?.items ?? []).filter(
          (item) => item.kind in LINK_LABELS,
        );
        if (!targets.length) return;
        void Promise.allSettled(
          targets.map((item) =>
            api.request({
              path: chatPath('links', detail.id),
              method: 'POST',
              json: { kind: item.kind, targetId: item.id },
            }),
          ),
        ).then(() =>
          agentsQueryClient().invalidateQueries({
            queryKey: chatKeys.conversation(detail.id),
            exact: true,
          }),
        );
      }),
    [controller, api],
  );
}

/** Opens a linked record in the record drawer rather than reloading the application on its page. */
function useOpenLinksInDrawer(): void {
  const openRecord = useOpenRecord();
  const base = useHref('/').replace(/\/+$/, '');
  useEffect(() => {
    function onClick(event: MouseEvent): void {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor = (event.target as Element | null)?.closest?.(
        '[data-association-kind] a[href]',
      );
      const href = anchor?.getAttribute('href');
      if (!href?.startsWith(`${base}/`)) return;
      event.preventDefault();
      openRecord(href.slice(base.length));
    }
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [base, openRecord]);
}

/**
 * Inside the record drawer's provider (app-layout.tsx), so a linked record
 * opens over the page the reader is on.
 */
export function ConversationRecordLinks(): ReactElement {
  const { t } = useTranslation();
  useLinkNewConversations();
  useOpenLinksInDrawer();
  const css = useMemo(
    () =>
      [
        '[data-association-kind]>h3{font-size:0}',
        '[data-association-kind]>h3>*,[data-association-kind]>h3::before{font-size:var(--text-sm)}',
        ...Object.entries(LINK_LABELS).map(
          ([kind, key]) =>
            `[data-association-kind=${kind}]>h3::before{content:${JSON.stringify(t(key))}}`,
        ),
      ].join('\n'),
    [t],
  );
  return <style>{css}</style>;
}
