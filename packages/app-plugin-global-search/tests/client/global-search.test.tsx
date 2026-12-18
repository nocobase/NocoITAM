import { answerApi, renderWithApp } from '@nocobase/app-testing/client';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useEffect, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

// The entry the README documents, which still exports the dialog beside the
// provider (2026-12-18).
import {
  GlobalSearchDialog,
  GlobalSearchProvider,
  matchesSearch,
  useGlobalSearch,
  type GlobalSearchAnswerProps,
  type GlobalSearchDialogProps,
  type GlobalSearchRecordGroup,
  type GlobalSearchSource,
} from '../../client/components/global-search.js';
import * as dialogModule from '../../client/components/global-search-dialog.js';
import * as providerModule from '../../client/components/global-search-provider.js';
import * as clientEntry from '../../client/index.js';
import globalSearch from '../../client/plugin.js';

// cmdk measures its list and scrolls the selection into view; jsdom has
// neither.
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView(): void {};

/** Opens the dialog once mounted, as the application's button would. */
function Opened({
  recentKey,
  ...props
}: GlobalSearchDialogProps & { readonly recentKey?: string }): ReactElement {
  return (
    <GlobalSearchProvider recentKey={recentKey}>
      <OpenOnMount />
      <Reopen />
      <GlobalSearchDialog {...props} />
    </GlobalSearchProvider>
  );
}

/** Opens the dialog again with an empty box. */
function Reopen(): ReactElement {
  const search = useGlobalSearch();
  return (
    <button
      type='button'
      onClick={() => {
        search?.setValue('');
        search?.setOpen(true);
      }}
    >
      Reopen
    </button>
  );
}

function OpenOnMount(): null {
  const search = useGlobalSearch();
  useEffect(() => search?.setOpen(true), []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

const people = Array.from({ length: 7 }, (_, index) => ({
  id: index + 1,
  name: `Ann ${index + 1}`,
}));

/** The server's answer: seven people and one device for any words but `settings`. */
const recordsApi = (calls: string[]) =>
  answerApi((call) => {
    calls.push(
      `${call.path}?${new URLSearchParams(call.query as Record<string, string>).toString()}`,
    );
    const query = call.query as Record<string, string>;
    const limit = Number(query.limit ?? 5);
    const all = [
      { key: 'people', total: people.length, rows: people.slice(0, limit) },
      { key: 'devices', total: 1, rows: [{ id: 'd1', name: 'Ann’s laptop' }] },
    ];
    // No record is called anything like a settings page.
    if (query.q === 'settings') return { data: [] };
    return {
      data: query.groups
        ? all.filter((group) => group.key === query.groups)
        : all,
    };
  });

const groups = (
  opened: string[],
  listed: string[],
): GlobalSearchRecordGroup[] => [
  {
    key: 'people',
    label: 'People',
    title: (row) => String(row.name),
    open: (row) => opened.push(`person ${String(row.id)}`),
    showAll: (term) => listed.push(term),
  },
  {
    key: 'devices',
    label: 'Devices',
    title: (row) => String(row.name),
    detail: () => 'Laptop',
    open: (row) => opened.push(`device ${String(row.id)}`),
  },
];

const pages = (visited: string[]): GlobalSearchSource => ({
  key: 'pages',
  label: 'Pages',
  kind: 'navigation',
  items: (term) =>
    ['Devices', 'People', 'Settings']
      .filter((title) => matchesSearch(title, term))
      .map((title) => ({
        id: title,
        title,
        onSelect: () => visited.push(title),
      })),
});

const type = async (text: string) => {
  fireEvent.change(
    screen.getByPlaceholderText('Search records, or jump to a page…'),
    {
      target: { value: text },
    },
  );
  // The box waits for a pause in typing before it searches.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });
};

/**
 * `./client/components/global-search` keeps exporting what it always did,
 * the dialog included, now that the provider and the dialog are modules of
 * their own an application can load apart (2026-12-18).
 */
describe('the client entries', () => {
  it('export the same provider and dialog from every entry', () => {
    expect(GlobalSearchDialog).toBe(dialogModule.GlobalSearchDialog);
    expect(GlobalSearchProvider).toBe(providerModule.GlobalSearchProvider);
    expect(clientEntry.GlobalSearchDialog).toBe(GlobalSearchDialog);
    expect(clientEntry.GlobalSearchProvider).toBe(GlobalSearchProvider);
    expect(clientEntry.useGlobalSearch).toBe(useGlobalSearch);
  });
});

describe('matchesSearch', () => {
  it('matches every word, in any order, ignoring case', () => {
    expect(matchesSearch('Spare MacBook Pro', 'pro mac')).toBe(true);
    expect(matchesSearch('Spare MacBook Pro', 'pro air')).toBe(false);
    expect(matchesSearch('Anything', '')).toBe(true);
  });
});

describe('GlobalSearchDialog', () => {
  it('shows the hint before anything is typed, with records only', async () => {
    await renderWithApp(
      <Opened groups={groups([], [])} hint='Type a number or a name.' />,
      { plugins: [globalSearch()] },
    );
    expect(await screen.findByText('Type a number or a name.')).toBeTruthy();
  });

  it('lists the navigation before anything is typed', async () => {
    const visited: string[] = [];
    await renderWithApp(<Opened groups={[]} sources={[pages(visited)]} />, {
      plugins: [globalSearch()],
    });
    expect(await screen.findByText('Pages')).toBeTruthy();
    expect(screen.getByText('Settings')).toBeTruthy();
    fireEvent.click(screen.getByText('People'));
    expect(visited).toEqual(['People']);
    // Choosing closes the dialog.
    await waitFor(() => expect(screen.queryByText('Pages')).toBeNull());
  });

  it('groups the records with their counts, then the matching pages, and filters to one group', async () => {
    const calls: string[] = [];
    const opened: string[] = [];
    const listed: string[] = [];
    await renderWithApp(
      <Opened groups={groups(opened, listed)} sources={[pages([])]} />,
      { plugins: [globalSearch()], fetch: recordsApi(calls) },
    );
    await type('peo');
    // `peo` matches the People page, and the server answers for it too.
    expect(await screen.findByText('Ann 5')).toBeTruthy();
    expect(screen.queryByText('Ann 6')).toBeNull();
    expect(screen.getByText('All 7 in People')).toBeTruthy();
    expect(calls).toEqual(['globalSearch/records?q=peo']);

    const chips = screen.getByRole('group', { name: 'Show only' });
    expect(chips.textContent).toBe('AllPeople7Devices1Pages1');

    // One group on its own shows more of it.
    fireEvent.click(screen.getByRole('button', { name: /People\s*7/ }));
    expect(await screen.findByText('Ann 7')).toBeTruthy();
    expect(calls.at(-1)).toBe(
      'globalSearch/records?q=peo&groups=people&limit=20',
    );
    expect(screen.queryByText('Ann’s laptop')).toBeNull();
    // The chips stay, with every group's count, to go back or pick another.
    expect(screen.getByRole('group', { name: 'Show only' }).textContent).toBe(
      'AllPeople7Devices1Pages1',
    );

    // Words the picked group has nothing for show everything else.
    await type('settings');
    expect(await screen.findByText('Settings')).toBeTruthy();
    await type('peo');
    expect(await screen.findByText('Ann 7')).toBeTruthy();

    fireEvent.click(screen.getByText('Ann 3'));
    expect(opened).toEqual(['person 3']);
  });

  it('lists the records opened from it before anything is typed, latest first', async () => {
    localStorage.clear();
    const opened: string[] = [];
    await renderWithApp(
      <Opened groups={groups(opened, [])} recentKey='test.recent.ann' />,
      { plugins: [globalSearch()], fetch: recordsApi([]) },
    );
    expect(screen.queryByText('Recent')).toBeNull();
    await type('x');
    fireEvent.click(await screen.findByText('Ann 3'));
    fireEvent.click(screen.getByText('Reopen'));
    await type('x');
    fireEvent.click(await screen.findByText('Ann’s laptop'));
    fireEvent.click(screen.getByText('Reopen'));
    await type('');

    expect(await screen.findByText('Recent')).toBeTruthy();
    const rows = screen
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(rows).toEqual(['Ann’s laptopDevices', 'Ann 3People']);
    // A recent record opens with its id.
    fireEvent.click(screen.getByText('Ann 3'));
    expect(opened).toEqual(['person 3', 'device d1', 'person 3']);
    // Kept under the key, for the next visit.
    expect(JSON.parse(localStorage.getItem('test.recent.ann') ?? '[]')).toEqual(
      [
        { group: 'people', id: '3', title: 'Ann 3' },
        { group: 'devices', id: 'd1', title: 'Ann’s laptop' },
      ],
    );
  });

  it('lays a row source out as buttons before anything is typed, outside the list', async () => {
    const created: string[] = [];
    const create: GlobalSearchSource = {
      key: 'create',
      label: 'Create',
      kind: 'navigation',
      layout: 'row',
      items: (term) =>
        term
          ? []
          : ['Device', 'Person'].map((title) => ({
              id: title,
              title,
              onSelect: () => created.push(title),
            })),
    };
    await renderWithApp(<Opened groups={[]} sources={[create, pages([])]} />, {
      plugins: [globalSearch()],
    });
    const row = await screen.findByRole('group', { name: 'Create' });
    expect(row.textContent).toBe('CreateDevicePerson');
    // The arrows and Enter start on the list under it.
    expect(screen.getAllByRole('option')[0]?.textContent).toBe('Devices');
    fireEvent.click(screen.getByRole('button', { name: 'Person' }));
    expect(created).toEqual(['Person']);
    await waitFor(() => expect(screen.queryByText('Create')).toBeNull());
  });

  it('opens a group’s list for every match', async () => {
    const listed: string[] = [];
    await renderWithApp(<Opened groups={groups([], listed)} />, {
      plugins: [globalSearch()],
      fetch: recordsApi([]),
    });
    await type('ann');
    fireEvent.click(await screen.findByText('All 7 in People'));
    expect(listed).toEqual(['ann']);
  });

  it('answers a question in the dialog, and goes back to the results', async () => {
    const start = vi.fn(async (question: string) => `answer-${question}`);
    const Answer = ({ question, id, back }: GlobalSearchAnswerProps) => (
      <div>
        <p>{`Answering ${question} as ${id ?? '…'}`}</p>
        <button type='button' onClick={back}>
          Back
        </button>
      </div>
    );
    await renderWithApp(
      <Opened groups={groups([], [])} ask={{ start, Answer }} />,
      { plugins: [globalSearch()], fetch: recordsApi([]) },
    );
    await type('laptops in repair');
    fireEvent.click(await screen.findByText('Ask AI: laptops in repair'));
    expect(
      await screen.findByText(
        'Answering laptops in repair as answer-laptops in repair',
      ),
    ).toBeTruthy();
    expect(start).toHaveBeenCalledWith('laptops in repair');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText('Ann 1')).toBeTruthy();
  });

  it('asks from the 问 AI side of the switch on Enter', async () => {
    const start = vi.fn(async () => 'id');
    const Answer = ({ question }: GlobalSearchAnswerProps) => <p>{question}</p>;
    await renderWithApp(
      <Opened
        groups={[]}
        ask={{ start, Answer, placeholder: 'Ask about devices' }}
      />,
      { plugins: [globalSearch()] },
    );
    fireEvent.click(await screen.findByRole('tab', { name: 'Ask AI' }));
    const box = await screen.findByPlaceholderText('Ask about devices');
    fireEvent.change(box, { target: { value: 'who has no monitor' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(await screen.findByText('who has no monitor')).toBeTruthy();
  });

  describe('answers that arrive late', () => {
    /** People for the words: seven Firsts for `one`, two Seconds for `two`. */
    const named = (q: string) =>
      Array.from({ length: q === 'one' ? 7 : 2 }, (_, index) => ({
        id: `${q}${index + 1}`,
        name: `${q === 'one' ? 'First' : 'Second'} ${index + 1}`,
      }));

    /**
     * The server's people for the words; a request named in `held` waits
     * until the test releases it, as a slow answer would.
     */
    const heldApi = (held: Map<string, Promise<void>>) =>
      answerApi(async (call) => {
        const query = call.query as Record<string, string>;
        await held.get(`${query.q}|${query.groups ?? ''}`);
        const rows = named(query.q!);
        const all = [
          {
            key: 'people',
            total: rows.length,
            rows: rows.slice(0, Number(query.limit ?? 5)),
          },
          { key: 'devices', total: 1, rows: [{ id: 'd1', name: 'Laptop' }] },
        ];
        return {
          data: query.groups
            ? all.filter((group) => group.key === query.groups)
            : all,
        };
      });

    const hold = (held: Map<string, Promise<void>>, request: string) => {
      let release!: () => void;
      held.set(
        request,
        new Promise<void>((resolve) => {
          release = resolve;
        }),
      );
      return async () => {
        release();
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 0));
        });
      };
    };

    const chips = () =>
      screen.getByRole('group', { name: 'Show only' }).textContent;

    const render = async (held: Map<string, Promise<void>>) =>
      renderWithApp(<Opened groups={groups([], [])} sources={[pages([])]} />, {
        plugins: [globalSearch()],
        fetch: heldApi(held),
      });

    it('shows a picked group’s rows and count for the new words while its own answer loads', async () => {
      const held = new Map<string, Promise<void>>();
      await render(held);
      await type('one');
      expect(await screen.findByText('First 5')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /People\s*7/ }));
      expect(await screen.findByText('First 7')).toBeTruthy();

      const release = hold(held, 'two|people');
      await type('two');
      expect(await screen.findByText('Second 2')).toBeTruthy();
      expect(screen.queryByText(/^First \d$/)).toBeNull();
      expect(chips()).toContain('People2');
      await release();
      expect(screen.getByText('Second 2')).toBeTruthy();
      expect(screen.queryByText(/^First \d$/)).toBeNull();
      expect(chips()).toContain('People2');
    });

    it('shows only the new words’ rows when a group is picked after the words were cleared and typed again', async () => {
      const held = new Map<string, Promise<void>>();
      await render(held);
      await type('one');
      expect(await screen.findByText('First 5')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /People\s*7/ }));
      expect(await screen.findByText('First 7')).toBeTruthy();

      await type('');
      await type('two');
      expect(await screen.findByText('Second 2')).toBeTruthy();
      const release = hold(held, 'two|people');
      fireEvent.click(screen.getByRole('button', { name: /People\s*2/ }));
      expect(screen.queryByText(/^First \d$/)).toBeNull();
      expect(screen.getByText('Second 2')).toBeTruthy();
      expect(chips()).toContain('People2');
      await release();
      expect(screen.queryByText(/^First \d$/)).toBeNull();
      expect(chips()).toContain('People2');
    });

    /**
     * The server's groups differ by the words: `one` finds seven people and
     * a device, `two` two people and no device; a request named in `held`
     * waits until the test releases it.
     */
    const byWordsApi = (held: Map<string, Promise<void>>) =>
      answerApi(async (call) => {
        const query = call.query as Record<string, string>;
        await held.get(`${query.q}|${query.groups ?? ''}`);
        const rows = named(query.q!);
        const all = [
          {
            key: 'people',
            total: rows.length,
            rows: rows.slice(0, Number(query.limit ?? 5)),
          },
          ...(query.q === 'one'
            ? [
                {
                  key: 'devices',
                  total: 1,
                  rows: [{ id: 'd1', name: 'Laptop' }],
                },
              ]
            : []),
        ];
        return {
          data: query.groups
            ? all.filter((group) => group.key === query.groups)
            : all,
        };
      });

    it('shows nothing of the previous words while the answer for everything loads after the picked group’s', async () => {
      const held = new Map<string, Promise<void>>();
      await renderWithApp(
        <Opened groups={groups([], [])} sources={[pages([])]} />,
        { plugins: [globalSearch()], fetch: byWordsApi(held) },
      );
      await type('one');
      expect(await screen.findByText('First 5')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /People\s*7/ }));
      expect(await screen.findByText('First 7')).toBeTruthy();

      const release = hold(held, 'two|');
      await type('two');
      expect(await screen.findByText('Second 2')).toBeTruthy();
      expect(screen.queryByText(/^First \d$/)).toBeNull();
      expect(screen.queryByText('Laptop')).toBeNull();
      expect(screen.queryByRole('button', { name: /People\s*7/ })).toBeNull();
      expect(screen.queryByRole('button', { name: /Devices/ })).toBeNull();
      await release();
      expect(screen.getByText('Second 2')).toBeTruthy();
      expect(screen.queryByText('Laptop')).toBeNull();
      expect(screen.queryByText(/^First \d$/)).toBeNull();
    });

    it('shows nothing of the previous words when the picked group has nothing for the new ones and everything is still loading', async () => {
      const held = new Map<string, Promise<void>>();
      await renderWithApp(
        <Opened groups={groups([], [])} sources={[pages([])]} />,
        { plugins: [globalSearch()], fetch: byWordsApi(held) },
      );
      await type('one');
      expect(await screen.findByText('First 5')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Devices\s*1/ }));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });

      const release = hold(held, 'two|');
      await type('two');
      expect(screen.queryByText('Laptop')).toBeNull();
      expect(screen.queryByText(/^First \d$/)).toBeNull();
      expect(screen.queryByRole('group', { name: 'Show only' })).toBeNull();
      expect(screen.getByText('Searching…')).toBeTruthy();
      await release();
      expect(await screen.findByText('Second 2')).toBeTruthy();
      expect(screen.queryByText('Laptop')).toBeNull();
    });

    it('drops the answer for words replaced before it arrived', async () => {
      const held = new Map<string, Promise<void>>();
      await render(held);
      const release = hold(held, 'one|');
      await type('one');
      await type('two');
      expect(await screen.findByText('Second 2')).toBeTruthy();
      await release();
      expect(screen.getByText('Second 2')).toBeTruthy();
      expect(screen.queryByText(/^First \d$/)).toBeNull();
      expect(chips()).toContain('People2');
    });
  });
});
