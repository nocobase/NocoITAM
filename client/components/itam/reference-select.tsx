import { useTranslation } from '@nocobase/i18n/client';
import { ChevronsUpDown, SearchIcon, X } from 'lucide-react';
import { Suspense, useState, type ReactElement } from 'react';

import { ChunkBoundary } from '#components/chunk-boundary';
import { lazyChunk } from '#lib/chunk-reload';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon } from '@/components/ui/input-group';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useItamList, useItamRecord, type ItamRecord } from '@/lib/itam/api';
import type { ReferenceTarget } from '@/lib/itam/fields';
import { masterDataByName } from '@/lib/itam/master-data';
import { referenceLabel, referencePath } from '@/lib/itam/references';
import { treePathLabel } from '@/lib/itam/tree';
import { cn } from '@/lib/utils';

/**
 * The list a picker opens, with its search and command menu (cmdk), in a
 * chunk of its own (2026-12-19): a form or a filter shows many pickers and
 * opens few of them, and the menu was 50 KB of every page that had one.
 */
const ReferenceOptions = lazyChunk(
  () => import('./reference-select-options.js'),
);

export interface ReferenceSelectProps {
  readonly reference: ReferenceTarget;
  readonly value: string | null | undefined;
  /** The chosen record travels with its id so a form can derive other fields from it. */
  readonly onChange: (value: string | null, record?: ItamRecord) => void;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  /** The form needs an answer: it is changed for another, never emptied. */
  readonly required?: boolean;
  /** Excluded from the options (a record cannot be its own parent). */
  readonly excludeId?: string;
  readonly id?: string;
  readonly className?: string;
  /** Open the list immediately, e.g. when editing a field in place. */
  readonly defaultOpen?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  /** What the search box starts with (an unmatched line's own wording). */
  readonly initialSearch?: string;
  /**
   * Offers 新建… at the foot of the list, for a record that is not on the
   * books yet; it is handed what was typed, to start the new record's name
   * with. Leave it out where the reader may not create one.
   */
  readonly onCreate?: (search: string) => void;
  /** The 新建… entry's label, e.g. 新建型号. */
  readonly createLabel?: string;
}

/** A searchable single-select that queries the server as the user types. */
export function ReferenceSelect({
  reference,
  value,
  onChange,
  placeholder,
  disabled,
  required = false,
  excludeId,
  id,
  className,
  defaultOpen = false,
  onOpenChange,
  initialSearch = '',
  onCreate,
  createLabel,
}: ReferenceSelectProps): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const [search, setSearch] = useState(initialSearch);
  const changeOpen = (next: boolean) => {
    // What the last search was for is done with; the wording the field
    // starts from is not.
    if (next) setSearch(initialSearch);
    setOpen(next);
    onOpenChange?.(next);
  };
  const path = referencePath(reference.collection);
  // Trees (categories, locations, departments) are shown whole and indented
  // by depth; flat collections page through search results.
  const tree = Boolean(masterDataByName(reference.collection)?.tree);
  const selected = useItamRecord<ItamRecord>(path, value ?? undefined);
  // A chosen tree node reads with its ancestors: 技术部 › 研发.
  const treeNodes = useItamList<ItamRecord>(
    path,
    { pageSize: 'all' },
    { enabled: tree && Boolean(value) },
  );
  const selectedLabel = value
    ? tree && treeNodes.data
      ? treePathLabel(treeNodes.data.data, value) || '…'
      : selected.data
        ? referenceLabel(reference.collection, selected.data)
        : '…'
    : undefined;

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            variant='outline'
            role='combobox'
            aria-expanded={open}
            disabled={disabled}
            // The field border (`--input`), as an input and a select have,
            // not the outline button's lighter one (2026-10-16).
            className={cn(
              'w-full justify-between border-input font-normal',
              !value && 'text-muted-foreground',
              className,
            )}
          />
        }
      >
        <span className='truncate'>
          {selectedLabel ?? placeholder ?? t('common.select')}
        </span>
        <span className='flex items-center gap-1'>
          {value && !disabled && !required ? (
            <X
              className='size-3.5 opacity-60 hover:opacity-100'
              aria-label={t('common.clear')}
              onClick={(event) => {
                event.stopPropagation();
                onChange(null);
              }}
            />
          ) : null}
          <ChevronsUpDown className='size-3.5 opacity-50' />
        </span>
      </PopoverTrigger>
      {/* At least wide enough for a device's number, name and kind on one
          line (2026-10-23); wider still with a wider field. */}
      <PopoverContent
        className='w-(--anchor-width) max-w-[calc(100vw-2rem)] min-w-80 p-0'
        align='start'
      >
        {/* A chunk a release removed reloads the page once; after that the
            reload card shows in the popover and the form keeps its input. */}
        <ChunkBoundary>
          <Suspense
            fallback={
              <ReferenceSearchPlaceholder
                search={search}
                onSearchChange={setSearch}
              />
            }
          >
            <ReferenceOptions
              reference={reference}
              value={value}
              required={required}
              onChange={onChange}
              excludeId={excludeId}
              tree={tree}
              search={search}
              onSearchChange={setSearch}
              onClose={() => changeOpen(false)}
              onCreate={onCreate}
              createLabel={createLabel}
            />
          </Suspense>
        </ChunkBoundary>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The search box while the list's chunk loads the first time, drawn as the
 * list's own (`CommandInput`) and holding the same search: what is typed
 * in that moment carries over instead of being lost (2026-12-19).
 */
function ReferenceSearchPlaceholder({
  search,
  onSearchChange,
}: {
  readonly search: string;
  readonly onSearchChange: (search: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div aria-busy>
      <div className='p-1 pb-0'>
        <InputGroup className='h-8! rounded-lg! border-input/30 bg-input/30 shadow-none! *:data-[slot=input-group-addon]:pl-2!'>
          <input
            // Focus belongs in the search as soon as the popover opens.
            autoFocus
            className='w-full text-sm outline-hidden'
            placeholder={t('common.searchPlaceholder')}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
          />
          <InputGroupAddon>
            <SearchIcon className='size-4 shrink-0 opacity-50' />
          </InputGroupAddon>
        </InputGroup>
      </div>
      <p className='px-3 py-6 text-center text-sm text-muted-foreground'>
        {t('common.loading')}
      </p>
    </div>
  );
}
