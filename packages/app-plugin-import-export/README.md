# @nocobase/app-plugin-import-export

CSV import and export for the collections an application registers. The import is a three-step wizard (choose a file, map its columns and validate every row against the plugin's rules and the application's own, then write the rows that pass) with a report of each failed line and a download of them; the export answers a list's current filter with the columns the caller may read. Files are written and read in the reader's language: the browser writes the export's header and values with the application's labels, and an import accepts those labels back. The plugin reads and checks the files; the application authorizes each request and writes every record through its own services. It started in NocoITAM and keeps no ITAM-specific names, so other applications can register their own collections unchanged.

## Using it

Register the plugin, register each collection from a server provider's `boot()` through `importExportToken`, and render `ImportExport` on the list. The plugin's skill, [`skills/nocobase-app-plugin-import-export`](skills/nocobase-app-plugin-import-export/SKILL.md), describes the contract, the routes under `/api/importExport` and a complete example.

The CSV writer prefixes text starting with `=`, `+`, `-`, `@`, tab, carriage return or line feed with an apostrophe so spreadsheets treat it as text. If the text already has apostrophes before one of these characters, the writer adds one more. On import, the reader removes exactly one protective apostrophe before matching records and converting numbers. This preserves phone numbers such as `+86 13800000000`, literal apostrophes and decimal text such as `-12.50`. Numeric values stay numeric. When preparing a CSV by hand, write `''+86` to import the literal value `'+86`.

## Public exports

| Export                              | What it is                                                              |
| ----------------------------------- | ----------------------------------------------------------------------- |
| `./server`                          | The server plugin: the registry provider and the routes.                |
| `./server/tokens`                   | `importExportToken` and the registration, import and report types.      |
| `./server/csv`                      | `parseCsv()`, `toCsv()` (UTF-8 BOM) and `csvCell()` for a single field. |
| `./client`                          | The client plugin, which registers the component's translations.        |
| `./client/components/import-export` | `ImportExport`, the toolbar button and the wizard.                      |

## Verification

```bash
pnpm --filter @nocobase/app-plugin-import-export lint
pnpm --filter @nocobase/app-plugin-import-export typecheck
pnpm --filter @nocobase/app-plugin-import-export test
pnpm --filter @nocobase/app-plugin-import-export build
```
