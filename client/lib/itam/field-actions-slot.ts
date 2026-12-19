import { createContext } from 'react';

/**
 * Where a value with controls of its own puts them (2026-10-28): among the
 * icons that float at the field's end on hover — a product key's 显示 and
 * 复制 — rather than beside the value. `null` outside a field.
 */
export const FieldActionsSlotContext = createContext<HTMLElement | null>(null);

/**
 * One floating icon's look, for the controls a value puts in the slot: a
 * 24 px target in pixels, so the compact theme's smaller spacing does not
 * shrink it, side by side with no gap, so neighbouring centers stand
 * 24 px apart (WCAG 2.5.8, 2026-12-18 — at 20 px they were missed on a phone).
 */
export const FIELD_ACTION_ICON =
  'inline-flex size-[24px] shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none';
