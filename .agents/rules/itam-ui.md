# ITAM: pages and interface conventions

Read this before changing a list, a detail page, a form, a dialog, the record drawer, master-data pages, the global search, menus or tags.

Moved from `AGENTS.md` with template 1.0.0-beta.67, which keeps that file small; each rule is as it was written, with the date it was decided.

ITAM's own pages load data with the hooks in `client/lib/itam/api.ts` rather than Refine data hooks, and a few shadcn primitives carry deliberate edits, listed under "Menus and destructive actions" below.

- A list page whose detail page is a child route renders `useOutlet()` first
  and shows the list only when no child matched; pages own their outlet.
- `client/react-providers.ts` mounts a TanStack QueryClient and the tooltip
  provider (`client/lib/itam/query-provider.tsx`); pages use the hooks in
  `client/lib/itam/api.ts` rather than Refine data hooks.
- 设置 is the template's **System settings** (template 2.0.0-beta.13;
  its settings home of cards from 1.0.0-beta.92, one page of tabs from
  2026-10-16): 业务设置 (资产管理设置 until
  2026-12-22) is ITAM's module in its own category 业务配置,
  its tabs 基本设置 (`/settings/itam`, 通用 until 2026-12-22, when
  入职建议 went to the Agents page), 提醒阈值 (`/settings/reminders`, a card per
  group, each saving only its own numbers) and 编号规则 (`/settings/numbering`), both split from
  通用 on 2026-12-22, and MDM (流程 went on 2026-12-22, its approver
  ranges to 基本设置)
  (按送货单入库 went to the Agents page's 表单整理 on 2026-12-11), each a route of its own framed by `SettingsModulePage`, and,
  on a Demo Mode deployment, 演示数据 beside it (see
  [conventions](itam-conventions.md)). ITAM's tabs all check the page grant
  `itam-settings`, so no stored grant changed. They take the full page width
  like every other settings page (2026-12-22). A link written for the old
  `?tab=` still lands (`MOVED` in `itam-settings.tsx`).
- 用户 and 角色 are **the plugins' pages**, unchanged (template 3.0.0-beta.11,
  2026-12-21). ITAM had its own Users list until then, for inviting, resetting
  a password and deleting; the Users plugin does all three now. What ITAM adds
  is on the server — a deletion is refused while records still name the person
  (`server/providers/itam/user-deletion.ts`) — and the words for that refusal,
  an `overrides['@nocobase/app-plugin-users']` block in every locale file. A
  role is a permission set: the stored keys (`itam-it-support`,
  `itam-asset-manager`) are unchanged.
- Every route overlay's footer is `py-3` rather than the UI Library's `p-6`
  (an application change in `client/components/route-overlay.tsx`,
  2026-10-16): the drawers' 保存 row stood too tall.
- An asset-type tag is outlined, not filled: the contract
  `[data-slot='badge'][data-tag='kind']` in `client/styles.css` gives it a
  border and no background, which is what tells it apart from a status tag
  beside it. Two traps found writing it: a single utility class loses to the
  two-attribute selector already there, and this theme is **monochrome** —
  `--primary` / `--secondary` / `--muted` / `--accent` all carry zero chroma,
  so `bg-primary/10` is grey. Only `--info` / `--success` / `--warning` /
  `--destructive` have colour, and `--loan` (violet, 2026-10-20), a device's
  借出中, which in a lighter blue read as 库存中. A work document's kind tag (`DocumentTypeBadge`) is
  outlined in a hue of its own per kind (`data-kind`, 2026-10-17): 采购 info,
  维修 warning, 盘点 success, 报废 destructive — still outlined, so it never
  reads as a filled status tag. On the workbench, 人员变动's 离职 / 入职 tags
  are filled destructive / success.
- A value with no spaces in it — an e-mail address, a serial — needs
  `wrap-anywhere` **and** a `min-w-0` on every flex ancestor: `break-words`
  does not break it and a flex child refuses to shrink below its content
  without the one, so it spills past the card.
  `client/components/itam/collapsible-text.tsx` carries the first and
  `domain-detail.tsx` the second (`inline-flex min-w-0 … *:min-w-0`).
- `useItamMutations` invalidates the whole of `['itam']`, not its own path:
  a record is read in more places than its own list — the workbench's cards,
  the reminder counts, the reports, a reference name elsewhere — and a record
  edited in the record drawer leaves the page behind it on screen, where a
  stale number is plainly wrong. The operation dialogs always did this; only
  the plain field edits did not. Only active queries refetch.
- An optional select empties through the clear (×) beside it, the way a
  reference field does; it never offers a "none" entry among the answers.
  A required one has no clear and no empty entry.
- A list page's create dialog sends prefilled values that are **not** form
  fields straight to the endpoint (`?new=1&init.deviceId=…`, and the owner it
  seeds from the signed-in user). The endpoints are strict, so seeding a
  value a collection does not have is a 400: `domain-list.tsx` therefore
  seeds `ownerId` only when the domain declares that field — a purchase order
  lost its owner on 2026-09-25. The dialog shows a rejection it cannot pin to
  a field it renders as the general message, rather than attaching it to an
  unknown path where nobody sees it.
- `?new=1` opens a list's create form **whenever it is in the address**
  (2026-12-17), not only on the first render: ⌘K's quick create lands on
  the list the reader is already on. `domain-list.tsx` and the device list
  derive the open state from it (and the create grant), and closing any
  create form, a domain's own `Create` included, drops `new` and the
  `init.*` prefill. A domain's own `Create` is keyed on being open, so it
  starts empty each time; a create dialog that makes several calls keeps
  the record it already created for the next attempt, as the purchase
  order's and the disposal's do.
- A field that edits two halves at once — a money amount with its currency
  (`currencyField`), a reference that may be free text instead
  (`alternateField`), an answer with the choice it calls for (`dependent`) —
  passes and takes a pair, which the record page, the create dialog and the
  operation dialogs split back into their two keys. In the information card
  such a field is finished by hand: it shows 保存 / 取消 like a multiselect,
  because a control built from several parts is only an answer once every
  part is given, and saving on the first choice would write half of one.
  A create form shows the system currency until another is chosen, and
  sends the currency only when one is (2026-12-23).
- A record page is keyed by its record's id (`domain-detail.tsx`,
  `device-detail.tsx`), and a dialog's opener clears what the last one held:
  the router keeps components from one record to the next, and a product key
  once showed on another entitlement that way (2026-12-23). What a create
  form filled in by itself goes in `derive`'s `memory`, never in a module
  variable, which outlives the form.
- A dialog with a reference picker or a dropped file passes `values` to
  `ConfirmDialog`: neither is a native field, so without it "Discard
  changes?" misses them. With `values`, only they count, so name every
  input (2026-12-23).
- An editor shows only where the role may write every field it saves
  (`useCanWriteFields`, 2026-12-23): `settings/permissions` names them in
  `meta.updateFields` when asked about `update`, and an update naming one
  field too many is refused whole.
- `ConfirmDialog` caps itself at `max-h-[90svh] overflow-y-auto`, the height
  `record-form-dialog.tsx` uses: a dialog that asks for more than a sentence
  (the disposal's create form) otherwise runs off a short window and hides
  its own buttons.
- Anything a person typed folds. A text standing as its own block (a comment,
  what a reading said) uses the template's `LongText`, a clamped card text its
  `FadingText`, and one read whole in a pop-up its `LongTextPreview`
  (`client/components/long-text.tsx`, 2026-12-21; never edit that copy). They
  render a `div`, so their parent cannot be a `p`. Where the text runs on
  inside a line, `CollapsibleText` (200 characters or 6
  lines, tighter through `chars` / `lines`) wraps the free-text value —
  the cell renderer's `textarea` **and** default branches, a timeline
  summary, a change value, and the cancellation reason on the summary strip,
  where it also drops to the normal weight. A page that renders such a value
  itself must fold it too.
  The one exception is a long text in a record's information column
  (2026-10-14, after NocoCRM): `InlineField` renders every `textarea` field
  through `LongTextField` (`client/components/itam/long-text-field.tsx`) —
  three lines that fade out while there is more, a click opening the whole
  in a pop-up beside the column, a double-click there editing it. Closing
  the pop-up saves, Escape leaves it as it was, Cmd/Ctrl+Enter saves at
  once, and an empty one opens straight into the editor. The column never
  unfolds, and editing has room.
  Nothing may need hover or a double-click on a phone (2026-12-18): the
  pop-up shows 编辑 beside its label and 保存 / 取消 under the editor, and
  `FieldActions` shows its 编辑 / 复制 icons beside the value on a
  `pointer-coarse` screen instead of floating them on hover. Each icon
  (`FIELD_ACTION_ICON`) is `size-[24px]` with no gap, in pixels because the
  compact theme's spacing would make `size-6` 21.6 px (WCAG 2.5.8).
- 负责人 (`ownerId`) is the **first row of 基本信息** on every detail page
  of a record that has one (2026-10-05): `domain-detail.tsx` places it
  there whatever group its field names (`OWNER_FIRST`), and the device page
  does the same — below its 状态, its disposal and who holds it (分配给 /
  借给 / 预留给), which lead 基本信息 there: the device page has no
  summary strip (2026-10-16). A stock item does the same through the
  domain's `BasicLead` slot (`StockLead` in `stock-domain.tsx`): 在库, 在外
  (累计消耗 for a consumable) and, for what comes back, 持有人 with how many
  each, above 负责人; the 数量 group keeps 累计入库 and the minimum. An
  entitlement too (`EntitlementLead` in `entitlement-domain.tsx`): 合规状态,
  总席位, 已分配, 可分配 and 持有人 — the first five, then 等 N 个 — so it
  has no 席位 group. It used to sit at the foot of 系统 with the stamps nobody
  edits, and went unseen; for a day it was in the summary strip, which was
  given back to where the record stands. It is edited in place like any
  row, so the handover rule and the read-only cases are unchanged. Neither the purchase order nor the disposal has a
  申请信息 group any more: 部门 and 需求日期, and 申请日期, sit under
  基本信息.
- A record opens on its first tab **at its own address** (2026-10-23), not
  by redirecting to `…/history`: `landingRoute()` in `client/routes.ts`
  registers that tab (History, or the domain's `defaultTab`: a person's
  holdings, a stocktake's items) under `LANDING_PATH`, which
  `renderRouteTree` and the record drawer render as the detail route's index
  (`client/routing/landing.ts`; the registry has no index routes and refuses
  a child at its parent's path). `DetailPage`'s `landing` tab links to the
  record itself and stays marked under an old link naming it. A new
  `defaultTab` needs its `landing` in `routes.ts` too.
- A record has one timeline, not a history tab beside a change-log tab: the
  events and the field changes of the same operation are one line, folded
  together by the `operationId` both writers stamp
  (`operationContextOf` in `server/routes/itam/http.ts`, merged by
  `historyService.timeline()`). A service that writes history without an
  operation context still works — its rows stand alone. A key is stored as an
  event because a masked value cannot be compared, but it reads with the
  field changes: `FIELD_LIKE_EVENTS` in `history.ts` is what the filter goes
  by, so the split the reader sees follows what a line means, not which table
  it came from. A subject type may also _derive_ timeline lines from its own
  records — stock does, from its movements (`stockMovementEvents`, registered
  where the history service is built) — so the story is whole without a
  second copy of the facts that could drift from the first.
- A master-data tree node opens in the record drawer rather than navigating
  (`MasterDataTree`, 2026-09-28): the tree is the map, and reading one node
  should not lose the reader's place in it. A flat list row still navigates.
  The **categories, locations and departments** pages go further
  (2026-10-06, every master-data tree): two panes, each
  scrolling on its own (`treeFills` on the domain makes the page fill the
  window, as a board does). The tree is a narrow column of names only —
  `MasterDataTree`'s `compact` drops the kind tag and the count, except a
  department's people as a muted figure, its sub-departments' included
  (2026-10-21) — and a row's one action is a delete icon
  (`DomainTreeProps.onDelete`, through the list's own confirmation), since
  editing is the pane's; it shows on hover, on the open row and on a touch
  screen (2026-10-21). The clicked
  node's own detail page — its tabs included — sits beside it through
  `RecordPane` (`TreePanes` in `master-domain-parts.tsx`), named in
  the address as `?selected=` (a list parameter, not a filter: `RESERVED`
  in `domain-list.tsx`), followed when the pane moves to its parent and
  cleared when it is deleted or left; with nothing chosen the first root
  node opens (2026-10-21). The pane leaves out the breadcrumb (`HideBreadcrumbContext`),
  which the tree beside it already states; the drawer keeps it. On the
  categories page the left column is grouped by asset type (设备, 配件, 耗材, 组件, 授权, each under
  its tag, an empty one saying so): a top-level category chooses its type
  and its subtree inherits it, so each tree falls in one group, and a drag
  stays inside its group. The service orders all top-level categories
  together, so a group's drop position is translated to the whole order
  (`groupedMove` in `client/lib/itam/tree-move.ts`). No tree draws a drag
  handle any more — the whole row drags — and every level indents along a
  guide line that drops from its parent's arrow, every row keeping the
  arrow's room so siblings line up (2026-10-06).
- **A tree node takes in its descendants** (2026-10-21, one rule for
  categories, locations and departments): every tab that lists records
  under it — a category's 型号 and 软件产品, a location's 设备, 库存 and 人员,
  a department's 设备 and 人员 — and the counts on those tabs include its
  sub-nodes' (`useSubtree` on the client, `subtreeIds` in `stats`; `stats`
  counts only what the reader may see, 2026-12-25), each
  row naming its own node (the leaf, not the path), on a leaf node too.
  Only 子级 stays the direct children. Reports and stocktakes already scoped
  a node this way. People list those on the books by status, then employee
  number (a list's `sort` takes several comma-separated fields), and those
  who left in a section below (`PeopleUnderTab`). List-page filters on a
  tree field (the device list's 位置) still match the node alone.
- Base UI drops a **nested** dialog's backdrop, reasoning that the dialog it
  is nested in already dims the page. The record drawer is such a parent and
  its backdrop sits _behind_ the drawer panel, so a dialog opened inside the
  drawer had nothing between it and what it covers. `DialogOverlay` passes
  `forceRender` to keep it.
- A link to a related record — on a list or a detail page — opens in the
  record drawer (`client/components/itam/record-drawer.tsx`, mounted once
  by `client/layouts/app-layout.tsx` around the outlet): render it with
  `RecordLink` and open related rows with `useOpenRecord()` from
  `client/lib/itam/record-drawer.ts` rather than `Link` / `navigate`. A
  list row's click still navigates to its own record; `RecordLink` stops
  the click so the row does not follow. Modified clicks and links with
  `drawer={false}` (breadcrumbs) navigate normally. The drawer shows the
  record's own detail page — header, actions, information card and tabs —
  at most 680px wide, with the drawer's own 返回 / 打开完整页面 / close
  buttons in a short row above the page so they never cover its actions —
  the page's line above its title (人员, 分类 › 外设) at that row's left
  since 2026-10-22, portalled there through `DrawerHeaderSlotContext`
  (the page's own ← before its breadcrumb, which steps back through the
  browser history, shows only on a full page — `EmbeddedRecordContext`
  keeps it out of the drawer and the tree panes, and record tabs `replace`
  so it leaves the record rather than the tab, 2026-10-16): `client/lib/itam/record-pages.ts` finds the detail
  route and its tabs in `appRouteDefinitions` (`client/routes.ts`), and the
  drawer mounts them in a memory router of its own (the outer router's
  contexts are cleared for that subtree), so switching tabs there leaves
  the page behind alone and any path outside the record closes the drawer
  and moves the page. `DetailPage` lays out by its own width (container
  queries: `@container`, `@2xl:` / `@4xl:`), not the window's, so the same
  page reads as a narrow screen in the drawer; keep new detail-page
  breakpoints on the container. `client/lib/itam/record-view.ts` only says which
  links are records, so a new collection with a detail page needs an entry
  there and nothing else.
- The master-data collections have no pages of their own (2026-09-28): they
  render through `DomainListPage` / `DomainDetailPage` like every other
  collection, with `masterDomain(name)`
  (`client/pages/itam/master/master-domain.tsx`) building each one's
  `DomainConfig` from `client/lib/itam/master-data.ts`. What only reference
  data does is in `master-domain-parts.tsx` and reaches the pages through
  optional slots — `Tree`, `listColumns` (cell components, so every row
  shares one query), `titlePrefixField` / `nameSort`, `image`, `plainCells`,
  `exportColumns: 'readable'`, `ownerFromCreator`, `extendedFields`,
  `relatedRecord` (a model's tabs follow its category), `tabCounts` with
  `DomainTab.countOf` (one `/stats` request counts every tab) and
  `BreadcrumbTrail`. A default tab with a `visible` condition makes the
  detail page wait for the record before landing. The master detail tabs
  are still the route children `master()` declares in `client/routes.ts`,
  and their history tab is `client/pages/itam/record-history-tab.tsx`,
  which reads the collection from the route's first segment.
- One search over every list (2026-10-05, after InvGate's), opened from
  the search button beside the logo in the sidebar's header, as NocoCRM has
  it (2026-10-14; it was a 搜索 entry under 待办): `SearchHeaderButton` in
  `client/components/itam/global-search.tsx`, passed by
  `client/layouts/app-layout.tsx` as `AppSidebar`'s `action` because it
  opens a dialog rather than a page. The collapsed sidebar has no room
  beside its mark, so there `SearchNavButton` stands in as a menu entry
  under 待办 (`NavigationMenu`'s `after`); it renders nothing otherwise. Its
  state lives in
  `GlobalSearchProvider` around the whole shell, not in the dialog
  (`GlobalSearchDialog`, mounted inside the record drawer's provider so a
  result opens in the drawer), so it keeps what was typed while closed.
  Since 2026-12-11 the box, the provider, ⌘K and the route are the local
  plugin `packages/app-plugin-global-search/` (incubated here, to be
  shared with NocoCRM); ITAM only registers what it finds. The record
  groups are `server/providers/itam/global-search.ts` (`SEARCH_GROUPS`,
  moved from the workbench routes), each answering
  `GET /api/globalSearch/records` under the caller's own `read` through
  `maybeDecide` (or `scopeFor` when a search has no request), decided once
  per search and collection, and left out when they may not read it. The
  plugin's agent tool, `search_records`, is turned off
  (`offerAgentTool(false)`): Asset Steward's scope sets its own tool list
  and `itam_search` covers it; the client's `SEARCH_PAGES` in
  `client/lib/itam/search.ts` keys the same groups to their pages. Each
  shows its first five with the total as a filter chip (after Clarify's);
  a chip reads that group again with twenty, and a group's last row opens
  its list searched for the same words, and each group shows its list's
  menu icon. No model takes part. Typed words search records and nothing
  else: pages and conversations were offered beside them (after Clarify's)
  and dropped the same day, 2026-12-11 — the sidebar lists the pages and
  the chat its conversations. Before anything is typed the box lists 最近 first: the records this person opened lately, kept by
  the plugin in this browser under `itam.search.recent.<userId>`. A record
  counts as opened when its detail page or the record drawer shows it
  (`useRememberRecord` in `client/lib/itam/search.ts`); it reopens in the
  drawer. Under it, 新建 is one line of buttons (`layout: 'row'`) for what
  the reader may create, each opening its list with `?new=1`. The 问 AI side of the box's segmented
  搜索 | 问 AI switch answers in the dialog (2026-10-16, as NocoCRM does;
  `SearchAnswer` in `client/components/itam/ai/search-answer.tsx`). Since
  2026-12-11 the question starts an ordinary ITAM conversation titled by
  the question (`useSearchQuestion` in `client/lib/itam/ask.ts`), kept in
  the lists like any other under the source 全局搜索 (`itam-search`), which
  the history's source filter offers beside 对话面板 and 页面提问 (`itam`,
  a question asked on a page); 继续追问 opens it in the panel. Until then it
  was a temporary conversation of the same source, deleted on 返回搜索 and
  swept after an hour by writing the Agents plugin's tables directly. From template 1.0.0-beta.64 until 2026-10-16, 问 AI
  handed the question to the panel and closed the dialog. Both the ask
  side and the conversations show only while `useItamAi().available`. Keyword search also matches
  through references (`searchByReference` in `collections.ts`: a device or
  stock item by its model's name, an entitlement by its product's), because
  a device is named by its asset tag while people type "MacBook" — which
  also fixed the lists' own search boxes. Every list search goes **word by
  word** (2026-10-06, `searchWords` in `collection-query.ts`): the search is
  split on spaces and the punctuation inside names, and each word must
  appear in one of the search fields or a referenced name, in any order, so
  "MacBook Pro 14" finds "MacBook Pro 14 (M3)" and "M3 MacBook" does too;
  "MacBook Pro 14 M4" still finds nothing when only the M3 is on the books.
  One string matched whole failed on any bracket or change of order. A list reads the found
  ids from `?ids=` with `?found=` naming them: it shows them as a table,
  under `FoundRecords`, whose 显示全部 clears both, and exports them alone.
  A new list page reads `foundIds()` the same way.
- The application's sidebar does not fold (2026-10-04): a group without a
  page of its own reads as a small heading with its pages always listed
  under it — `groupsAsHeadings` on `NavigationTree`, which only
  `client/layouts/app-layout.tsx` turns on, so the settings and dev menus
  keep folding. In the icon-only sidebar the heading gives way to a thin
  rule. Since nothing marks where an unfolded group ends, every page sits
  either above the groups (待办) or
  inside one (资产, 业务, 主数据); an ungrouped entry placed after
  a group reads as part of it. 业务 holds 采购, 维修, 报废, 盘点 and 报表 (盘点 below 报废 since
  2026-10-06).
  Route names are what stored page grants reference, so regrouping changes
  no grant — `tests/client/client-routes.test.ts` pins only their order.

## A list page's header says what the page is for

The asset, business and reference data pages — the lists, the reports and
the reference data overview — show their title alone, with no sentence under
it (2026-12-22, the owner's choice, though the UI baseline's header rule asks
for one; a sentence stood there from 2026-12-18): do not add one back, and a
new `DomainConfig` needs no `.description` key. 工作台 (the workbench) shows
no title on screen, only a screen-reader `h1` (2026-12-21, the owner's
choice). 站内信 is the in-app plugin's page with its own title and sentence,
and 待决定 has its title and sentence as NocoCRM's (2026-12-22). Detail pages keep the breadcrumb line
above the title instead.

## Page width, not window width

`Page` (`client/components/itam/page-header.tsx`) is a size container and
`PageHeader` wraps by its own room: the assistant panel narrows the page
while the window stays wide, so a page's own splits use container
breakpoints (`@3xl:grid-cols-2`), not viewport ones (`lg:`). The workbench
and reports do; `DetailPage` already had its own container.

## On a phone

Below `useIsMobile`'s 768px a list with a board reads as its table and offers
no switch to the board, the workbench as its list (2026-11-03): a column took
two thirds of the screen and cut off the next (`domain-list.tsx`,
`devices-list.tsx`, `workbench.tsx`). A table keeps its columns and scrolls
sideways inside its own frame; that has not been changed. A page's and a
detail page's header actions wrap at the page's width rather than keep theirs,
which ran 创建 past the screen's edge.

Underlined tabs draw on `TabRow` with `tabClass` (`client/components/tab-row.tsx`,
`tab-class.ts`; 2026-11-04, as NocoCRM's): one line that never wraps, scrolling
sideways with no scrollbar, an edge with more beyond it fading out, the open tab
centred on arriving, when it changes and when a tab changes width (a count
arriving) unless the reader has moved the row, and the arrow keys, Home and End
moving between tabs and opening the one landed on. Their icons go below `md`.
A record's tabs (`DetailPage`) and MDM 核对's use it; a bar of two or
three short tabs that fit, such as Agent 工作's, does not need it.
A bar that is really separate pages opened now and then, 报表's, is a `Select`
on a phone, choosing with a replaced address; an icon in an item needs a
`flex items-center gap-2` wrapper or it sits slightly high. 设置 needs neither
since template 1.0.0-beta.92: its home of cards serves a phone too.

## Table cells stay on one line

A shadcn `TableCell` never wraps (`whitespace-nowrap`), so one long value —
a reason, a name, a document's file name — widens its whole table and
pushes the last columns, usually the buttons, out of view (2026-10-15).
Every cell that holds free text goes in `CellText`
(`client/components/itam/cell-text.tsx`): one line, cut short with an
ellipsis past 20rem or the `max-w-*` it is given, shown whole on hover
only when cut, and nothing inside it wraps either. `DataTable` and
`ReportTable` wrap every cell; a table of its own (MDM 核对, a purchase
order's lines and devices, 单据识别 runs, field templates) wraps its text
cells. Give a short column a smaller bound (`max-w-48` for a person,
`max-w-56` for a model or a place) and leave dates, numbers, tags and
buttons alone; a row's buttons sit on one line (`flex`, not `flex-wrap`).
An import's error messages are the exception — they wrap, since they must
be read whole. The Users list uses the template's `DataTable`.

## What a list is in

ITAM's `DataTable` (`client/components/itam/data-table.tsx`) and `ListTable`
say what their list is in with the template's list feedback (2026-10-30, template
1.0.0-beta.86, `client/components/list-feedback.tsx` and `resolveListState`
from `@nocobase/app-client`), as the settings pages do: a list that read
nothing without filters keeps its own `empty` hint (with 新建 where the
reader may create); one the reader narrowed says 没有结果 with 清除筛选;
a denied, signed-out or failed read says which, with 重试 where it helps;
and rows kept from a refresh that failed stay, under a line saying they are
the previous ones. A first read keeps its skeleton rows. A list page passes
`filtered` (a search or a filter in the address — not the domain's standing
filter, nor a named view such as 我的 or 待我审批, which is a list of its
own), `onClearFilters` and `onRetry` (`domain-list.tsx`,
`devices-list.tsx`); an embedded list passes neither and shows its empty
hint and the failure line.

Since template 3.0.0-beta.17 (2026-12-30) an empty list, one with no results
and a failed first read are the template's placeholders, in place of the table
with its header and paging: an icon, a title, a sentence and the step that
helps, with no frame of their own. ITAM's `EmptyState` draws `ListEmpty`, and
`ListFailure` passes 清除筛选 and 重试 to the placeholder, so do not add either
beside it. Give `density='page'` to a page's own list and leave the default
`inline` in a tab, a card or a drawer; `icon={null}` where the message is not
about an empty list. Their words come from `@nocobase/app-client`, in every
language, so `listFeedback` has no `empty`, `noResults` or `failed`.

A view drawn from a query of its own — a card, a board's column, a tree, a
report — wraps itself in `QueryState` (`client/components/itam/query-state.tsx`,
2026-12-24), which says the same: `query.data ?? []` alone draws a failed read
as nothing here. An embedded list pages with `useServerPage(of)`
(`client/lib/itam/paging.ts`), `of` naming the record, view and filters it
lists, so another of them starts on page 1. An action's failure is said beside
the action with `failureText` (`client/lib/itam/failure-text.ts`).
`tests/components/failed-reads.test.tsx` holds every such view to it: add a new
one there.

A record's page tells a record that is not there (404), one the reader is
refused (403) and a read that failed apart, the last with a retry, and keeps
the record on screen under a line when only a refresh failed
(`recordFailure` in `client/lib/itam/record-failure.ts`,
`client/components/itam/record-read.tsx`, 2026-12-25). A 404 or 403 on a
refresh does replace the page: the record is gone, or no longer the reader's.

`formatMoney` and `formatNumber` follow the page's language on their own
(2026-12-25); never use `toLocaleString()`, which follows the browser's.
Full-width punctuation is a locale's to write — `common.listSeparator`,
`phraseSeparator`, `clauseSeparator`, `colon`, `withNote` — which
`tests/logic/ui-punctuation.test.ts` checks. A `ReferenceSelect` whose answer
the form needs takes `required`: it is changed, never emptied.

## Table settings on the main lists

Each person arranges a main list for themselves (2026-12-21): columns, order,
widths, frozen columns, sort, default conditions, row height and rows per
page, through `@nocobase/app-plugin-table-views`.

- A list is declared once in `server/providers/itam/list-tables.ts`: its key,
  its Collection, and the fields that may sort or filter. The browser and the
  list routes read the same declaration, so the file holds data only. A new
  main list is added there, and a new column on a declared list gets its field
  there or its header cannot sort; `tests/logic/itam-list-tables.test.ts`
  names what is missing.
- A list page calls `useListTable` and `useLastPage`
  (`client/lib/itam/use-list-table.ts`) and shows `ListTable`
  (`client/components/itam/list-table.tsx`), the template's `DataTable`.
  ITAM's own `DataTable` stays for embedded lists, detail tabs and pickers.
  The cells of `ListTable` are components at module level: made in render,
  each would mount again on every change and an open header menu would close.
- The Filters menu stays ITAM's: the plugin's conditions cannot ask by
  reference. Both apply together. A named view the workbench links to and the
  records Asset Steward found leave the default conditions out, and so does a
  board, so a count and the list it opens agree.
- Sort is `?orderBy=field desc` in the address; rows per page live in the
  settings, not the address.
- The list routes take `conditions` and `orderBy`
  (`parseListOptions(context, collection)`): a field the list does not declare
  is a 400, and one the reader may not see neither narrows nor orders.
- Reading a list is enough to read its settings (`table-views.ts`). Arranging
  it, and setting everyone's default, are two permissions of their own: both
  IT roles use table settings, and only 资产管理员 sets the default (seed
  `202612210002_grant_table_settings`, run once, so what an administrator
  takes away stays away).
- Trees (分类, 位置, 部门) are declared with `settings: false`.
- The plugin's own Export stays off (2026-12-22, the product owner's call
  after trying it): it is a second button beside 表格设置 and writes only the
  visible columns, while `app-plugin-import-export` exports by its template
  and imports too. A list keeps that one Import / Export pair.
- The rows stay white (2026-12-22, the product owner's call), unlike the
  template table, which leaves them on the page background: `list-table.tsx`
  gives the table container and its frozen cells `bg-card`. Keep it when the
  template table changes.

## A label's qualifier

A Chinese label that carries a unit or a qualifier writes it after a space in
half-width brackets — 更换周期 (月), 授权 (订阅), 附件 (可选), 全部执行 (3) —
not in full-width ones (2026-10-16). A sentence keeps full-width brackets
around an aside, as Chinese prose does.

## Menus and destructive actions

`DropdownMenuContent` sizes to its content and never goes below the trigger
width or 120px (7.5rem since 2026-10-17; it was 8rem); the registry default bound it to `--anchor-width`, which made
every menu anchored to an icon button one button wide and wrapped each label.
Items stay on one line. Keep that when the primitive is upgraded from the
registry.

A picked tab reads in the brand colour, text and line (2026-10-22): the
`line` variant of `TabsTrigger` carries it (an application change to the
primitive — keep it on a registry upgrade), and so do the hand-drawn tab
bars (`detail-page.tsx`, `link-tabs.tsx`, settings' `shared.tsx`, the
inbox's `inbox-list.tsx`) with `border-primary text-primary`. The
others read in the text's colour, brand-coloured on hover.

`RadioGroupItem` dims itself through `data-disabled:` as well as `disabled:`.
The registry default styles only the CSS `:disabled` pseudo-class, which a
`<span role="radio">` never matches, so a disabled radio refused clicks while
looking perfectly available. Keep both variants on a registry upgrade.

A detail page's own actions sit in the header; a destructive one goes in the
"more" menu beside them — the device page does this directly, and a domain
page asks for it with `deleteInMenu` on its `domain.ts` entry (every domain
does). A record is deleted there and only there: a list's rows carry no
actions (2026-12-22, the owner's choice; a "⋮" menu holding 删除 alone ended
every row but the devices' until then, its 编辑 gone on 2026-10-06). The
master-data trees still end their rows in a delete icon.

A list page's header actions run in one order (2026-12-22): 全部 / 我的,
看板 / 列表 (first where there is no 全部 / 我的; the owner's choice), 筛选,
导入 / 导出 (or 导出 CSV), 表格设置 (or 展开 / 收起全部 on a tree), then the
create button last. Keep a new list to it.

## Shared tag appearance

All application tags use `Badge` from `client/components/ui/badge.tsx`;
status and urgency components compose it rather than styling separate spans.
`client/styles.css` defines the shared `[data-slot='badge']` contract: medium
radius, xs text, medium weight, px-2 / py-0.5 padding and no border. Neutral
outline variants use a muted fill. Background/text colors still convey status.
The slot rule also covers plugin-owned Badge copies without editing Registry
sources. Do not override tag typography, radius or padding in individual pages.
Step numbers, timeline dots and avatars are not tags.

## The theme's colour

ITAM follows NocoBase's blue (2026-10-14): links (`--link`, which is
`var(--primary)`) and every AI entry — the shortcuts, AI 整理's tabs,
buttons and markers, the plan cards — are in `primary` on the `accent`
ground; the header's ✨ button is the theme button's frame with the sparkle
in `primary` (2026-10-16, after NocoCRM's). They were green until then. Green stays only
where it means a state is fine, as the `success` tokens: a counted item that
matches the books (一致), an active account, and the template's own status
dots.

The brand is emerald since 2026-10-21 (`--primary` #047857, #6ee7b7 dark),
and `--accent` — a highlighted option in a select or menu, a chosen row — is
neutral grey (`var(--muted)`), the same as the reference pickers' highlight:
tinted in the brand it read as selected, and a green asset-type tag vanished
into it.

Template 3.0.0-beta.1 starts the chart series at `--primary` and then teal;
ITAM keeps the earlier series (2026-12-11), because with the emerald brand the
reports' first two colours (`report-section.tsx` takes `--chart-2`, then
`--chart-1`) would both read as green.

## The UI component check

`pnpm lint` ends with `scripts/lint-ui.mjs` (template 3.0.0-beta.1), the
development Skill's control and styling check over `client/pages/itam`. When a
raw `<button>`, `<input>` or an arbitrary Tailwind value is deliberate — a
whole clickable card, a text toggle inside a sentence, a file chip's ×, the
purchase-order lines' drop line — it carries a
`ui-component-exception: <why>` comment on the line before the element
(`{/* … */}` among JSX children, `// …` after `return (` or `=> (`). One
marker covers one finding, so an element with two findings is reworked until
it has one (2026-12-11). Prefer the primitive in new code.

## Detail tabs and dates, after NocoCRM

A detail page's tabs are drawn as NocoCRM's record pages draw theirs
(2026-10-14, `DetailPage` in `client/components/itam/detail-page.tsx`):
underlined on a thin rule, the open tab in the foreground over a 2px line of
it, the others muted until hovered, each led by its icon and followed by its
count in plain muted figures rather than a tag. The icon comes from
`TAB_ICONS` (`client/lib/itam/tab-icons.ts`) by the tab's key, which every
page shares (`history`, `attachments`, `devices` …), so a domain names none;
a tab listing another collection wears that collection's menu icon. A new tab
key needs its entry there, or the tab draws without one; `DetailTab.icon`
overrides it for a single page.

A date is picked from a calendar, never a native date input (2026-10-14, as
NocoCRM edits one): `FieldInput`'s `date` case is `DatePicker`
(`client/components/date-picker.tsx`, the shadcn `calendar` in a `Popover`),
so forms and in-place editing share it. In place it opens with the calendar
showing and saves on the pick, as a select saves on its choice; closing
without one puts the value back. An optional date offers 清除日期 under the
calendar, a required one does not. The value stays `yyyy-mm-dd`, made from
the local day, never through `toISOString()`.

## History first, with comments, after NocoCRM's 动态

Every record's **历史** is its first tab and the one it opens on
(2026-10-14), as NocoCRM's 动态 is — except a stocktake, which opens on its
items, and a person, who opens on 归属: those are where they are worked on.
`domain-detail.tsx` puts history first; a domain's `defaultTab` names only
those exceptions.

The tab reads as 动态 does (`HistoryTimeline`): a comment box atop, then one
list, newest first, each line on a rail of icons (`HistoryIcon`,
`client/lib/itam/history-icons.ts`, by event type; the pencil for field
changes alone) and read as a sentence — who in bold, what they did, what
changed — with how long ago on the right (`relativeTime` in `format.ts`) and
the full time on hover. A new event type wants its icon there.

**Comments** are what people write on a record (`server/providers/itam/
comments.ts`, `POST / PATCH / DELETE /api/itam/comments`). A comment is a
history event of type `comment` on the record, so the timeline reads it in
place; a reply is one whose payload names its comment (`replyToId`, always
the thread's first), which `historyService.timeline()` hangs under it
(`TimelineItem.replies`) rather than listing. It is the one event that
changes after it is written: its author alone edits it (`editedAt`) or
deletes it, which keeps the line so a thread keeps its start and drops the
text and files. Whoever may read the record may comment and reply — the
route checks `read` on the record itself, under its scope — on the records
`COMMENT_SUBJECTS` lists, which are the ones with a history tab of their
own. `@` and a name mentions an IT account (`/itam/users`, through
`MentionTextarea`, ported from NocoCRM); the mentioned, and on a reply
whoever already wrote in the thread, are told in-app, with a link that
opens the history at the comment (`?focus=`). Only the uploader can use a pending
`itamAttachments` file, for one hour (2026-12-23). Saving it on a comment,
record or model claims it once. Removing it does not restore the pending
upload. A comment keeps its files’ names and shows them in its own group.

- Files read one way everywhere (2026-10-16, after NocoCRM's
  comment-files.tsx): `FileRows` in `client/components/itam/file-cards.tsx`
  — a row per file with its kind's tinted tile, name, size, who and when,
  download and remove — on a record's 附件 tab and under a comment, and
  `FileChips` for files a comment is about to be posted with. Files are
  added through `FileDropZone` (one dashed line, lit while files are over
  it), which uploads each on its own and refuses one over
  `MAX_UPLOAD_BYTES` (20 MB, the `itamAttachments` exposure's limit) before
  sending it, in words (`uploadFailure`). The 附件 tab lists the files the
  record's comments carry as a group of their own (`source: 'comments'`
  from the attachment service), which it does not remove; a comment's
  author takes one off on the comment itself (`keepFileIds` on its edit).
- A text button (`variant='ghost'` with words) in a row beside a link, an
  outlined or filled button, or another text button takes back its padding
  with a negative margin (`-mx-2.5` at the default size; one side only
  where only one neighbour matters), so every word on the row sits the
  same flex gap from the next (2026-10-22, the onboarding card's
  预留 · 更换 · 不需要, the plans' 暂不处理, 沿用上级部门的配置). Without it
  the gap beside a text button reads a padding wider than the others.
- A text link underlines on hover, across the application (2026-10-23): no
  ground, no other colour. `RecordLink` does it by default; any other text
  link says `underline-offset-4 hover:underline`. The green `text-link`
  links (related records and the like) do not underline (2026-12-22, the
  product owner's call): their colour already says they are links, and
  `RecordLink` leaves its underline off when given `text-link`. So do the buttons that read as
  words: the AI shortcuts (`AiShortcut`), 创建采购单, and the text buttons
  among others — 预留, 更换, 不需要, 暂不处理 — which add `TEXT_BUTTON`
  (`client/lib/itam/text-button.ts`) to the ghost button. Buttons with a
  frame or a fill, cards, tabs and menu items keep their own hover.
- Every list page searches and filters through one menu in its header
  (2026-11-03, after NocoSupport's and NocoCRM's lists, which copy
  Linear): an outlined funnel icon button, framed like 导入 / 导出 and
  where the search button was, opens the list's keyword box and below it
  what the list filters by, each opening its values beside it. `/` opens
  it with the caret in the box; typing reaches the address (`q`) once it
  pauses, Enter at once. The keyword and the applied filters follow the
  button as chips, each with an × that removes it, and the menu ends with
  清除筛选 (the keyword included) while any is applied (`FilterMenu` in
  `client/components/filter-menu.tsx`, built from fields by
  `FieldFilterMenu` in `client/components/itam/`). A reference's values are
  read once the menu is first opened: a tree whole, indented and narrowed in
  the menu, any other collection searched on the server. The values stay in
  the address under the field key. There is no separate search row.
  What it filters by (2026-10-23): a domain's
  `filterFields`, in column order — the device list adds 型号 as the stock
  lists have it, and 采购, 维修, 报废 and 盘点 filter by their selects,
  status first among them (a status chosen on a board narrows it to that
  column; repairs have no board, so this is how to see the ones still out).
  A master-data list derives its filters from its fields
  (`filterableFields`); `filterable: false` keeps one out — a person's
  linked account (only IT signs in) and a category's asset type (the tree
  is grouped by it). A reference filter lists only the records that list
  holds: device models and categories on devices, the kind's on stock.
- A detail page's information groups may open on rows of their own
  (`DomainConfig.groupLeads`, keyed by group heading, beside `BasicLead`
  for 基本信息, 2026-10-23). A stocktake's 盘点进度 and 待处理 open 进度,
  above when the count started and finished, through `SummaryLead`'s
  `only`.

- **Demo write feedback (2026-10-25)** uses only the plugin's global Toast.
  Identify `DEMO_READ_ONLY` with `isDemoReadOnlyError`, including errors wrapped
  in `cause`; never match displayed text or suppress every error in Demo Mode.
  Automatic edits restore the saved value; submitted forms retain their drafts.
  Keep ordinary validation/failure messages and never treat refusal as success.
  `apiErrorBody` accepts the standard `{ error }` envelope and legacy flat bodies;
  prefer the server's localized message for ordinary inline errors.
