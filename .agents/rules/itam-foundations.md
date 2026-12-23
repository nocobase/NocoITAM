# ITAM: server and data foundations

Read this before writing a service, a route, a transaction, a query on dates or JSON, a notification, an import or export, a record lifecycle, or anything that reads `config.yml`.

Moved from `AGENTS.md` with template 1.0.0-beta.67, which keeps that file small; each rule is as it was written, with the date it was decided.

- **Every route declares itself** (2026-12-11): each `/api/itam/*` route
  carries a `describeRoute()` through the helpers in
  `server/routes/itam/http.ts` — `const docs = itamApi('ITAM <area>')`, then
  `docs.read(...)`, `docs.closedRead(...)` or `docs.write(...)` — and sits
  behind `itamAccess(app.container)`, never `auth.required()` alone.
  `docs.read` opens a GET to Asset Steward's runs: it adds `runToken` to the
  route's security and maps the route to a CLI command and an action —
  `itam.<collection>/read` from `READ_ACTIONS` in
  `server/providers/itam-agents/actions.ts`, or `VIEW_ACTION` where one path
  serves many Collections (master data). `itamAccess` accepts the scoped run
  credential only on such a route, and refuses a run whose agent does not
  hold the route's action (`ACTION_NOT_ALLOWED`); `gate.ts` gives a run the
  read actions only when its agent holds `VIEW_ACTION` and the person holds
  read on that Collection, so a run reads at most what its person reads, and
  the route's own permission check still applies. `docs.closedRead` keeps a
  GET from runs with an `x-agent-read-opt-out` reason: settings, the
  person's own inbox and counts, pickers, lifecycle and delete-impact
  helpers. `docs.write` is every POST, PUT, PATCH and DELETE: closed to run
  credentials (`CREDENTIAL_NOT_ACCEPTED`) and kept off the CLI — an agent
  changes records only through a plan the person confirms. A new route picks
  one of the three; `pnpm nocobase openapi check` (in `pnpm check`) and
  `tests/server/cli-actions.test.ts` fail on a route that declares nothing,
  and `tests/server/itam-agent-reads.test.ts` covers the run path. ITAM's
  handlers still answer errors with their own `{ code, message }` body,
  documented as `ItamError`.

- **A record lifecycle** (2026-10-18):
  disposals and, since 2026-10-19, purchase orders, repairs, stocktakes and
  devices move only through
  `@nocobase/lifecycle` — the definitions in `server/lifecycles/`, the one
  runtime in
  `server/providers/itam/lifecycles.ts`. A service fires the transition
  inside its own transaction (`transaction: connection`) and writes what the
  move carries along beside it; nothing else writes the state (`status`, or a
  repair's `result`),
  `statusChangedAt` or `lifecycleVersion`. A guard reads other tables through
  the services factory's handle, never `database.query()`. An effect reads
  what it needs from the transition's input, and notifies through
  `notifier.deliver()`, which throws so the run is retried. Refusals reach the
  routes through `lifecycleRefusal()` as the `BUSINESS_RULE` codes they always
  had. Deleting such a record deletes its rows in `lifecycleTransitions` and
  `lifecycleEffectRuns`; the demo lists both as dependents. Read the
  development guide's `references/lifecycle.md` before adding the next one.
  Why: each move used to read the record, check its status in memory and
  write the new one unconditionally, safe only under SQLite's single
  connection, and a failed notification was logged and dropped. The runtime
  writes the state, a version and a log entry in one conditional update, so
  two decisions at once leave one refused with `CONFLICT` on any database,
  and runs effects after commit, retried and recorded in
  `lifecycleEffectRuns`. Not adopted: people (state derived from dates),
  entitlements and sync differences (computed views), agent runs and plans
  (already conditional updates).
- A device's moves (2026-10-19, `server/lifecycles/devices.ts`) are the
  device service's alone: repairs, disposals, stocktakes, receiving, the
  demo and the assistant call `devices.transition()`, `correctStatus()` and
  the other operations, never the runtime, because the holder, the ledger
  and the timeline move with the state. Where each may start is still
  `OPERATION_FROM`, which the definition is built from and the assistant's
  plans check; change it there. A device is created through the runtime
  (`$create`, always 库存中), and the demo puts a stranded device back with
  a correction, not a write.
- A request's approver range (cards of 设置 → 基本设置 since 2026-12-22, when
  the 流程 tab and its flowcharts went; disposals 2026-10-18, purchase
  orders 2026-10-19) is its lifecycle's `approverRange` parameter, not an
  `itamSettings` key — one group per kind (`server/lifecycles/approver-range.ts`),
  frozen per request since 2026-11-23 (above).
  Who holds what — permission set members, an operation's holders, a range's
  candidates — is `server/providers/itam/approvers.ts`, keyed by the kind of
  request (`approversFor`, `mayApprove`), which the users route, both
  services and the settings page share. A new kind with an approval adds
  itself to its `SUBJECTS`. It is read
  before a transaction opens: permission sets are read through the
  authorization plugin, never on SQLite's one connection.
- **Lifecycle versions and snapshots** (2026-11-23, `@nocobase/lifecycle`
  0.1.0-beta.6). Each definition declares `key` (= its name), `version: 1`,
  `collection` and `definitionField: 'lifecycleDefinition'`
  (`server/lifecycles/definition-field.ts`); every row of the five tables
  holds its definition's name (`202611230001_lifecycle_definition_bindings`
  bound them all, since every row is a lifecycle record, `$create` or not).
  Only `runtime.create()` writes the field: each service keeps it among its
  `LIFECYCLE_FIELDS`, and a record is created through the runtime only — the
  demo's historical orders too (`procurement.recordCompleted()`). A service
  fires on the definition the record is bound to (`boundLifecycleIn()` in
  `lifecycles.ts`, inside its transaction), a route outside one asks
  `runtime.boundLifecycle()`. A change to a definition's behavior or its
  parameters is a new version beside it (`references/lifecycle-versions.md`),
  never an edit of version 1. The approver range is no longer read live: a
  disposal or order freezes the range in force into its parameter snapshot
  when it is created, its submission and its approver picker
  (`filter[recordId]`) read that, and 设置 → 基本设置 saves the lifecycle's one
  configuration under the lifecycle's name (`configurationGroup()`), which
  only requests created afterwards take.
  `202611230002_lifecycle_parameter_snapshots` moved the saved ranges there
  and gave every existing request a snapshot: from its creation's recorded
  usage (`recoveredFrom`), or the range at upgrade (`origin: 'upgrade'`).
- `202610180001_disposal_lifecycle` was corrected after it was merged
  (2026-10-16), the one exception to "a merged migration is history": its
  backfill wrote `updatedAt` as it reads back (local text) into the zoned
  `statusChangedAt` and failed on every database that had a disposal, so no
  such database had run it, and a later migration could not have helped. The
  schema it makes is unchanged; a database that ran it while it had no
  disposals reports checksum drift, which `pnpm nocobase db repair` clears.
  A backfill into a `datetimeTz` field passes a `Date`.
- Inside `database.transaction(async (connection) => …)` every read and write,
  including calls into other services, must go through `connection.query`. The
  SQLite pool holds one connection, so a read through `database.query()` while
  a transaction is open waits forever. Services that may run inside a
  transaction accept an optional `connection`.
- A datetime can read back as a driver `Date` or local text
  (`YYYY-MM-DDTHH:mm:ss.SSS`). On the server use `parseDbDateTime()` for
  either form and derive month and year boundaries from the local calendar
  (2026-12-17). A `datetimeTz` string is UTC with `Z`.
  Format dates through `client/lib/itam/format.ts`
  (which still accepts the epoch milliseconds beta.22 wrote), never
  `String(value)`. Compare one in a query through `dbDateTime()` in
  `server/providers/itam/dates.ts` so the bound value matches the local
  text stored in SQLite. Migration `202609230006_normalize_legacy_datetimes`
  rewrote the epoch values an upgraded database still held, because SQLite
  compares the two forms as text and sorted every legacy value first.
- A JSON field is encoded by the query layer itself since template beta.43, so
  a write passes the value — `set({ data: row.data })`. A `JSON.stringify`
  before the write stores the JSON of the JSON: the reads parse a string
  defensively and look right, while a JSON condition can never match. The read
  side hands back the decoded value; the tolerant `typeof value === 'string'`
  helpers stay only for rows written before this was fixed.
- `better-sqlite3` must stay at 13.x: 12.x aborts Node 24 with
  `RemoveEnvironmentCleanupHook` assertions during garbage collection.
- A service that performs another domain's step inside its own transaction
  calls that service's `*Within(connection, …)` variant (or passes the
  optional trailing `connection`) with `unrestricted(collection, action)`
  conditions: the route already authorized the outer operation, and a nested
  `database.transaction` would deadlock on the single SQLite connection.
- Notifications go through `itamNotifierToken` after the transaction
  committed; it never notifies the actor, never throws, and needs the
  `notification.channels` in-app entry in `config.yml` to deliver. Every
  message is built by `itamMessages` (`notification-messages.ts`) and carries
  its template's id, `kind`, which the settings page counts sends by; a new
  one also needs its entry in `notification-templates.ts` and its words in
  every language (2026-12-23). The inbox refuses an empty body, so a message
  built from somebody's optional words needs a sentence for when there are
  none. The approvals plugin's own templates are
  listed there too, and ITAM never sends them.
- `pnpm` 11 prints "Already up to date" on stdout before a script runs; a
  script whose stdout another program parses must pass `--silent`.
- CSV in and out runs on the import-export plugin, `packages/app-plugin-import-export`
  (2026-12-10, extracted from ITAM so NocoCRM can take it): the plugin owns
  the CSV, the preview / validate / commit pipeline, the routes under
  `/api/importExport` and the wizard; ITAM registers its collections with it in
  `server/providers/itam/import-export.ts` from `ItamProvider.boot`, and
  `shutdown` releases them. Every
  listable collection exports (`read` and, where declared, `export`, readable columns,
  references as names); an importable one is an entry in `IMPORT_SPECS`
  (`imports.ts`) naming its fields, header aliases and the reference
  collections resolved by name, plus its name in `IMPORTABLE`
  (`client/components/itam/import-export.tsx`). Since 2026-12-23 a new row
  requires `create` and a matched row requires `update` in scope. Match only
  on readable rows and fields. `createItamImports` writes each row through the domain
  services. The client's `ImportExport` wraps the plugin's
  component of the same name with ITAM's permissions, labels and query refresh,
  so a new collection needs no client code. Keep ITAM's names out of the
  plugin; a change there is shared with every application that takes it.
  A spec with `group` builds one record from several rows — purchase
  orders do, one row per line: `by` names the column the rows share (the
  file's own order number; the application still assigns its own), `lines`
  maps row fields to the child input's keys, and every other field takes
  the first value a row of the group states, where a later row may leave it
  empty or repeat it but not contradict it (2026-12-17); the spec's
  defaults fill only what no row states. A grouped import creates only — there is no key to match
  an existing document on — and a group whose row fails is not written at
  all, because an order missing one of its lines is wrong in a way nobody
  sees. Its `createGroup` is `procurement.createWithLines`: the order and
  its lines in one transaction, the lines under `unrestricted()` since the
  route authorized `create` and the draft is the one this call created. A
  refused line rolls the order back and spends no order number (creating
  then deleting did, 2026-12-10).
  Validation runs ITAM's own rules too, through the plugin's `check` /
  `checkGroup` (2026-12-10): master data through `masterData.checkCreate`
  (`create`'s checks, without writing); devices, stock and entitlements by
  `createWithin` in a transaction that is then rolled back; purchase orders
  by `createWithLines` with `dryRun`, then each line alone to say which
  lines the service refuses. A row matching an existing record is checked
  by its write. Files are in the reader's language both ways: the client
  passes the list's `fields` so headers, options, dates and yes / no use
  the app's labels, the import reads those labels back, and a service's
  refusal (`rejected`) is worded through `translateServerMessage`.
  The export menu offers the list's columns or every readable field (less
  `id` and `path`); purchase orders also export by line (`orderLines` in
  `import-export.ts`): one row per line in the import's columns, so the
  file imports back as new orders, with the caller's line field access
  (a role without cost access gets no unit price).
- Files under `public/` are served at the application base path; reference
  them with `resolveAppUrl('/samples/…')`, never a literal `/main/…`.
- Datetime columns are text since the sqlite driver became
  `@nocobase/db-sqlite`: a `Date` bound into a comparison matches nothing and
  raises no error. Compare through `dbDateTime()` in
  `server/providers/itam/dates.ts`; `tests/support/test-database.ts` registers
  the driver explicitly because it builds a manager without the application.
- `maybeDecide()` in `server/routes/itam/http.ts` answers `undefined` instead
  of refusing, for a route that reads several collections and must leave out
  the ones this caller cannot read rather than refuse the whole answer (the
  recovery endpoint does this per owned collection).
- A calendar date is local. `isoDate()` / `today()` in
  `server/providers/itam/dates.ts` format one in the server's zone; the client
  has `todayIso()` in `client/lib/itam/format.ts`. `toISOString().slice(0, 10)`
  is UTC, so east of UTC it writes yesterday until mid-morning — a receipt
  entered at 00:30 in Shanghai was recorded on the previous day, in
  `receivedAt`, `orderedAt`, a leaver's date, every reminder horizon and the
  report ranges (fixed 2026-09-27; `tests/logic/dates.test.ts` pins it).
  `addDays` / `addMonths` stay pure arithmetic on the string.
- Nothing this application writes into a record is English prose. An
  operation that happens because of another record carries `sourceLabel`
  beside `sourceType` / `sourceId` (`HistorySource`), so a device's status
  change names the audit that corrected it and links there
  (`statusChangeByAudit`, the way a disposal's does).
- Notifications take one message per channel: ITAM sends
  `messages: { 'in-app': { to, title, body, target } }`, and `config.yml`
  names that channel under `notification.channels` as a map entry.
- A secret in `config.yml` is written there as a value, never as `${NAME}`:
  nothing expands that, so the placeholder is stored and sent as the key
  itself, and a provider answers 401 with a value ending in `}`. To take a
  key from the environment, run
  `pnpm nocobase config set --from-env ai.llmServices.<service>.options.apiKey=<VARIABLE>`,
  which reads the variable and writes the value into the gitignored
  `config.yml`. `config.example.yml` still shows `${RESEND_API_KEY}` under
  `notification`, which is as unexpanded as any other.
- A file Repository is bound to a Policy; the attachment routes pass a
  permissive one because they authorize every call against the owner record
  first (`server/routes/itam/attachments.ts`).
- Keep client filters in `ListOptions.filter` and fixed view or related-list
  predicates in `serverFilter` (2026-12-17). A permission set may hide a
  view's grouping field. The view and its count must still use that field,
  while a client cannot filter, search or sort by its hidden value.
- A child collection's fields are governed by that collection's own decision,
  not the parent's: `PUT /itam/purchase-orders/:id/lines` authorizes `update`
  on `purchaseOrders` and separately decides `read` on `purchaseOrderLines`,
  which `setLines` uses as the line fields' limit. A field the caller cannot
  read is refused when they state a value and left untouched when they send
  the null their client puts in place of the value it never received —
  otherwise a role without cost access zeroes every unit price each time it
  edits the lines. Reading them is the same decision: `GET` and `PUT` on
  `/lines` both answer with each line narrowed to it (keeping `id`), so the
  pages treat a missing `unitPrice` as "no prices here", not as 0.
- When only a price depends on a line's record scope, keep that scope in
  the left join so the receipt stays visible (2026-12-17). In a join
  condition the current query adapter rejects `IN` with a subquery and
  emits `EXISTS ((SELECT …))`, which SQLite rejects. For a unique line ID,
  use a scalar subquery as in `server/providers/itam/purchase-history.ts`.
- One act writes one event. A status move that an operation already
  described — `approvals.request` / `withdraw` / `decide` write
  `approvalRequested`, `approvalWithdrawn`, `approvalApproved` with its
  comment — passes `summary: null` to `setStatus`
  (`domain-record.ts`, and procurement's own copy), which then logs only the
  field change. A second `statusChange` event says the same thing again as
  its own timeline line, and the reader looking at the top one concludes the
  comment was never recorded. `summary: null` is only for a writer that has
  already recorded the act; a transition nobody else described keeps its
  summary.
- **Database drivers** (2026-12-15). `@nocobase/db-sqlite` and
  `@nocobase/db-postgres` are `dependencies`, PostgreSQL for the Docker
  image, whose installer runs PostgreSQL (`build-and-deploy.md`);
  `@nocobase/db-mysql` stays a devDependency. With two drivers in
  `dependencies`, `pnpm nocobase config init` refuses without `--dialect`
  when there is no terminal, so everything that runs it unattended names the
  dialect: the READMEs `--dialect sqlite`, the installer `--dialect postgres`.
  A MySQL deployment runs `config init --dialect mysql` in the source tree,
  which moves that driver into `dependencies`.
- **Every query runs on SQLite, PostgreSQL and MySQL** (2026-10-25). The
  application is developed on SQLite, which forgives what the others refuse;
  `NOCOBASE_TEST_DB_DIALECT=postgres` (or `mysql`) runs the tests on a server
  (`tests/support/test-database.ts`) and shows it. What it found:
  - LIKE matches case exactly on PostgreSQL, and the query layer has neither
    ILIKE nor `lower()`. A list's search goes through `listCollection`, which
    on PostgreSQL finds each word's matches through the Repository, ignoring
    case, first (`caselessMatches`); a search written elsewhere does the
    same or matches case.
  - An uploaded file's id (`itamFiles.id`) is a UUID column on PostgreSQL,
    which refuses other text with an error rather than finding no row: an id
    from a request is checked with `isFileId` first. A link's `fileId` is
    text, and PostgreSQL does not compare text with a UUID, so the two are
    queried apart, never joined or compared in one statement.
  - PostgreSQL refuses a NUL character in text: an id that matches nothing
    is `''`, not `'\u0000'`.
  - A test's fixtures follow the column types: file ids from `uuidOf()`
    (`tests/support/ids.ts`), and a test's own time limit through
    `timeLimit()` so it holds on a server.
- **Test databases are copies, in memory** (2026-12-18). `createTestDatabase()`
  copies one migrated template (`template: true`) instead of applying the
  migrations again for every test, and `vitest.config.ts` puts the SQLite
  files in `/dev/shm` when the machine has it. Migrating each test took about
  ten seconds and every committed write waited for the disk; together they
  were most of the suite's time (a run went from 33 to 5 minutes). A test that
  needs the migrations themselves still has `db.migrator` to roll back and
  apply again on its own copy. Seeds stay per test: they read the locale from
  the environment and write pictures into the worker's own file store.
