/**
 * A board card's ground and its hover, which are the base kanban's
 * (`@nocobase/kanban`, 2026-12-23): under the pointer it lifts 2px on the
 * hover grey with a firmer shadow, and stays put for a reader who asked for
 * less motion. Every card a board draws takes this, on the status boards and
 * on the workbench.
 */
export const BOARD_CARD_CLASS =
  'w-full rounded-xl border border-border/50 bg-card px-3.5 py-3 text-left shadow-xs transition-[translate,box-shadow,background-color] duration-200 ease-out hover:-translate-y-0.5 hover:bg-hover hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none motion-reduce:hover:translate-y-0';

/**
 * A board column's ground: a light tint of the foreground rather than
 * `bg-muted`, which is the page's own grey. Dark, the tint alone all but
 * vanishes into the page, so a line keeps the column apart from it, as the
 * base kanban's does; inside the edge, where the board's scroller cannot
 * clip it.
 */
export const BOARD_COLUMN_CLASS =
  'rounded-2xl bg-foreground/[0.025] dark:ring-1 dark:ring-border dark:ring-inset';
