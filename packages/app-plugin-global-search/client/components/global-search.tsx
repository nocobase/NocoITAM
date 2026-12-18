// The search's state, its provider and the shortcut, mounted with the shell.
// The dialog itself, with its command list and views, is
// `global-search-dialog.tsx`, which an application can load when the box
// first opens.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type PropsWithChildren,
  type ReactElement,
  type ReactNode,
} from 'react';

/** Records the box remembers as recently opened. */
const RECENT_LIMIT = 8;

/** An icon component, as lucide-react's are. */
export type GlobalSearchIcon = ComponentType<{ readonly className?: string }>;

/** One row of a registered group, as the server's hook returned it. */
export type GlobalSearchRow = Readonly<Record<string, unknown>>;

/** One result the client finds itself: a page, a command, a conversation. */
export interface GlobalSearchItem {
  /** Unique within its source. */
  readonly id: string;
  readonly title: string;
  /** The muted line beside the title. */
  readonly detail?: string;
  /** Overrides the source's icon for this item. */
  readonly icon?: ReactNode;
  readonly onSelect: () => void;
}

/**
 * How the rows of a group the server registered (`globalSearchToken`) are
 * shown and opened: the server finds them, the client words them in the
 * reader's language.
 */
export interface GlobalSearchRecordGroup {
  /** The key the server registered the group under. */
  readonly key: string;
  /** The group's heading, such as the list's name. */
  readonly label: string;
  readonly icon?: GlobalSearchIcon;
  readonly title: (row: GlobalSearchRow) => string;
  readonly detail?: (row: GlobalSearchRow) => string | undefined;
  /** Opens the record; the dialog closes first. */
  readonly open: (row: GlobalSearchRow) => void;
  /** Opens every match, such as the list searched for `term`; offered when there are more than shown. */
  readonly showAll?: (term: string) => void;
}

/**
 * Results the client finds without the server's groups. A `navigation`
 * source (pages, commands) is listed before anything is typed and comes
 * after the records and the question once something is; a `content` source
 * (conversations) only answers what is typed.
 */
export interface GlobalSearchSource {
  readonly key: string;
  readonly label: string;
  readonly icon?: GlobalSearchIcon;
  readonly kind?: 'content' | 'navigation';
  /**
   * `row` lays a navigation source out as one line of buttons before
   * anything is typed, under the list, such as a few create commands; the
   * arrow keys move through the list, not the row.
   */
  readonly layout?: 'list' | 'row';
  /** The items for `term` (empty before anything is typed), found at once. */
  readonly items?: (term: string) => readonly GlobalSearchItem[];
  /** The items for a typed `term`, found by a request. */
  readonly load?: (
    term: string,
    signal: AbortSignal,
  ) => Promise<readonly GlobalSearchItem[]>;
}

/** What the answer view is given while a question is answered in the dialog. */
export interface GlobalSearchAnswerProps {
  readonly question: string;
  /** What `ask.start` resolved to, such as a conversation's id; null until it has. */
  readonly id: string | null;
  /** `ask.start` failed. */
  readonly failed: boolean;
  /** Back to the results. */
  readonly back: () => void;
  /** Closes the dialog, such as after opening the answer elsewhere. */
  readonly close: () => void;
}

/**
 * Asking an assistant from the box: the 问 AI side of its switch, and the
 * row under the results that asks what was typed. The answer replaces the
 * results until the reader goes back.
 */
export interface GlobalSearchAsk {
  /** Sends the question and resolves to what the answer view follows. */
  readonly start: (question: string) => Promise<string>;
  readonly Answer: ComponentType<GlobalSearchAnswerProps>;
  /** The box's placeholder while asking. */
  readonly placeholder?: string;
  /** The line under the box before a question is typed. */
  readonly hint?: string;
}

export type Mode = 'search' | 'ask';

/**
 * A record the reader opened lately, as the box lists it before anything is
 * typed: the group it belongs to, its id, and its title when it was opened.
 * It opens through its group's `open` with a row of only its `id`.
 */
export interface GlobalSearchRecent {
  /** The key of the group the record belongs to. */
  readonly group: string;
  readonly id: string;
  readonly title: string;
}

export interface GlobalSearchState {
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly value: string;
  readonly setValue: (value: string) => void;
  readonly mode: Mode;
  readonly setMode: (mode: Mode) => void;
  /** The records opened lately, latest first; empty without a `recentKey`. */
  readonly recent: readonly GlobalSearchRecent[];
  /**
   * Notes a record as opened, such as from the application's own lists; the
   * box notes the records it opens itself.
   */
  readonly remember: (record: GlobalSearchRecent) => void;
}

const GlobalSearchContext = createContext<GlobalSearchState | undefined>(
  undefined,
);

/** The shortcut as the reader's keyboard labels it. */
// eslint-disable-next-line react-refresh/only-export-components -- shown by the application's search buttons
export const GLOBAL_SEARCH_SHORTCUT: string =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
    ? '⌘K'
    : 'Ctrl K';

function readRecent(key: string | undefined): GlobalSearchRecent[] {
  if (!key || typeof localStorage === 'undefined') return [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(stored)
      ? stored
          .filter(
            (entry): entry is GlobalSearchRecent =>
              typeof entry === 'object' &&
              entry !== null &&
              typeof (entry as GlobalSearchRecent).group === 'string' &&
              typeof (entry as GlobalSearchRecent).id === 'string' &&
              typeof (entry as GlobalSearchRecent).title === 'string',
          )
          .slice(0, RECENT_LIMIT)
      : [];
  } catch {
    return [];
  }
}

export interface GlobalSearchProviderProps {
  /**
   * Where this browser keeps the records the reader opened lately, such as
   * a key naming the application and the signed-in user. Left out, the box
   * remembers nothing.
   */
  readonly recentKey?: string;
}

/**
 * The search's state around the whole shell, so the box keeps what was
 * typed while it is closed; ⌘K (Ctrl+K off a Mac) opens and closes it from
 * anywhere.
 */
export function GlobalSearchProvider({
  children,
  recentKey,
}: PropsWithChildren<GlobalSearchProviderProps>): ReactElement {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [mode, setMode] = useState<Mode>('search');
  // Read again when the key changes, such as when another person signs in.
  const [recentState, setRecentState] = useState(() => ({
    key: recentKey,
    records: readRecent(recentKey),
  }));
  if (recentState.key !== recentKey)
    setRecentState({ key: recentKey, records: readRecent(recentKey) });
  const recent = recentState.records;

  const remember = useCallback(
    (record: GlobalSearchRecent) => {
      if (!recentKey) return;
      setRecentState((current) => {
        const records = [
          record,
          ...current.records.filter(
            (entry) => entry.group !== record.group || entry.id !== record.id,
          ),
        ].slice(0, RECENT_LIMIT);
        try {
          localStorage.setItem(recentKey, JSON.stringify(records));
        } catch {
          // A full or blocked storage only costs the list.
        }
        return { key: recentKey, records };
      });
    },
    [recentKey],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== 'k' ||
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey ||
        event.isComposing
      )
        return;
      event.preventDefault();
      setOpen((current) => !current);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const state = useMemo<GlobalSearchState>(
    () => ({ open, setOpen, value, setValue, mode, setMode, recent, remember }),
    [open, value, mode, recent, remember],
  );
  return (
    <GlobalSearchContext.Provider value={state}>
      {children}
    </GlobalSearchContext.Provider>
  );
}

/** The search's state, or undefined outside `GlobalSearchProvider`. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook and its provider ship together
export function useGlobalSearch(): GlobalSearchState | undefined {
  return useContext(GlobalSearchContext);
}

/**
 * Whether `text` contains every word of `term`, ignoring case: what a
 * client source matches its items with, as the server's groups match
 * records word by word.
 */
// eslint-disable-next-line react-refresh/only-export-components -- a helper the sources share
export function matchesSearch(text: string, term: string): boolean {
  const haystack = text.toLowerCase();
  return searchWords(term).every((word) => haystack.includes(word));
}

/** The words of `term`, lower-cased, as the dialog matches and highlights them. */
// eslint-disable-next-line react-refresh/only-export-components -- a helper the dialog shares
export function searchWords(term: string): string[] {
  return term.toLowerCase().split(/\s+/).filter(Boolean);
}
