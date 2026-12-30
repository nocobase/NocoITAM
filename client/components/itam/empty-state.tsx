import { ListEmpty, type ListPlaceholderDensity } from '@nocobase/app-client';
import type { ReactElement, ReactNode } from 'react';

export interface EmptyStateProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly action?: ReactNode;
  /** The template's inbox by default; `null` where nothing is missing or empty. */
  readonly icon?: ReactNode;
  /** `page` for a page's own list, `inline` in a tab, card or drawer. */
  readonly density?: ListPlaceholderDensity;
}

/**
 * "Nothing here yet", drawn as the template draws an empty list (2026-12-30,
 * template 3.0.0-beta.17), so it reads like the no-results and failed states
 * beside it. Until then ITAM's own dashed box.
 */
export function EmptyState({
  icon,
  density = 'inline',
  ...content
}: EmptyStateProps): ReactElement {
  return <ListEmpty {...content} icon={icon} density={density} />;
}
