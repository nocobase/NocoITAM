# ITAM: authorization and roles

Read this before changing a grant, a composite resource, a page grant, a permission set or what a role may do.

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
  shape.
- A Collection owns `read`, `create`, `update` and `delete` and nothing else.
  This application's own operations (`assign`, `issue`, `approve`, `export`…)
  are composite resources declared in
  `server/providers/itam/authz-resources.ts` (`defineCompositeResource`,
  stored as `{ type: 'composite', id }` with the policy
  `{ type: 'composite', scopes: { <collection>: <record access> } }`): one
  `itam.<collection>` per Collection that has them, each operation granting
  that Collection. The provider registers them with
  `authz.compositeResources.define` and lists them in the permission
  workspace's ITAM subsection of 业务权限 (`authz.ui.place`); they were
  "business resources" (`type: 'resource'`) until authorization
  0.2.0-beta.21 (template beta.49), and `202609280007_composite_grants`
  rewrote the stored grants. Asking
  the Collection for `assign` is answered with
  `UNKNOWN_DATABASE_RESOURCE_OR_ACTION` — a deny, with no error to notice.
  Every decision therefore goes through `decideWith` (routes reach it as
  `decideFor` in `server/routes/itam/http.ts`, the AI tools through
  `ai-bridge.ts`): it asks the resource whether the caller holds the
  operation, then asks the Collection for that operation's conditions with
  `params.operation`, and narrows the response fields to the caller's `read`
  grant. A stored grant names `itam.devices/assign`, which
  `202609240001_move_operations_to_resources` rewrote from the old
  `main.devices/assign`; the seeds write the composite shape through their
  `splitOperations` helper. `tests/support/test-app.ts` mirrors the
  catalogue, so a route that asks the wrong resource fails in tests. A route
  that decides by calling `authz.authorize` itself skips all of this: it is
  how the master-data writes returned an empty record until 2026-09-26.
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
  角色与权限, template 2.0.0-beta.13, 2026-12-09; the template's copied page
  from 2026-10-24, ITAM's own 权限集 page before), and it shows **only what
  the application opts into**: `permissionWorkspace` in
  `client/pages/settings/permission-workspace.ts`, given to `authorization()`
  in `client/plugins.ts`, lists every `itam.<collection>` composite with all
  its operations — a new operation goes there too, or nobody can grant or
  see it; `tests/logic/itam-permission-workspace.test.ts` holds the list
  equal to the server's. The settings items are placed by their owners on
  the server: ITAM's `itam.settings` (read, update) by
  `server/providers/itam/index.ts` (`authz.ui.place`), the plugins' own
  (`authorization.permission-sets`, `scheduler.schedules`, the Agents
  plugin's) by the plugins. Collection grants (`main.<collection>` read,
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
  `settings:itam.settings`, read + update — a resource type of its own,
  `itam.settings` / `general`, before template beta.49); they were the Asset
  Manager's alone until IT support became the manager minus approving and
  deleting. Routes refuse it with
  `requireGrant` (`server/routes/itam/http.ts`), which calls the context's
  `require`: the plugin's `guard` middleware is gone. Deleting a device likewise stays with root.
- `root` deletes past the business rules (2026-10-30): a record's state
  does not matter (a submitted, approved or completed order; a disposal or
  stocktake in any state), and what is its own goes with it — an order's
  lines, approvals, receipts, receiving runs and AI reviews, a device's
  allocations and receipt, an entitlement's seats, a stock item's holdings
  and movements, a disposal's device list (its devices still 待处置 go back
  to stock), a stocktake's items, and every record's attachment links.
  Only another record still on the books that depends on it stops it: an
  order while what it brought in remains, a device while a repair,
  stocktake, disposal, seat, component or child device names it. The
  route asks `isUnrestricted` (`server/routes/itam/http.ts`, the
  authorization snapshot) and passes `{ unrestricted }` to the service's
  `deleteImpact` / `delete`, whose impact lists what goes as `parts`; the
  pages offer delete to root whatever a domain's `deletable` says
  (`useCan('unrestricted')`). Master data keeps its rules: it is deleted
  only when nothing uses it. Everyone else keeps the rules as they were.
  Deleting an order or a disposal also removes its AI reviews in 收件箱,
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

- **Rule filters on `main.<collection>` (2026-12-19):** the Authorization
  plugin (checked through 1.0.0-beta.51) describes a data scope's Collection
  by asking the main connection for the literal id, and ITAM's ids are
  connection-qualified (`main.devices`), so every `itam.<collection>` scope
  came back with no fields and the sharing, restriction and default-access
  Custom Filter had nothing to choose. `cachedAuthorizationOptions`
  (`server/providers/authorization-options.ts`) fills those scopes' fields
  and record access in the rules catalogue only (`rules: true`). The full
  catalogue stays as the plugin answers it, because it is also narrowed into
  `permissionSets/grantableOptions`, which every signed-in person reads, and
  filling it there listed every field name of the operations they hold,
  cost fields included. The rules catalogue's `collections` list is
  deliberately left alone, or the rule pages would offer ITAM's tables
  beside their composites. Remove the step once the plugin resolves
  qualified names.
  A rule on an operation narrows or widens only routes that decide through
  that operation (`decideWith` with `params.operation`, such as reserve or
  assign); CSV export decides on `read`, so a rule on `export` does not
  change what an export returns.

- **Permission check copy (2026-12-18):** The plugin's inspector catalogue
  (Authorization beta.46) lists no `main.*` Collection and leaves the page
  subsection empty, so All permissions and Check one showed only business
  operations. The application ejects the check page
  (`client/overrides/@nocobase/app-plugin-authorization/settings/permission-check.tsx`,
  content in `client/pages/settings/permission-check/`) and the inspector
  options route. The route adds the registered Collections with their own
  non-relation fields (`withRegisteredCollections()` in
  `server/providers/authorization-options.ts`, its own `inspector` cache key;
  the role editor's reading is unchanged). The page fills the page subsection
  from `pagePermissionResources()` and shows the fields a field-limited read
  reaches. Decisions are still the plugin's. On an Authorization upgrade,
  merge the plugin's `permission-check-content.tsx` into the copy, and drop
  both overrides once the plugin lists these itself.
