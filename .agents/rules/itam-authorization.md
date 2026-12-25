# ITAM: authorization and roles

Read this before changing a grant, a resource, a page grant, a permission set or what a role may do.

Moved from `AGENTS.md` with template 1.0.0-beta.67, which keeps that file small; each rule is as it was written, with the date it was decided.

- Template beta.43 brought page authorization: an App page with no rule of
  its own checks a page grant named after its route. Since 2026-09-27
  `client/routes.ts` maps the app tree through `withPageGrants()`, which
  gives **every page with a `navigation` entry** the rule
  `page:<route name>/access` and skips everything else — a detail page and
  its tabs are reached through the list that already checked, and the
  sign-in pages are public. Which pages a role reaches is part of what the
  role is: IT support holds no 报表, so it has no entry for it rather than a
  page of refusals. The seeds have carried these grants since they were
  written (`IT_PAGES`); nothing read them until then, so a
  database seeded earlier is missing whichever pages arrived later —
  `ADDED_PAGES` in `reconcile-grants.ts` tops the seeded sets up at
  start-up, because a seed creates a set once and never touches it again.
  `WITHDRAWN_PAGES` is the other direction, for a page a role should no
  longer reach. A page's route name is the identifier stored
  grants reference, so renaming one migrates data;
  `tests/client/client-routes.test.ts` pins the list. A page grant decides
  what is offered, never what is allowed — every endpoint still enforces its
  own authorization.
- Authorization conditions carry `scope` (`true` or a `FilterAst`) and
  `fieldAccess` rather than `filter` and `fields.input/output`;
  `authz-filter.ts` compiles the scope and `unrestricted()` builds the new
  shape. It compiles every operator the plugin's record access editor offers
  (2026-12-25), the same on SQLite and PostgreSQL: text matching ignores
  case, `$dateBetween` leaves its end out, and a condition that does not suit
  its column (`fieldKind` in `collections.ts`) or carries an invalid value
  matches nothing: a fraction or more than 32 bits for an `integer` column,
  a date db would not store. An operator it does not know still throws; when
  the plugin adds one, add it here.
- A Collection owns `read`, `create`, `update` and `delete` and nothing else.
  This application's own operations (`assign`, `issue`, `approve`, `export`…)
  are resources declared in `server/providers/itam/authz-resources.ts`
  (`ITAM_RESOURCES`, registered with `authz.resources.define`): one
  `itam.<collection>` per Collection that has them, each operation naming the
  Collection it works on as its data scope. A grant is stored as
  `{ type: 'resource', id }`; its policy keeps the discriminator `composite`
  (`{ type: 'composite', scopes: { <collection>: <record access> } }`), which
  is the storage format, not a leftover. They were `type: 'composite'`
  between template beta.49 and 3.0.0-beta.11; the migration
  `202612210001_unified_resource_grants` rewrote the stored grants, and ITAM's
  settings and page grants with them (`settings.*` page ids).
  Asking the Collection for `assign` is answered with
  `UNKNOWN_DATABASE_RESOURCE_OR_ACTION` — a deny, with no error to notice.
  Every decision therefore goes through `decideWith` (routes reach it as
  `decideFor` in `server/routes/itam/http.ts`, the AI tools through
  `ai-bridge.ts`): it asks the resource whether the caller holds the
  operation, reads the Collection's conditions **from that answer's
  `conditions.checks`**, and narrows the response fields to the caller's
  `read` grant. Since authorization 3.0 (2026-12-21) an operation's grants no
  longer join its Collection's, so the former second question to the
  Collection with `params.operation` is refused to everybody but `root`:
  every assign, submit and approve answered 403 while an administrator saw
  nothing wrong. The seeds write through their `splitOperations` helper, and
  a new installation runs every migration before the seeds, so the seed
  `202612210001_unify_seeded_grants` converts what the older seeds wrote.
  `tests/support/test-app.ts` mirrors both halves, so a route that asks the
  wrong resource fails in tests. A route that decides by calling
  `authz.authorize` itself skips all of this: it is how the master-data
  writes returned an empty record until 2026-09-26.
- `reconcile-grants.ts` removes at start the stored `resource` grants nobody
  declares. ITAM's settings item is of the same type as the operations since
  3.0.0-beta.11 and is therefore listed in its `DECLARED_OPERATIONS`; a new
  resource of ITAM's own that is not a Collection's must be added there, or
  the first start deletes its grants.
- Every title this application registers with authorization — an
  `itam.<collection>` resource and each of its operations and data scopes,
  each database Collection, the ITAM settings item and its actions — is a
  `{ key, ns: APP_NS }` key under `admin.authz.*` in `client/locales/admin/index.ts`
  (`collectionTitleOf`, `operationTitleOf` in `authz-resources.ts`), worded as
  the pages word the action (分配, 归还, 标记离职, 导出), the way the Agents
  plugin titles its own. Until 2026-10-16 the operations carried no title and
  the resources a plain English string, so a permission set's 业务操作 tab
  listed `markLeft` and `correctStatus` under PEOPLE and DEVICES in Chinese
  too. A new operation or Collection needs its key in both languages;
  `tests/logic/authz-titles.test.ts` fails without it.
- The role editor is the Authorization plugin's page (System settings →
  角色与权限) and lists every resource registered on the server by itself
  (template 3.0.0-beta.11, 2026-12-21): a new operation needs its entry in
  `collections.ts` and its titles, and the page it is carried out on in
  `PAGE_OF` (`authz-resources.ts`, the resource's `usedOn`). The list the
  application used to keep in `client/pages/settings/permission-workspace.ts`
  is the template's empty, deprecated one. 权限检查 → 配置健康检查 and `pnpm
nocobase authorization check` name a stored grant that no longer applies.
  Collection grants (`main.<collection>` read,
  create, update, delete with their fields) are not in the catalogue the
  editor draws and pass through a save untouched. Page grants are drawn as
  the menu's tree; `itam-settings`, checked by ITAM's settings tabs, is
  named in `client/pages/settings/page-permission-titles.ts` by
  route name (`admin.pages.*`); `tests/client/page-permission-titles.test.ts`
  fails on a page grant without a name. 定时任务 was a page grant
  (`scheduler.schedules`) until 2026-12-09 and is the scheduler's settings
  item (read, manage) since; `reconcile-grants.ts` gives it to whoever held
  the page. Nothing else stored changed: page grant ids, the set keys
  `itam-it-support` / `itam-asset-manager` and their translated titles are
  as they were.
- An `itam.<collection>` operation grants **no readable field of its own**
  (`resourceOf` in `authz-resources.ts` declares `.read([])`). It used to
  grant the Collection's whole field list, reasoning that a response is
  narrowed again by the caller's `read` grant — but `withReadableOutput`
  performs that narrowing by asking the Collection for the caller's plain
  `read` decision, and the operation's own expansion is one of the branches
  that decision is composed from. Granting every field there widened the
  very answer it was meant to be narrowed by, so field-level access was void
  for any role holding an operation on that Collection: IT support read
  `purchasePrice`, `bookValue` and `depreciatedAmount` on every device, and
  the product key and unit price on every entitlement, because they also
  hold `assign` and `export` (found and fixed 2026-09-27). What an operation
  may **write** is still its own grant. The route tests' authorization
  double grants by role and never evaluates a real policy, so this is not
  covered by a test — check it against a running application, by reading a
  list as a role whose `read` excludes a cost field.
- **Dropping or renaming a field needs a migration on the stored grants**
  (2026-10-28, `202610280003_drop_reassignable_from_grants`): the
  authorization plugin checks every stored grant when it starts and refuses
  to start on a field list naming a column that is gone, before
  `reconcileGrants` runs in ITAM's start, so its `RENAMED_FIELDS` alone is
  too late. Test the upgrade by starting the application on a copy of a
  database that has the old grants, not only a fresh one.
- A stored grant states **one field list per action** — `fields: '*'` or a
  list of names, what a read returns and what a write accepts — not the
  pre-beta.43 `{ input, output }` pair. The plugin validates the shape and
  drops a policy it does not recognise, silently: a set written the old way
  grants nothing, and a Collection with no `itam.*` operation to grant it
  through (every master-data table) denies every read with
  `NO_OBJECT_PERMISSION`. `reconcileGrants` rewrites the old shape at start-up
  so an administrator's edits survive, and the seeds write the new one.
  Because a write grant therefore says nothing about what may be read back,
  `decideWith` asks the Collection for the caller's `read` grant and puts its
  fields in `fieldAccess.output` — which is what `outputFields` narrows a
  create or update response with. The test double mirrors the empty output of
  a write decision, so a route that decides without `decideWith` returns an
  empty record in tests.
- Who may hold an operation is read from the permission sets, never from a
  role name: `holdersOf()` in `server/routes/itam/users.ts` backs both
  `/itam/users/approvers` and `/itam/users/repair-owners`, and the same
  reading of the sets (`assignedTo()`) decides who `/itam/users` offers at
  all. Asked with `ids`, such an endpoint is a
  **name lookup** instead and answers regardless — the owner a record already
  holds must read back even when they are not a candidate now (`root`
  belongs to no permission set of this application's).
  Every person a picker offers reads with the permission sets they hold
  (2026-10-06): the three endpoints return `roles` — the key and title of
  each set granting an `itam.*` operation — and `ReferenceSelect` shows
  them beside the name (`userRolesLabel` in `client/lib/itam/user-roles.ts`,
  which translates this application's two sets through `users.roles.*` and
  reads any other by its stored title), since picking a 负责人 or an
  approver is picking a role as much as a person.
- The two sets' **names follow the reader's language** (2026-10-16): the
  seed stores each title as a translation key, `{ key: 'users.roles.<set
key>', ns: 'itam' }`, the way the plugin's own 成员 and 系统管理员 are
  stored, and `reconcileGrants` gives the key to a set still named what the
  seeds wrote before (`SEEDED_TITLES`: "IT Support", "IT Asset Manager").
  A set an administrator renamed keeps the name typed, in that one
  language — the plugin stores a rename as plain text.
- IT support is the Asset Manager **minus approving and deleting**
  (2026-10-05): every grant seed derives `itSupportGrants()` from the
  manager's through `minusApprovalAndDeletion`, so the difference between
  the roles is the code rather than two lists kept in step. Support does the
  work — reads the costs, sees the product keys, keeps the master data and
  the people (marking a leaver included), reaches 报表 and 定时任务 and the
  application settings — and the manager decides the requests and clears
  records away. Until then the roles differed in a dozen places (cost
  fields, keys, master-data writes, people, settings, reports, and a
  `recordsICreated` scope on each delete), and every new field or page had
  to be added twice; that is how a role ends up with a grant nobody meant to
  give it. Deleting a device stays with root. The service rules that bind
  **everyone** are not role differences and are unaffected: only a repair's
  or a request's 负责人 completes or reassigns it (`requireOwner`), and only
  the named approver decides. The `itam.myAudits` Record Access policy that
  narrowed IT support to the stocktakes naming them is gone with it;
  `RETIRED_RECORD_ACCESS` in `reconcile-grants.ts` rewrites a stored grant
  that still names it to `allRecords`, in both shapes a scope is stored in
  (a Collection action's `recordAccess`, a composite operation's `scopes`),
  because a scope nobody registers resolves to nothing. The 进行中的盘点
  to-do never depended on it, being scoped by the task's 负责人 and
  `executorIds` in the workbench itself. A policy this application retires goes into that set.
  The test double mirrors the derivation (`support` in
  `tests/support/test-app.ts` is every action but `approve` and `delete`);
  it used to grant only `read`, which never matched the seeded role.
- This application issues no grants to the platform's administrator set.
  `root` is unrestricted — the authorization core permits every request from
  whoever holds it without resolving a grant — so a second "may do
  everything" would only be another copy to keep in step. The seeds create
  `itam-it-support` / `itam-asset-manager` and nothing else (the
  `itam-employee` set went on 2026-10-05), and this application's own
  settings belong to both IT roles (the settings item
  `itam.settings`, read + update, of type `resource`; `settings` before
  template 3.0.0-beta.11); they were the Asset
  Manager's alone until IT support became the manager minus approving and
  deleting. Routes refuse it with
  `requireGrant` (`server/routes/itam/http.ts`), which calls the context's
  `require`: the plugin's `guard` middleware is gone. Deleting a device likewise stays with root.
- `root` deletes past the business rules (2026-10-30): a record's state
  does not matter (a submitted, approved or completed order; a disposal or
  stocktake in any state), and what is its own goes with it — an order's
  lines, approvals, receipts, receiving runs and AI reviews, a device's
  allocations and receipt, an entitlement's seats, a stock item's holdings
  and movements, a disposal's device list (only devices still 待处置 held exclusively
  by that approved disposal go back to stock, 2026-12-23), a stocktake's items, and every record's attachment links.
  Only another record still on the books that depends on it stops it: an
  order while what it brought in remains, a device while a repair,
  stocktake, disposal, seat, component or child device names it. The
  route asks `isUnrestricted` (`server/routes/itam/http.ts`, the
  authorization snapshot) and passes `{ unrestricted }` to the service's
  `deleteImpact` / `delete`, whose impact lists what goes as `parts`; the
  pages offer delete to root whatever a domain's `deletable` says
  (`useCan('unrestricted')`). Master data keeps its rules: it is deleted
  only when nothing uses it. Everyone else keeps the rules as they were.
  Deleting an order or a disposal also removes its AI reviews in 待决定,
  whoever deletes it.
- The initial administrator (`users.initialAdmin.username`) is also
  assigned `itam-asset-manager`, beside `root` (2026-10-23, seed
  `202610230001_assign_initial_admin_asset_manager`). That is not a second
  "may do everything": it is an explicit per-user assignment, there because
  approver and 负责人 pickers list only accounts holding an `itam.*`
  operation, which `root` holds none of, so a fresh deployment's one account
  could not be asked to approve anything. It is a seed, run once: an
  administrator who removes it keeps it removed.
- The users plugin's role scope labels itself with `page.roles` in its own
  namespace, a key the plugin (2.0) no longer ships, so the prepared user
  form's role field read "Permission sets" in English (2026-10-24). Every
  locale file supplies it through `overrides['@nocobase/app-plugin-users']`,
  worded as that language's `navigation.roles`; drop the override once the
  plugin ships the key.

- **Explicit Member roles (2026-10-25):** Demo Mode 0.2.0-beta.1 requires
  Authentication beta.15, Authorization beta.32 and Users beta.10 together.
  The Users form applies the server's `defaultValue` only on creation; saved
  roles and explicit empty selections win. The role list names an empty
  assignment, and the editor explains retained account basics. These targeted
  user-page changes were reconciled with Default template beta.81; the full
  template baseline remains beta.77. The new Authorization seed converts the
  old Member wildcard assignment to direct assignments without changing
  existing grants. Stop old account writers, back up database/configuration/
  storage, and apply the seed before reopening traffic. Recovery needs the
  coordinated database backup and old packages. Never recreate a wildcard
  Member assignment; the initialization safety test now rejects it too.

- **Rule filters on `main.<collection>` (2026-12-19, again 2026-12-21):** the
  Authorization plugin (checked through 3.0.0-beta.11's) describes a data
  scope's Collection by asking the main connection for the literal id, and
  ITAM's ids are connection-qualified (`main.devices`), so every
  `itam.<collection>` scope came back with no fields and the sharing,
  restriction and default-access Custom Filter had nothing to choose.
  `server/providers/itam/describe-collections.ts` answers for those names.
  Unlike the route overrides it replaced, it answers everywhere, the API
  keys' grantable options included: they list the field names, cost fields
  too, of an operation the reader holds. Names only; values stay behind the
  `read` grant. Remove it once the plugin resolves qualified names.
  A rule on an operation narrows or widens only routes that decide through
  that operation (`decideWith`, such as reserve or assign). Since 2026-12-23
  CSV exports intersect the operation's scope with the reader's scope and
  use the reader's fields. Master data has no export action and uses read alone.
- **The permission check page is the plugin's own** (2026-12-21). ITAM's copy,
  its inspector route and the five-minute catalogue cache went with template
  3.0.0-beta.11, whose page lists pages, operations and Collections itself.
