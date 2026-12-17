import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { Command as CommandRoot } from 'cmdk';
import { cn } from 'cn';
import { ArrowRight, Search, Sparkles } from 'lucide-react';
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

import type { GlobalSearchRecordGroupResult } from '../../shared/global-search.js';
import {
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandList,
} from './ui/command.js';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog.js';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs.js';

const NAMESPACE = '@nocobase/app-plugin-global-search';

/** Rows each group shows; a group picked on its own shows `FILTERED_ROWS`. */
const ROWS = 5;
const FILTERED_ROWS = 20;
/** Records the box remembers as recently opened. */
const RECENT_LIMIT = 8;

/**
 * The row the arrows are on, in the colours of the sidebar's current page
 * (`sidebar-primary`), so the box points at a place the way the menu does.
 */
const SELECTED =
  'data-selected:bg-sidebar-primary data-selected:text-sidebar-primary-foreground data-selected:[&_svg]:text-sidebar-primary-foreground';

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

type Mode = 'search' | 'ask';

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

function searchWords(term: string): string[] {
  return term.toLowerCase().split(/\s+/).filter(Boolean);
}

export interface GlobalSearchDialogProps {
  readonly groups: readonly GlobalSearchRecordGroup[];
  readonly sources?: readonly GlobalSearchSource[];
  /** Left out, the box only searches. */
  readonly ask?: GlobalSearchAsk;
  /** The box's placeholder, such as what the records are. */
  readonly placeholder?: string;
  /** The line under the box before anything is typed, when no source lists anything then. */
  readonly hint?: string;
}

interface AnswerState {
  readonly question: string;
  readonly id: string | null;
  readonly failed: boolean;
}

/**
 * The dialog the search opens: records, pages and commands as they are
 * typed, and an assistant's answer when `ask` is given. Mount it where a
 * result's `open` works, such as inside a record drawer's provider.
 */
export function GlobalSearchDialog(
  props: GlobalSearchDialogProps,
): ReactElement | null {
  const { t } = useTranslation(NAMESPACE);
  const search = useGlobalSearch();
  const [answer, setAnswer] = useState<AnswerState | null>(null);
  const open = search?.open ?? false;
  // Closed by any means, the answer goes: the next opening shows the box.
  // (Adjusted while rendering, React's way to reset state on a change.)
  if (!open && answer) setAnswer(null);
  if (!search) return null;

  const ask = (question: string) => {
    if (!props.ask || !question) return;
    setAnswer({ question, id: null, failed: false });
    props.ask.start(question).then(
      (id) =>
        setAnswer((current) =>
          current?.question === question ? { ...current, id } : current,
        ),
      () =>
        setAnswer((current) =>
          current?.question === question
            ? { ...current, failed: true }
            : current,
        ),
    );
  };
  const Answer = props.ask?.Answer;

  return (
    <Dialog open={open} onOpenChange={search.setOpen}>
      <DialogContent
        showCloseButton={false}
        // A command palette's place: high on the screen, wide enough for a
        // result and its detail on one line.
        className='top-[12svh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-2xl'
      >
        <DialogTitle className='sr-only'>{t('label')}</DialogTitle>
        {answer && Answer ? (
          <Answer
            question={answer.question}
            id={answer.id}
            failed={answer.failed}
            back={() => setAnswer(null)}
            close={() => {
              setAnswer(null);
              search.setValue('');
              search.setOpen(false);
            }}
          />
        ) : (
          <SearchPanel {...props} search={search} onAsk={ask} />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** One heading of the list: a record group or a source, with its rows. */
interface Section {
  readonly key: string;
  readonly label: string;
  /** What its filter chip counts: every match for a record group. */
  readonly count: number;
  readonly icon?: GlobalSearchIcon;
  readonly items: readonly GlobalSearchItem[];
  /** The row after the items that opens every match. */
  readonly more?: { readonly label: string; readonly onSelect: () => void };
}

function SearchPanel({
  groups,
  sources = [],
  ask,
  placeholder,
  hint,
  search,
  onAsk,
}: GlobalSearchDialogProps & {
  readonly search: GlobalSearchState;
  readonly onAsk: (question: string) => void;
}): ReactElement {
  const { t } = useTranslation(NAMESPACE);
  const { value, setValue, mode, setMode } = search;
  const asking = mode === 'ask' && Boolean(ask);
  // A request per pause in typing, not per key.
  const [term, setTerm] = useState(value.trim());
  useEffect(() => {
    const timer = setTimeout(() => setTerm(value.trim()), 200);
    return () => clearTimeout(timer);
  }, [value]);
  const typed = asking ? '' : term;

  // One section on its own, picked from the chips over the results; it goes
  // with what was typed.
  const [filter, setFilter] = useState<string | null>(null);
  const [filteredTerm, setFilteredTerm] = useState(typed);
  if (filteredTerm !== typed) {
    setFilteredTerm(typed);
    if (!typed) setFilter(null);
  }
  const filteredGroup = groups.some((group) => group.key === filter)
    ? filter
    : null;

  const records = useRecordResults(typed, filteredGroup);
  const loaded = useLoadedItems(sources, typed);
  const leave = () => search.setOpen(false);

  const sections = useMemo(() => {
    const byKey = new Map(groups.map((group) => [group.key, group]));
    const recordSections = (records.data ?? []).flatMap((found): Section[] => {
      const group = byKey.get(found.key);
      if (!group) return [];
      const shown = found.rows.slice(
        0,
        filteredGroup === found.key ? FILTERED_ROWS : ROWS,
      );
      return [
        {
          key: group.key,
          label: group.label,
          count: found.total,
          icon: group.icon,
          items: shown.map((row) => {
            const title = group.title(row);
            return {
              id: String(row.id),
              title,
              detail: group.detail?.(row),
              onSelect: () => {
                leave();
                search.remember({
                  group: group.key,
                  id: String(row.id),
                  title,
                });
                group.open(row);
              },
            };
          }),
          more:
            group.showAll && found.total > shown.length
              ? {
                  label: t('showAllIn', {
                    count: found.total,
                    list: group.label,
                  }),
                  onSelect: () => {
                    leave();
                    group.showAll?.(typed);
                  },
                }
              : undefined,
        },
      ];
    });
    const sourceSection = (source: GlobalSearchSource): Section[] => {
      const items = [
        ...(source.items?.(typed) ?? []),
        ...(typed ? (loaded.get(source.key) ?? []) : []),
      ].map((item) => ({
        ...item,
        onSelect: () => {
          leave();
          item.onSelect();
        },
      }));
      if (!items.length) return [];
      return [
        {
          key: source.key,
          label: source.label,
          count: items.length,
          icon: source.icon,
          // Before anything is typed a navigation source lists everything.
          items: typed && filter !== source.key ? items.slice(0, ROWS) : items,
        },
      ];
    };
    // Before anything is typed: the records opened lately, in a group the
    // box still has, each with its group's icon and name.
    const recentItems = search.recent.flatMap((record): GlobalSearchItem[] => {
      const group = byKey.get(record.group);
      if (!group) return [];
      const Icon = group.icon;
      return [
        {
          id: `${record.group}:${record.id}`,
          title: record.title,
          detail: group.label,
          icon: Icon ? <Icon className='text-muted-foreground' /> : undefined,
          onSelect: () => {
            leave();
            search.remember(record);
            group.open({ id: record.id });
          },
        },
      ];
    });
    const recentSection: Section[] = recentItems.length
      ? [
          {
            key: 'recent',
            label: t('recent'),
            count: recentItems.length,
            items: recentItems,
          },
        ]
      : [];
    const content = sources.filter((source) => source.kind !== 'navigation');
    const navigation = sources.filter((source) => source.kind === 'navigation');
    return typed
      ? {
          before: [...recordSections, ...content.flatMap(sourceSection)],
          after: navigation.flatMap(sourceSection),
        }
      : {
          before: [
            ...navigation
              .filter((source) => source.layout !== 'row')
              .flatMap(sourceSection),
            ...recentSection,
          ],
          after: [],
          rows: navigation
            .filter((source) => source.layout === 'row')
            .flatMap(sourceSection),
        };
    // `leave`, `t` and `search.remember` change with every render and do what they did.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    groups,
    sources,
    records.data,
    loaded,
    typed,
    filter,
    filteredGroup,
    search.recent,
  ]);

  const all = [...sections.before, ...sections.after];
  // A group picked before the words changed may have nothing for the new
  // ones: then everything shows, and the pick comes back with its matches.
  const active = all.some((section) => section.key === filter) ? filter : null;
  const shown = active
    ? { before: all.filter((section) => section.key === filter), after: [] }
    : sections;
  const showAsk = Boolean(ask && typed && !active);

  // Enter opens the first result. The selection is controlled because the
  // ask row renders before the results arrive and would otherwise keep it;
  // a choice made with the arrows or the mouse holds until the results
  // change under it.
  const resultKey = `${typed}|${active ?? ''}|${all.map((section) => `${section.key}${section.count}`).join()}`;
  const [picked, setPicked] = useState<{ results: string; value: string }>();
  const firstSection = shown.before[0] ?? shown.after[0];
  const first = firstSection?.items[0];
  const selected =
    picked?.results === resultKey
      ? picked.value
      : firstSection && first
        ? `${firstSection.key}:${first.id}`
        : showAsk
          ? 'ask'
          : '';

  const renderSection = (section: Section) => {
    const Icon = section.icon;
    return (
      <CommandGroup
        key={section.key}
        heading={
          typed && section.count > section.items.length && !section.more
            ? `${section.label} · ${section.count}`
            : section.label
        }
      >
        {section.items.map((item) => (
          <CommandItem
            key={item.id}
            className={SELECTED}
            value={`${section.key}:${item.id}`}
            onSelect={item.onSelect}
          >
            {item.icon ??
              (Icon ? <Icon className='text-muted-foreground' /> : null)}
            <span className='min-w-0 flex-1 truncate'>
              <Highlight text={item.title} term={typed} />
            </span>
            {item.detail ? (
              <span className='max-w-[45%] shrink-0 truncate text-xs text-muted-foreground'>
                <Highlight text={item.detail} term={typed} />
              </span>
            ) : null}
          </CommandItem>
        ))}
        {section.more ? (
          <CommandItem
            value={`${section.key}:all`}
            className={cn('text-muted-foreground', SELECTED)}
            onSelect={section.more.onSelect}
          >
            <ArrowRight />
            {section.more.label}
          </CommandItem>
        ) : null}
      </CommandGroup>
    );
  };

  const rows = sections.rows ?? [];
  const empty = !all.length && !rows.length && !showAsk;
  return (
    <CommandRoot
      shouldFilter={false}
      label={t('label')}
      value={selected}
      onValueChange={(next) => setPicked({ results: resultKey, value: next })}
    >
      <div className='flex items-center gap-2 border-b border-border px-3 py-2'>
        {asking ? (
          <Sparkles className='size-4 shrink-0 text-primary' />
        ) : (
          <Search className='size-4 shrink-0 text-muted-foreground' />
        )}
        {asking ? (
          <input
            autoFocus
            className='h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground'
            value={value}
            onChange={(event) => setValue(event.target.value)}
            // The list root around the box takes Enter for its selection, so
            // the question is sent from here — unless Enter is confirming an
            // input method's text.
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing)
                return;
              event.preventDefault();
              event.stopPropagation();
              onAsk(value.trim());
            }}
            placeholder={ask?.placeholder ?? t('askPlaceholder')}
            aria-label={t('askTab')}
          />
        ) : (
          <CommandRoot.Input
            autoFocus
            className='h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground'
            value={value}
            onValueChange={setValue}
            placeholder={placeholder ?? t('placeholder')}
          />
        )}
        {ask ? (
          // Two modes, so a segmented switch: which one is on reads from the
          // switch, and the box stays a plain box.
          <Tabs
            value={mode}
            onValueChange={(next) => setMode(next as Mode)}
            className='gap-0'
          >
            <TabsList className='h-10'>
              <TabsTrigger value='search' className='px-3 text-[13px]'>
                <Search />
                {t('searchTab')}
              </TabsTrigger>
              <TabsTrigger
                value='ask'
                className='px-3 text-[13px] text-primary!'
              >
                <Sparkles className='text-primary' />
                {t('askTab')}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        ) : null}
      </div>

      {typed && all.length > 1 ? (
        // What the results hold, each a way to see only that: the counts
        // say where the matches are before scrolling to them. They wrap
        // rather than scroll, so no group hides past the edge.
        <div
          role='group'
          aria-label={t('filters')}
          className='flex flex-wrap gap-1.5 border-b border-border px-3 py-2'
        >
          <FilterChip active={!active} onClick={() => setFilter(null)}>
            {t('all')}
          </FilterChip>
          {all.map((section) => {
            const Icon = section.icon;
            return (
              <FilterChip
                key={section.key}
                active={active === section.key}
                onClick={() =>
                  setFilter(active === section.key ? null : section.key)
                }
              >
                {Icon ? <Icon className='size-3.5' /> : null}
                {section.label}
                <span className='text-muted-foreground tabular-nums'>
                  {section.count}
                </span>
              </FilterChip>
            );
          })}
        </div>
      ) : null}

      <div className='max-h-[min(32rem,65svh)] overflow-y-auto'>
        {asking ? (
          <p className='px-4 py-6 text-center text-sm text-muted-foreground'>
            {ask?.hint ?? t('askHint')}
          </p>
        ) : (
          <CommandList className='max-h-none p-1'>
            {empty ? (
              <CommandEmpty>
                {typed
                  ? records.loading
                    ? t('loading')
                    : t('noResults', { q: typed })
                  : (hint ?? null)}
              </CommandEmpty>
            ) : null}
            {shown.before.map(renderSection)}
            {rows.map((section) => {
              const Icon = section.icon;
              return (
                <div key={section.key} role='group' aria-label={section.label}>
                  <div className='px-2 py-1.5 text-xs font-medium text-muted-foreground'>
                    {section.label}
                  </div>
                  <div className='flex flex-wrap gap-1.5 px-2 pt-0.5 pb-2'>
                    {section.items.map((item) => (
                      <button
                        key={item.id}
                        type='button'
                        onClick={item.onSelect}
                        className='inline-flex h-7 items-center gap-1 rounded-md bg-muted px-2.5 text-[13px] whitespace-nowrap transition-colors outline-none hover:bg-sidebar-primary hover:text-sidebar-primary-foreground focus-visible:bg-sidebar-primary focus-visible:text-sidebar-primary-foreground [&_svg]:size-3.5 [&_svg]:shrink-0 hover:[&_svg]:text-sidebar-primary-foreground focus-visible:[&_svg]:text-sidebar-primary-foreground'
                      >
                        {item.icon ??
                          (Icon ? (
                            <Icon className='text-muted-foreground' />
                          ) : null)}
                        {item.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {showAsk ? (
              // Words the records do not contain may still be a question:
              // one step from here to asking it.
              <CommandGroup>
                <CommandItem
                  value='ask'
                  className={cn('text-primary', SELECTED)}
                  onSelect={() => onAsk(typed)}
                >
                  <Sparkles />
                  <span className='truncate'>
                    {t('askAbout', { q: typed })}
                  </span>
                </CommandItem>
              </CommandGroup>
            ) : null}
            {shown.after.map(renderSection)}
          </CommandList>
        )}
      </div>
    </CommandRoot>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: PropsWithChildren<{
  readonly active: boolean;
  readonly onClick: () => void;
}>): ReactElement {
  return (
    <button
      type='button'
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs font-medium whitespace-nowrap transition-colors [&_svg]:shrink-0',
        active
          ? 'border-primary bg-primary text-primary-foreground [&_span]:text-primary-foreground/75'
          : 'border-border bg-background text-foreground hover:bg-muted',
      )}
    >
      {children}
    </button>
  );
}

/**
 * The server's groups for `term`, with `group`'s rows read again at more
 * rows when one is picked on its own; the others keep their counts for the
 * chips. Only answers for `term` show: one for words no longer typed would
 * put their rows and counts beside the new ones, so until the answer for
 * everything arrives the list holds at most the picked group's own answer.
 */
function useRecordResults(
  term: string,
  group: string | null,
): {
  readonly data: readonly GlobalSearchRecordGroupResult[] | undefined;
  readonly loading: boolean;
} {
  const all = useRecordRequest(term, null);
  const only = useRecordRequest(group ? term : '', group);
  if (!term) return { data: undefined, loading: false };
  const everything = all.loading ? undefined : all.data;
  const picked =
    group && !only.loading
      ? only.data?.find((found) => found.key === group)
      : undefined;
  if (!everything)
    return { data: picked ? [picked] : undefined, loading: true };
  return {
    data: picked
      ? everything.map((found) => (found.key === group ? picked : found))
      : everything,
    loading: false,
  };
}

/** One request for `term`: every group, or only `group` with more rows. */
function useRecordRequest(
  term: string,
  group: string | null,
): {
  readonly data: readonly GlobalSearchRecordGroupResult[] | undefined;
  readonly loading: boolean;
} {
  const api = useApiClient();
  const [result, setResult] = useState<{
    readonly key: string;
    readonly data: readonly GlobalSearchRecordGroupResult[];
  }>();
  const key = `${term}|${group ?? ''}`;
  // Cleared words drop the last answer: the next words start from nothing
  // rather than from the answer to words no longer typed.
  if (!term && result) setResult(undefined);
  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    api
      .request<{ data: GlobalSearchRecordGroupResult[] }>({
        path: 'globalSearch/records',
        query: group
          ? { q: term, groups: group, limit: String(FILTERED_ROWS) }
          : { q: term },
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          // An answer for words replaced since is not this request's.
          if (!controller.signal.aborted) setResult({ key, data });
        },
        () => {
          if (!controller.signal.aborted) setResult({ key, data: [] });
        },
      );
    return () => controller.abort();
  }, [api, term, group, key]);
  return { data: result?.data, loading: Boolean(term) && result?.key !== key };
}

/** What each source's `load` found for `term`, by source key. */
function useLoadedItems(
  sources: readonly GlobalSearchSource[],
  term: string,
): ReadonlyMap<string, readonly GlobalSearchItem[]> {
  const [loaded, setLoaded] = useState<{
    readonly term: string;
    readonly items: ReadonlyMap<string, readonly GlobalSearchItem[]>;
  }>({ term: '', items: new Map() });
  // Sources are rebuilt on every render of the application's dialog; what
  // they are is their keys.
  const keys = sources
    .filter((source) => source.load)
    .map((source) => source.key)
    .join();
  useEffect(() => {
    if (!term || !keys) return;
    const controller = new AbortController();
    void Promise.all(
      sources
        .filter((source) => source.load)
        .map(async (source) => {
          try {
            return [
              source.key,
              (await source.load?.(term, controller.signal)) ?? [],
            ] as const;
          } catch {
            return [source.key, []] as const;
          }
        }),
    ).then((entries) => {
      if (!controller.signal.aborted)
        setLoaded({ term, items: new Map(entries) });
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, keys]);
  return loaded.term === term ? loaded.items : EMPTY_ITEMS;
}

const EMPTY_ITEMS: ReadonlyMap<string, readonly GlobalSearchItem[]> = new Map();

/** `text` with each word of `term` in bold, ignoring case. */
function Highlight({
  text,
  term,
}: {
  readonly text: string;
  readonly term: string;
}): ReactElement {
  const words = searchWords(term);
  if (!words.length) return <>{text}</>;
  const lower = text.toLowerCase();
  // Every character some word covers, then runs of covered and uncovered.
  const covered = new Array<boolean>(text.length).fill(false);
  for (const word of words)
    for (
      let at = lower.indexOf(word);
      at !== -1;
      at = lower.indexOf(word, at + word.length)
    )
      covered.fill(true, at, at + word.length);
  const parts: ReactElement[] = [];
  let from = 0;
  for (let at = 1; at <= text.length; at += 1) {
    if (at < text.length && covered[at] === covered[from]) continue;
    const slice = text.slice(from, at);
    parts.push(
      covered[from] ? (
        <mark
          key={from}
          className='bg-transparent font-semibold text-foreground'
        >
          {slice}
        </mark>
      ) : (
        <span key={from}>{slice}</span>
      ),
    );
    from = at;
  }
  return <>{parts}</>;
}
