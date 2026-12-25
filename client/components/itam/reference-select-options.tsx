import { AssetTypeBadge } from '@/components/itam/asset-type-badge';
import { useTranslation } from '@nocobase/i18n/client';
import { Plus } from 'lucide-react';
import { useMemo, type ReactElement } from 'react';

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { useItamList, type ItamRecord } from '@/lib/itam/api';
import { formatDate, text } from '@/lib/itam/format';
import type { ReferenceTarget } from '@/lib/itam/fields';
import {
  referenceLabel,
  referencePath,
  useReferenceNames,
} from '@/lib/itam/references';
import { treePathLabel } from '@/lib/itam/tree';
import { userRolesLabel } from '@/lib/itam/user-roles';

/** The open list of a `ReferenceSelect`: its options, as the user searches. */
export default function ReferenceOptions({
  reference,
  value,
  required,
  onChange,
  excludeId,
  tree,
  search,
  onSearchChange: setSearch,
  onClose,
  onCreate,
  createLabel,
}: {
  readonly reference: ReferenceTarget;
  readonly value: string | null | undefined;
  /** Choosing the chosen one again keeps it instead of emptying the field. */
  readonly required: boolean;
  readonly onChange: (value: string | null, record?: ItamRecord) => void;
  readonly excludeId?: string;
  /** Categories, locations and departments: shown whole, indented by depth. */
  readonly tree: boolean;
  readonly search: string;
  readonly onSearchChange: (search: string) => void;
  readonly onClose: () => void;
  readonly onCreate?: (search: string) => void;
  readonly createLabel?: string;
}): ReactElement {
  const { t } = useTranslation();
  const path = referencePath(reference.collection);
  const options = useItamList<ItamRecord>(path, {
    q: search,
    pageSize: tree ? 'all' : 20,
    sort: tree ? 'sort' : undefined,
    filter: reference.filter,
  });
  // The record being edited stays visible but cannot be chosen; in a tree
  // its whole subtree is greyed out too (a node cannot move under itself).
  // Stable across renders: the classifier lookup below keys its queries on
  // this list, and a fresh array each render would re-run them forever.
  const rows = useMemo(() => options.data?.data ?? [], [options.data]);
  const ordered: { row: ItamRecord; depth: number; disabled: boolean }[] = [];
  if (tree) {
    const ids = new Set(rows.map((row) => row.id));
    const byParent = new Map<string | null, ItamRecord[]>();
    for (const row of rows) {
      const parent =
        typeof row.parentId === 'string' && ids.has(row.parentId)
          ? row.parentId
          : null;
      byParent.set(parent, [...(byParent.get(parent) ?? []), row]);
    }
    const walk = (parent: string | null, depth: number, blocked: boolean) => {
      for (const row of byParent.get(parent) ?? []) {
        const disabled = blocked || row.id === excludeId;
        ordered.push({ row, depth, disabled });
        walk(row.id, depth + 1, disabled);
      }
    };
    walk(null, 0, false);
  } else {
    for (const row of rows)
      ordered.push({ row, depth: 0, disabled: row.id === excludeId });
  }
  // A model or a software product reads with what classifies it: two of
  // them may share a name, and the category and maker are what tell them
  // apart at the moment of choosing.
  // A device reads with its category (2026-10-16): SH-LT-001 and a
  // monitor of a similar name are told apart before they are chosen.
  const isDevice = reference.collection === 'devices';
  const classified =
    isDevice ||
    reference.collection === 'models' ||
    reference.collection === 'softwareProducts';
  const classifiers = useMemo(
    () =>
      classified
        ? [
            {
              collection: 'categories',
              ids: rows.map((row) => row.categoryId as string | null),
            },
            ...(isDevice
              ? []
              : [
                  {
                    collection: 'manufacturers',
                    ids: rows.map((row) => row.manufacturerId as string | null),
                  },
                ]),
          ]
        : [],
    [classified, isDevice, rows],
  );
  const classifierNames = useReferenceNames(classifiers);
  const classifierOf = (row: ItamRecord): string =>
    [
      classifierNames.categories?.get(text(row.categoryId)),
      classifierNames.manufacturers?.get(text(row.manufacturerId)),
    ]
      .filter(Boolean)
      .join(' · ');

  // A stock record reads with its place, a subscription with its 续订日
  // (2026-10-30): a model is stocked once per place, and an entitlement
  // joined on receiving is told apart by its term.
  const locations = useItamList<ItamRecord>(
    referencePath('locations'),
    { pageSize: 'all' },
    { enabled: reference.collection === 'stockItems' },
  );
  const detailOf = (row: ItamRecord): string => {
    if (reference.collection === 'stockItems' && row.locationId)
      return locations.data
        ? treePathLabel(locations.data.data, text(row.locationId))
        : '';
    if (reference.collection === 'entitlements' && row.expiryDate)
      return `${t('fields.renewalDate')} ${formatDate(row.expiryDate)}`;
    return '';
  };

  return (
    <Command shouldFilter={false}>
      <CommandInput
        // The popover moves focus into itself when it opens, before this
        // chunk has loaded the first time: the search takes it here, so
        // typing works on the first opening too (2026-12-19).
        autoFocus
        // After the loading search box, the caret stays after what was typed.
        onFocus={(event) => {
          const end = event.currentTarget.value.length;
          event.currentTarget.setSelectionRange(end, end);
        }}
        placeholder={t('common.searchPlaceholder')}
        value={search}
        onValueChange={setSearch}
      />
      <CommandList>
        <CommandEmpty>
          {options.isLoading ? t('common.loading') : t('common.noResults')}
        </CommandEmpty>
        <CommandGroup>
          {ordered.map(({ row, depth, disabled: unavailable }) => (
            <CommandItem
              key={row.id}
              value={row.id}
              disabled={unavailable}
              // The primitive's trailing check shows for the chosen row;
              // hiding it elsewhere keeps the right edge tight.
              data-checked={row.id === value}
              className='[&>svg:last-child]:hidden data-[checked=true]:[&>svg:last-child]:block'
              onSelect={() => {
                if (row.id !== value) onChange(row.id, row);
                else if (!required) onChange(null);
                onClose();
              }}
            >
              <span
                className='min-w-0 flex-1 truncate'
                style={depth ? { paddingLeft: `${depth}rem` } : undefined}
              >
                {referenceLabel(reference.collection, row)}
              </span>
              {reference.account && row.username ? (
                // A sign-in is told apart by its username, as two
                // people may share a name.
                <span className='shrink-0 font-mono text-xs text-muted-foreground'>
                  {text(row.username)}
                </span>
              ) : null}
              {userRolesLabel(reference.collection, row, t) ? (
                // Who a person is in IT — the permission sets they hold —
                // since picking a 负责人 or an approver picks a role too.
                <span className='shrink-0 text-xs text-muted-foreground'>
                  {userRolesLabel(reference.collection, row, t)}
                </span>
              ) : null}
              {classified && classifierOf(row) ? (
                <span className='shrink-0 text-xs text-muted-foreground'>
                  {classifierOf(row)}
                </span>
              ) : null}
              {detailOf(row) ? (
                <span className='shrink-0 text-xs text-muted-foreground'>
                  {detailOf(row)}
                </span>
              ) : null}
              {reference.collection === 'categories' && row.appliesTo ? (
                // A category's device type, so the right kind is obvious
                // before picking.
                <span className='shrink-0 text-xs text-muted-foreground'>
                  <AssetTypeBadge value={row.appliesTo} />
                </span>
              ) : null}
            </CommandItem>
          ))}
        </CommandGroup>
        {onCreate ? (
          // Pinned under the list (2026-10-28): opened on the whole list,
          // a picker put 新建 forty rows down, out of sight.
          <div className='sticky bottom-0 bg-popover'>
            <CommandSeparator />
            <CommandGroup>
              <CommandItem
                value='__create__'
                onSelect={() => {
                  onClose();
                  onCreate(search.trim());
                }}
              >
                <Plus />
                <span className='min-w-0 flex-1 truncate'>
                  {createLabel ?? t('actions.create')}
                  {search.trim() ? ` “${search.trim()}”` : ''}
                </span>
              </CommandItem>
            </CommandGroup>
          </div>
        ) : null}
        {reference.filterHint ? (
          <p className='border-t border-border px-3 py-2 text-xs text-muted-foreground'>
            {t(reference.filterHint)}
          </p>
        ) : null}
      </CommandList>
    </Command>
  );
}
