import type { ComponentType, MouseEvent, ReactElement } from 'react';

/**
 * The Agents plugin's pages (智能体, 技能, 模型服务, 用量) in ITAM's look
 * (2026-10-16, after NocoCRM's `withCrmStyle`). The plugin draws its own
 * copies of the shadcn primitives as the registry writes them — a table with
 * a bare header in a plain bordered box, cards drawn by a ring, settings
 * boxes without a ground. Wrapped in this, they take ITAM's look through the
 * `.itam-plugin-page` rules in client/styles.css: white cards with the faint
 * border and shadow, line tabs as a record page's, the usage chart in the
 * primary colour. The plugin is not changed; the wrapper is a
 * `display: contents` element, so the pages lay out exactly as before, and
 * their covering child pages render inside it, so they follow too.
 */
export function withItamStyle(Page: ComponentType): ComponentType {
  function ItamStyledPage(): ReactElement {
    return (
      <div className='itam-plugin-page contents' onClick={openAgentRow}>
        <Page />
      </div>
    );
  }
  return ItamStyledPage;
}

/**
 * A click anywhere on a row of the Agent page opens that agent, as a click on
 * a row does in ITAM's lists (2026-12-11). The plugin's row has no click of
 * its own and its list is not a replaceable part, so this clicks the row's
 * own way in: View for an agent the reader cannot edit, else the first item
 * of its ⋯ menu, Edit, with the menu hidden while it opens. To be proposed to
 * the plugin as `onClick={() => onEdit(agent)}` on the row; drop this then.
 */
function openAgentRow(event: MouseEvent<HTMLDivElement>): void {
  const target = event.target as HTMLElement;
  const row = target.closest<HTMLElement>('tr[data-testid^="agent-"]');
  if (!row || target.closest('button, a, input, [role="menu"]')) return;
  if (window.getSelection()?.toString()) return;
  const view = row.querySelector<HTMLElement>('[data-testid^="agent-view-"]');
  if (view) {
    view.click();
    return;
  }
  const trigger = row.querySelector<HTMLElement>(
    '[data-testid^="agent-actions-"]',
  );
  if (!trigger) return;
  document.body.classList.add('itam-opening-row');
  trigger.click();
  let frames = 0;
  const pick = (): void => {
    const edit = document.querySelector<HTMLElement>(
      '[role="menu"] [role="menuitem"]',
    );
    if (edit) edit.click();
    if (edit || ++frames > 30) {
      document.body.classList.remove('itam-opening-row');
      return;
    }
    requestAnimationFrame(pick);
  };
  requestAnimationFrame(pick);
}
