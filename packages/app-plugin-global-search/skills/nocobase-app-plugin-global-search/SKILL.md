---
name: nocobase-app-plugin-global-search
description: Add a ⌘K global search to a NocoBase 3 application with @nocobase/app-plugin-global-search — the application's records grouped by list with filter chips, its pages and quick-create commands, conversations or any other source, and an optional "ask the assistant" answered in the box. Use when an application needs one search across its lists, or when changing what a search group finds, who may see it, how a result opens or what the box offers before anything is typed. Not for searching inside one list, which is that list's own filter.
---

# Global search

The plugin draws the box and runs the searches; the application knows its data. On the server an application registers one group per list it offers, each answering a term with the rows the caller may read. On the client it renders one dialog, naming how each group's rows read and open, and adding sources the browser answers itself, such as pages and commands.

## Prerequisites

- Register the plugin's server and client entries: `pnpm nocobase plugin register @nocobase/app-plugin-global-search`. The client entry carries the dialog's translations.
- The authentication plugin must be registered: the route is signed in. When the authorization plugin is registered too, its context is set on the request before any group runs.

## Register a record group on the server

From a server provider's `boot()`, resolve `globalSearchToken` from `@nocobase/app-plugin-global-search/server/tokens` and call `register({ key, search })` once per group. It returns a `release()` function: keep it and call it from the provider's `shutdown()`. Check `container.has(globalSearchToken)` first when the plugin is optional for the application.

- `key` is camelCase and unique; the client names the same key.
- `search(request, term, limit)` returns `{ total, rows }`: how many records match and the first `limit` of them, as plain objects with an `id` and whatever the client's `title` and `detail` read (references already resolved to names). Return `null` when the caller may not read the list at all; the group is then left out, as is one with no match. Decide who may read it here, with the application's own permission check, and only return the fields that caller may read.
- Groups run in parallel. Keep each to one indexed query and cache per-request decisions (a `WeakMap` keyed by the request works).

## Render the dialog

Wrap the shell in `GlobalSearchProvider` (it owns the open state, the typed words and ⌘K), and render `GlobalSearchDialog` inside whatever context a result needs to open in, such as a record drawer. `useGlobalSearch()` gives buttons `setOpen`; `GLOBAL_SEARCH_SHORTCUT` is the shortcut's label for a tooltip.

- `groups`: one per server group, in the order to show them, with its `label`, `icon`, `title(row)`, `detail(row)`, `open(row)` and `showAll(term)` (offered when there are more matches than shown, such as the list searched for the same words). Picking a group's chip reads that group again with more rows.
- `sources`: anything else, each with a `key`, `label`, `icon` and either `items(term)` (found at once in the browser) or `load(term, signal)` (a request, only once something is typed). `kind: 'navigation'` (pages, commands) shows before anything is typed and after the records once something is; `'content'` (such as conversations) shows with the records. Filter with `matchesSearch(text, term)` so every source matches words the same way. Offer only what the viewer may open or do.
- `ask`: left out, the box only searches. Given, the box gains an ask tab and an ask row under the results: `start(question)` sends the question and resolves to an id (such as a new conversation's), and `Answer` renders in the box with the question, that id, `back()` and `close()`. Make the answer a normal, titled conversation the person can find again rather than a temporary one.
- `placeholder`: what the box searches, in the application's words.

## Route

`GET /api/globalSearch/records?q=&groups=&limit=` answers `{ data: [{ key, total, rows }] }` in registration order, without the groups that answered `null` or found nothing. `groups` is a comma-separated list of keys; `limit` is 1–50 (default 5). It answers `401` without a session and `400` for an empty `q`.

## Verification

- Search as a role that cannot read one of the lists: its group is absent from the route's answer and the dialog, and the direct request with `groups=<that key>` answers an empty list.
- Type words matching several groups: each shows its first rows and its count on a chip; picking a chip shows more of that group, and changing the words to ones it has nothing for shows everything else.
- Open the dialog without typing: the pages and commands the viewer may use, and no others.
- With `ask`, ask a question, go back, and find the conversation again.
