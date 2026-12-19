# ITAM conventions

The framework guidance now arrives as a package-owned Skill: read
`.agents/skills/nocobase-app-development/` (run `pnpm nocobase skills sync` if that
directory is missing). This file keeps what belongs to this application —
the additions that used to live in the committed `skills/` copy the template
stopped shipping in beta.43.

## From `SKILL.md`

ITAM tags compose the shared `Badge`. The application-wide slot rules in
`client/styles.css` also style plugin-owned Badge copies, keeping their geometry
consistent without editing Registry sources. See the components reference.
Detail headers combine breadcrumbs and auxiliary record information into one
wrapping line above the title; do not add a second subtitle below it. That
line names the record's kind and is not a link; the way back to the page
before is an arrow button beside the title, shown only when there is a page
before (2026-10-16: "← 采购" above the title read as a link to the list).
It is `BackArrow` (`client/components/itam/back-arrow.tsx`); a page that is
not a record but is reached from several places, such as MDM 核对, shows
the same arrow with `PageHeader`'s `back` (2026-10-17, replacing its
"← 返回" text link).

## This application: ITAM

The ITAM feature code and the rules learned while building it are described in
the other `itam-*.md` files beside this one, indexed in `AGENTS.md`. New
ITAM domains follow one pattern: a service under `server/providers/itam/`
registered in `server/providers/itam/index.ts`, a route under
`server/routes/itam/` using `http.ts`, field metadata under `client/lib/itam/`,
and pages composed from `client/components/itam/`.

### The shell and the assistant (template 1.0.0-beta.64)

The layout is the template's shadcn sidebar (`AppSidebar`, `NavigationMenu`)
with two application changes: a menu group reads as a heading with its pages
always listed (`sections` on `NavigationMenu`), and the search button sits
beside the logo (`AppSidebar`'s `action`), falling back to an entry under
待办 (`after`) when the sidebar is collapsed. 设置 is the template's System
settings (template 2.0.0-beta.13, 2026-12-09; its settings shell from
template 1.0.0-beta.92, one page of ITAM's own tabs from 2026-10-16): one
menu entry opening the first settings page the viewer may open, a settings
menu by category on every settings page, and a module of several views as
tabs (`SettingsModulePage`). ITAM adds one category, 业务配置 (first, in
`client/routes.ts`), holding 资产管理设置, ITAM's three configuration pages
as one module's tabs (通用, MDM, 流程, in
`client/pages/itam/settings/`), and, on a Demo Mode deployment only, 演示数据
(`client/lib/itam/demo-routes.ts`). The rest is the plugins' own pages:
账号与权限 the Users plugin's (its list ITAM's, through a route override,
with ITAM's additions in `accounts/`) and the Authorization plugin's roles
and permissions; AI the Agents plugin's models, skills and usage, in ITAM's
look; messages, automation and system the notification, scheduler,
Database Explorer and Foundation pages. Each keeps its route name, its
`/settings/...` address and its grant; see [the shell](shell.md).

### What the first load carries (2026-12-18)

Every page's first load is measured against a 2 MB JavaScript budget, so
the shell keeps what a reader may never use out of it:

- The signed-in shell (`client/layouts/app-layout.tsx`) is a chunk of its
  own, lazy in `client/routing/app-router.tsx`: sign-in, sign-up and the
  password pages never download it.
- Behind the first use, each a `lazy()` boundary: the search dialog
  (`components/itam/global-search-dialog.tsx`, and the plugin's own dialog
  in `global-search-dialog.tsx`, split from its provider and shortcut), the
  record drawer's body (`record-drawer-body.tsx`, whose `RecordPane` and
  `PagePane` pages import from there), the calendar in `date-picker.tsx`,
  and each language's calendar locale (`useDayPickerLocale`).
- The assistant's dock (`ai/assistant-dock-slot.tsx`) decides before it
  mounts: on the pages it is hidden on and on a phone it neither loads nor
  asks for the assistant's status.
- 设置 → 流程 draws its charts from layouts generated ahead of time
  (2026-12-19), one JSON file per language in
  `client/pages/itam/settings/flow-layouts/`, which the page reads before
  drawing (`flow-layouts.ts`, `FlowDiagram`'s `layouts`). ELK's worker
  (1.6 MB) loads only for a chart a file does not hold.
  `tests/components/flow-layouts.test.tsx` renders every chart in every
  language and compares the files; after a lifecycle or one of its labels
  changes, run it with `-u` and commit the files. Elsewhere ELK lays a
  diagram out in a Web Worker (`flow-layout.ts`); where no worker starts,
  or a started one fails, the bundled ELK runs on the main thread instead,
  and a failed worker is not reused.
- The shell imports nothing about a domain's fields (2026-12-19):
  `record-view.ts` writes its table of record routes out (checked against
  the domains' modules by `tests/logic/record-view.test.ts`), the global
  search's record memory (`remember-record.tsx`) loads on a record's page
  only, and the sidebar's brand line splits its `<brand>` tag itself
  instead of using react-i18next's `Trans`. Check a new shell import with
  a production build before adding it.
- Loaded when used, not when shown (2026-12-19): a picker's list and its
  command menu (`reference-select-options.tsx`), the import wizard (in the
  import-export plugin's `import-wizard.tsx`), and each of a device's tabs
  (`pages/itam/devices/tab-*.tsx`, one module each).
- ITAM's queries (keys under `['itam', …]`) stay fresh for 15 s
  (`useItamQueryDefaults`), so a component mounting later on a page reads
  what the page already has; a write invalidates what it changes.
  `useCollectionPermissions` asks once per collection for every check a
  page makes together, and a tree's reference names come from the same
  whole-tree read as `TreePath`, reused only when that read is loaded or
  in flight (checked again when the ids' read runs, so a `TreePath` beside
  the names, which starts after them, still makes it one request), and an
  id past the tree's first 500 waits for its own batch rather than reading
  as deleted. The sidebar's 待办 number reads the
  workbench's own `my-work` query on 首页 and `my-work?countsOnly=true`
  elsewhere, so a write refreshes it with one request.
- Each lazy part loads through `lazyChunk()` (`client/lib/chunk-reload.ts`)
  inside a `ChunkBoundary` (`client/components/chunk-boundary.tsx`). A tab
  left open across a release asks for chunks the release removed: the first
  failure (or Vite's `vite:preloadError`, handled in `client/index.tsx`)
  reloads the page once, guarded for five minutes in `sessionStorage`; a
  failure after that shows the boundary's reload card in place of that part
  — the whole page for the shell, a floating card for search, nothing for
  the dock — and keeps the rest of the page. Wrap a new lazy part the same
  way; a bare `lazy()` blanks the whole application when its chunk is gone.
- Also deferred: the repair and disposal dialogs on the device page and the
  chat's plan cards and web-search lines (`ai/plan-card-slot.tsx`,
  `ai/tool-line-slot.tsx`). The dock keeps its draft while hidden: it stays
  mounted in a hidden `<Activity>` once shown, whose queries stop while
  hidden; on a phone it reads the media query on the first render.
- The onboarding planner reads every joiner's runs, kits, devices, stock and
  seats in one batch per table (`joinerFacts`), not per person.
- The authorization catalogue the permission settings pages' six
  `…/options` routes answer is read once and kept for five minutes
  (`server/providers/authorization-options.ts`, used by the ejected copies
  under `server/overrides/@nocobase/`): read per request it described every
  Collection with four queries each.

What still loads with every signed-in page is the framework and the
plugins' client registrations (the main bundle, about 1.45 MB), every
registered plugin's locale, ITAM's own locale file, and the chat panel the
Agents plugin preloads once the page is idle; with them most signed-in
pages stay above 2 MB.

## Interface languages

The interface is offered in twelve languages: en-US, zh-CN, zh-TW, ja-JP, es-ES, pt-BR, fr-FR, de-DE, vi-VN and
id-ID (2026-10-23), the codes the NocoBase plugins ship their own copy in, and ko-KR and ru-RU (2026-10-26), which
the plugins do not ship yet: in those two, ITAM's own pages are translated and a plugin's pages (sign-in, users,
roles, the Agents settings, scheduled tasks, notifications) read in English until the plugin adds them. Each has, on the client, `client/locales/<L>.ts`
(the application's copy), `system/<L>.ts` and `system/settings-<L>.ts` (the template's), `admin/<L>.ts` (the settings
pages; en-US and zh-CN are the pairs in `admin/index.ts`) and a file in
`client/extensions/nocobase-device-approval/locales/`, and on the server `server/locales/<L>.ts`; both
`index.ts` loaders list all twelve, and `pnpm nocobase locales check` holds them equal. That check reads every `.ts` file
beside a loader as a language, which is why the settings copy lives in a folder. `AppResource` and the other locale
types make a key missing from any language a type error, so a new string is written in all twelve. The calendar follows
the language through `dayPickerLocale()` (`client/lib/itam/day-picker-locale.ts`). Only the interface is translated:
demo data, seeds, scheduled-task titles and the assistant's prompts stay Chinese or English and fall back to English.

The assistant is the Agents plugin's chat: its own ✦ button, panel and
conversation pages since 2026-12-11, with ITAM's plan cards and tool lines
added in `client/layouts/agent-chat.tsx`.
A page that shows a record pins it with `useAiPageContext` and asks through
`useItamAi` (`client/lib/itam/ai-chat.tsx`); a form filled from material asks
`useAiReading` (`POST /itam/ai/read`). The assistant reads through the `itam`
commands and changes things only as a plan the person confirms on its card
(`client/components/itam/ai/plan-card.tsx`); see [the assistant](itam-assistant.md). Pages register
no frontend tools: the chat has none.

## From `references/frontend/references/styling.md` (was `components-and-styling.md`)

### Shared tag appearance

All application tags use `Badge` from `client/components/ui/badge.tsx`;
status and urgency components compose it rather than styling separate spans.
`client/styles.css` defines the shared `[data-slot='badge']` contract: medium
radius, xs text, medium weight, px-2 / py-0.5 padding and no border. Neutral
outline variants use a muted fill. Background/text colors still convey status.
The slot rule also covers plugin-owned Badge copies without editing Registry
sources. The Agents plugin's own tag, `AgTag` (a pill marked
`data-tone`), is not a Badge; `client/styles.css` gives it the template's badge
shape (not ITAM's), keeping its tones and status dot (2026-12-11). Do not override tag typography, radius or padding in individual pages.
Step numbers, timeline dots and avatars are not tags.

### Detail information columns

All ITAM detail pages use the narrow layout and one `InfoCard` containing
`InfoSection` groups. Group headings share a bottom divider; label/value rows
use `InfoRow`. Use the same components for master data and business records;
do not give each group a separate card.

### One pair of list / detail pages

Every collection with a list and a detail page renders through
`DomainListPage` / `DomainDetailPage` (`client/pages/itam/domain-*.tsx`),
driven by a `DomainConfig` (`client/lib/itam/domain.ts`). Master data is no
exception since 2026-09-28: `masterDomain(name)` in
`client/pages/itam/master/master-domain.tsx` builds the config from
`client/lib/itam/master-data.ts`, and its reference-data pieces (tree, count
columns, a model's category kind, person actions, child creation, field
template, ancestor breadcrumb) live in `master-domain-parts.tsx`. A new need
is an optional `DomainConfig` slot that other collections leave unset, not a
page of its own.

## From `references/frontend/references/theme.md` (was `theme-tokens.md`)

| Tokens                                              | Meaning / consumers                                                  |
| --------------------------------------------------- | -------------------------------------------------------------------- |
| `--background`, `--foreground`                      | Page surface and default text                                        |
| `--card`, `--card-foreground`                       | Cards and panels                                                     |
| `--popover`, `--popover-foreground`                 | Floating menus and popovers                                          |
| `--primary`, `--primary-foreground`                 | Primary actions                                                      |
| `--secondary`, `--secondary-foreground`             | Secondary actions                                                    |
| `--muted`, `--muted-foreground`                     | Subtle surfaces and supporting text                                  |
| `--accent`, `--accent-foreground`                   | Interactive highlighted surfaces                                     |
| `--destructive`                                     | Destructive actions and errors                                       |
| `--destructive-foreground`                          | Text on a solid destructive background (the lost badge)              |
| `--link`                                            | Inline text links (`text-link`): record names, tree paths, 展开/收起 |
| `--warning` / `--warning-foreground`                | A caution notice or badge (`bg-warning text-warning-foreground`)     |
| `--info` / `--info-foreground`                      | A calm classifying badge (`bg-info text-info-foreground`), e.g. 永久 |
| `--border`, `--input`, `--ring`                     | General borders, input borders/surfaces, focus indicators            |
| `--chart-1` through `--chart-5`                     | Five chart series colors                                             |
| `--sidebar`, `--sidebar-foreground`                 | Navigation surface and text                                          |
| `--sidebar-primary`, `--sidebar-primary-foreground` | Selected navigation surface and text                                 |
| `--sidebar-accent`, `--sidebar-accent-foreground`   | Navigation hover surfaces and text                                   |
| `--sidebar-border`, `--sidebar-ring`                | Navigation dividers and focus indicators                             |
