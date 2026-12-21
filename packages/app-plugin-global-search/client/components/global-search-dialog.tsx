import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { Command as CommandRoot } from 'cmdk';
import { cn } from 'cn';
import { ArrowRight, Search, Sparkles } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
  type ReactElement,
} from 'react';

import type { GlobalSearchRecordGroupResult } from '../../shared/global-search.js';
import {
  searchWords,
  useGlobalSearch,
  type GlobalSearchAsk,
  type GlobalSearchIcon,
  type GlobalSearchItem,
  type GlobalSearchRecordGroup,
  type GlobalSearchSource,
  type GlobalSearchState,
  type Mode,
} from './global-search-provider.js';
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

/**
 * The row the arrows are on, in the colours of the sidebar's current page
 * (`sidebar-primary`), so the box points at a place the way the menu does.
 */
const SELECTED =
  'data-selected:bg-sidebar-primary data-selected:text-sidebar-primary-foreground data-selected:[&_svg]:text-sidebar-primary-foreground';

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
          // ui-component-exception: the borderless question box in the search dialog's own input row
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
              <TabsTrigger value='search' className='px-3 text-sm'>
                <Search />
                {t('searchTab')}
              </TabsTrigger>
              <TabsTrigger
                value='ask'
                className='px-3 text-sm text-primary!'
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
                // ui-component-exception: a group of command chips, not a list of records
                <div key={section.key} role='group' aria-label={section.label}>
                  <div className='px-2 py-1.5 text-xs font-medium text-muted-foreground'>
                    {section.label}
                  </div>
                  <div className='flex flex-wrap gap-1.5 px-2 pt-0.5 pb-2'>
                    {section.items.map((item) => (
                      // ui-component-exception: a command chip that lights up as the search results do
                      <button
                        key={item.id}
                        type='button'
                        onClick={item.onSelect}
                        className='inline-flex h-7 items-center gap-1 rounded-md bg-muted px-2.5 text-sm whitespace-nowrap transition-colors outline-none hover:bg-sidebar-primary hover:text-sidebar-primary-foreground focus-visible:bg-sidebar-primary focus-visible:text-sidebar-primary-foreground [&_svg]:size-3.5 [&_svg]:shrink-0 hover:[&_svg]:text-sidebar-primary-foreground focus-visible:[&_svg]:text-sidebar-primary-foreground'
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
    // ui-component-exception: a filter chip with a pressed state in the search row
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
