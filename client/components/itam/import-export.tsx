import { ImportExport as PluginImportExport } from '@nocobase/app-plugin-import-export/client/components/import-export';
import { useTranslation } from '@nocobase/i18n/client';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, type ReactElement } from 'react';

import { ChunkBoundary } from '#components/chunk-boundary';
import type { FieldDefinition } from '@/lib/itam/fields';
import { errorMessage, formatDate } from '@/lib/itam/format';
import { useCollectionPermissions } from '@/lib/itam/permissions';
import { PO_LINE_IMPORT_FIELDS } from '@/lib/itam/procurement';
import { translateServerMessage } from '@/lib/itam/server-errors';

/**
 * Collections that offer the import wizard; the server's `IMPORT_SPECS`
 * (`server/providers/itam/imports.ts`) says what each one reads.
 */
const IMPORTABLE: ReadonlySet<string> = new Set([
  'devices',
  'purchaseOrders',
  'stockItems',
  'entitlements',
  'manufacturers',
  'vendors',
  'categories',
  'models',
  'softwareProducts',
  'locations',
  'departments',
  'people',
]);

/** Fields an import reads that are not the list's own (a purchase order's lines). */
const IMPORT_ONLY_FIELDS: Readonly<Record<string, readonly FieldDefinition[]>> =
  { purchaseOrders: PO_LINE_IMPORT_FIELDS };

/**
 * Import and export for one ITAM list, through the import-export plugin
 * (2026-12-10): ITAM supplies the permissions and what the reader calls
 * things — the fields by their labels, options by theirs, dates as the
 * pages show them, the services' refusals in the reader's language — and
 * refreshes its lists after an import; the plugin owns the wizard, the CSV
 * and the routes. An exported file reads back in, since the import takes
 * the same labels. The export carries only the columns the caller may
 * read; the import goes through the same services as the forms.
 */
export function ImportExport({
  collection,
  exportQuery,
  columns,
  fields = [],
}: {
  readonly collection: string;
  /** The current list filter, so the export matches what the user sees. */
  readonly exportQuery: Readonly<Record<string, string | undefined>>;
  readonly columns?: readonly string[];
  /** The list's field definitions, which name the fields and their options. */
  readonly fields?: readonly FieldDefinition[];
}): ReactElement | null {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const permissions = useCollectionPermissions(collection, [
    'read',
    'create',
    'update',
    'export',
  ]);
  const byKey = useMemo(
    () =>
      new Map(
        [...fields, ...(IMPORT_ONLY_FIELDS[collection] ?? [])].map((field) => [
          field.key,
          field,
        ]),
      ),
    [collection, fields],
  );
  if (!permissions.read) return null;
  const fieldLabel = (key: string) => {
    const field = byKey.get(key);
    return field
      ? t(field.label)
      : t(`fields.${key.replace(/Id$/, '')}`, { defaultValue: key });
  };
  const valueLabel = (key: string, value: unknown): string | undefined => {
    if (typeof value === 'boolean')
      return t(value ? 'common.yes' : 'common.no');
    const field = byKey.get(key);
    if (!field) return undefined;
    if (field.options) {
      const label = (option: unknown) => {
        const match = field.options?.find((entry) => entry.value === option);
        return match ? t(match.label) : String(option);
      };
      return Array.isArray(value) ? value.map(label).join('; ') : label(value);
    }
    // As the list's cells show it: a moment (`…At`) with its time.
    if (field.type === 'date' && value)
      return formatDate(value, field.key.endsWith('At'));
    return undefined;
  };
  return (
    // The plugin loads its wizard when an import starts (2026-12-19): a
    // chunk a release removed reloads the page once, and after that shows
    // the reload card here instead of blanking the page.
    <ChunkBoundary>
      <PluginImportExport
        collection={collection}
        exportQuery={exportQuery}
        columns={columns}
        // A purchase order's lines, as its import reads them.
        lineExport={collection === 'purchaseOrders'}
        canExport={Boolean(permissions.export)}
        canImport={
          IMPORTABLE.has(collection) &&
          Boolean(
            permissions.create ||
            (collection !== 'purchaseOrders' && permissions.update),
          )
        }
        fieldLabel={fieldLabel}
        // A collection's menu name (供应商, 部门); `references` names the
        // records that point at one, so it says 子部门 and has no vendors.
        collectionLabel={(name) =>
          t(`navigation.${name}`, {
            defaultValue: t(`references.${name}`, { defaultValue: name }),
          })
        }
        valueLabel={valueLabel}
        // A service's refusal, in English from the server, worded as the
        // forms word it.
        problemLabel={(problem) => translateServerMessage(problem.message)}
        errorMessage={(error) => translateServerMessage(errorMessage(error))}
        onImported={() =>
          void queryClient.invalidateQueries({ queryKey: ['itam'] })
        }
      />
    </ChunkBoundary>
  );
}
