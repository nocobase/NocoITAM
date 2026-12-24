---
name: nocobase-app-plugin-import-export
description: Add CSV import (a file → mapping → validation → commit wizard with a failed-rows report) and CSV export of a list's current filter to an application's own collections with @nocobase/app-plugin-import-export. Use when an application needs people to bulk-load or download its business records as CSV, or when changing which fields a collection imports, how its references resolve or who may import or export it. Not for Excel files, for scheduled or background data syncs, or for collections the application does not write through its own services.
---

# Record import and export

The plugin reads and checks CSV files and writes CSV exports; the application keeps its data. An application registers each collection it offers with a server Token, and renders one client component on the collection's list. Every write goes through hooks the application supplies, so its own services, rules and history apply.

## Prerequisites

- Register the plugin's server and client entries: `pnpm nocobase plugin register @nocobase/app-plugin-import-export`. The client entry only carries the component's translations.
- The authentication plugin must be registered. When the authorization plugin is registered too, its context is set on the request before the collection's `authorize` runs.

## Register a collection on the server

From a server provider's `boot()`, resolve `importExportToken` from `@nocobase/app-plugin-import-export/server/tokens` and call `register()` once per collection. It returns a `release()` function: keep it and call it from the provider's `shutdown()`, so a restart or reload can register the collection again. A collection has a camelCase `name` (its path segment), an `authorize(request, action)` hook, and an `import`, an `export` or both. Read [the registration contract](references/registration.md) for every hook, the grouped import and a complete example.

- `authorize(request, 'import' | 'export')` runs before the request body or filter is read. Refuse with an `ApiError` (or any error carrying a 4xx `status`, such as the authorization plugin's denial); return what the other hooks need, such as the caller and their record scope. The plugin decides nothing on its own.
- `import.fields` lists each field's key, type (`text`, `number`, `boolean`, `date`, `enum`, `reference`, `list`), whether it is required, the header aliases that map to it and, for a reference, the collection its `lookup(collection, access)` hook names.
- `import.match` names the fields that identify an existing record; `existing(match, access)` returns those records' ids and values, and a matching row calls `update` instead of `create`.
- `import.group` builds one record from several rows (a document with lines); `createGroup(header, lines, access)` must write the document and all its lines in one transaction, or nothing — a document written in steps that is deleted again on failure still uses up whatever it allocated, such as a document number.
- `import.check(values, access, id?)` and `checkGroup(header, lines, access)` run the application's own rules when the file is validated, without writing, so a row its service would refuse is reported before anything is written. A check that cannot be stated apart from the write can write in a transaction it then rolls back. Without them, those rules show only at commit.
- `export.lines(request, access)`, for a collection with a grouped import, answers one row per line of each document the filter selects, in the columns that import reads; pass `lineExport` to the component to offer it in the export menu (`GET exports/{collection}?layout=lines`).
- `export.rows(request, columns, access)` returns the records the request's own filter selects and only the columns the caller may read, references as names rather than ids. The client labels the cells; the server sends only the columns `rows` answered.

## Render the component

Import `ImportExport` from `@nocobase/app-plugin-import-export/client/components/import-export` and place it in the list's toolbar. Pass `collection`, the list's filter as `exportQuery` (the application's own query parameters, which `export.rows` reads), the visible `columns` (given, the export offers those columns or every field the caller may read; left out, it exports every field), `canImport` and `canExport` from the application's permissions, and `onImported` to refresh the list. With both allowed it shows one Import / export button whose menu holds the export choices and the import; with one, that one's own button; with neither, nothing. The server checks again.

Pass what the reader calls things, from the application's translations and field definitions, so files are in their language both ways:

- `fieldLabel(key)` and `collectionLabel(name)` name the fields and collections in the wizard, the export's header and the problems; a column headed by a field's label maps to it.
- `valueLabel(field, value)` writes an option's label, a date as the pages show it or `true`/`false` as the application words them in the export, and an import reads those labels back. Answer `undefined` to keep the value.
- `problemLabel(problem)` words a `rejected` problem — a refusal of the application's, sent in English — the way its forms word that refusal; `errorMessage(error)` words a failed request.

A row's problems are codes (`required`, `notANumber`, `notADate`, `notAnOption`, `unknownItems`, `noMatch`, `ambiguous`, `duplicate`, `conflict`, `differs`, `groupFailed`, `exists`, `cannotCreate`, `writeFailed`, `rejected`) with the field and the values the wording names; the plugin words all but `rejected` in the reader's language. Counts are records: a grouped import counts each document once, and the error count is the rows with a problem.

## Routes

All routes are under `/api/importExport`, signed in, and decided by the collection's `authorize`: `GET imports/{collection}` (fields and match), `POST imports/{collection}/preview|validate|commit` with `{ csv, mapping?, labels? }` (`labels` is what the reader calls the fields and options, which the client sends), and `GET exports/{collection}` answering `{ data: { fileName, columns, rows } }`, which the client writes as CSV with a byte order mark. An unregistered collection, or one without that direction, answers `404`.

## Verification

- Import a file with a valid row, an invalid row, a row the application's service refuses and, for a `match` collection, an existing record: validate reports each line's problem in the reader's language, commit creates and updates through the application's services, and the failed rows download as CSV.
- Export a list, open the file in a spreadsheet (names intact, headers and values in the reader's language), then import that file back unchanged.
- Call each route without a session (`401`) and as someone `authorize` refuses (`403`), and confirm nothing was written.
- Export under a filter and as a role that cannot read a column: the file holds those records and not that column.
