---
name: nocobase-app-plugin-global-search
description: Add a ⌘K global search to a NocoBase 3 application with @nocobase/app-plugin-global-search — the application's records grouped by list with filter chips, its pages and quick-create commands, conversations or any other source, an optional "ask the assistant" answered in the box, and the same record search as a tool for the Agents plugin's conversations. Use when an application needs one search across its lists, or when changing what a search group finds, who may see it, how a result opens, what the box offers before anything is typed, or which search tool an assistant has. Not for searching inside one list, which is that list's own filter.
---

# Global search

The plugin draws the box and runs the searches; the application knows its data. On the server an application registers one group per list it offers, each answering a term with the rows the caller may read. On the client it renders one dialog, naming how each group's rows read and open, and adding sources the browser answers itself, such as pages and commands.

## Prerequisites

- Register the plugin's server and client entries: `pnpm nocobase plugin register @nocobase/app-plugin-global-search`. The client entry carries the dialog's translations.
- The authentication plugin must be registered: the route is signed in. When the authorization plugin is registered too, its context is set on the request before any group runs.

## Register a record group on the server

From a server provider's `boot()`, resolve `globalSearchToken` from `@nocobase/app-plugin-global-search/server/tokens` and call `register({ key, search })` once per group. It returns a `release()` function: keep it and call it from the provider's `shutdown()`. Check `container.has(globalSearchToken)` first when the plugin is optional for the application.

- `key` is camelCase and unique; the client names the same key.
- `search(reader, term, limit)` returns `{ total, rows }`: how many records match and the first `limit` of them, as plain objects with an `id` and whatever the client's `title` and `detail` read (references already resolved to names). Return `null` when the reader may not read the list at all; the group is then left out, as is one with no match. Decide who may read it here, with the application's own permission check, and only return the fields that reader may read.
- `reader` is `{ userId, request? }`. The search box sends its request, authenticated and with the authorization context set; the agent tool has only `userId`, the person chatting. Decide from the request when there is one, and from `userId` otherwise, reaching the same decision either way.
- `description`, optional, says in English what the group holds; the agent tool lists it beside the key.
- Groups run in parallel. Keep each to one indexed query and cache per-search decisions (a `WeakMap` keyed by the `reader` object works: each search makes one).

## Render the dialog

Wrap the shell in `GlobalSearchProvider` (it owns the open state, the typed words and ⌘K), and render `GlobalSearchDialog` inside whatever context a result needs to open in, such as a record drawer. `useGlobalSearch()` gives buttons `setOpen`; `GLOBAL_SEARCH_SHORTCUT` is the shortcut's label for a tooltip.

- `groups`: one per server group, in the order to show them, with its `label`, `icon`, `title(row)`, `detail(row)`, `open(row)` and `showAll(term)` (offered when there are more matches than shown, such as the list searched for the same words). Picking a group's chip reads that group again with more rows.
- `sources`: anything else, each with a `key`, `label`, `icon` and either `items(term)` (found at once in the browser) or `load(term, signal)` (a request, only once something is typed). `kind: 'navigation'` (pages, commands) shows before anything is typed and after the records once something is; `'content'` (such as conversations) shows with the records. Filter with `matchesSearch(text, term)` so every source matches words the same way. Offer only what the viewer may open or do.
- `ask`: left out, the box only searches. Given, the box gains an ask tab and an ask row under the results: `start(question)` sends the question and resolves to an id (such as a new conversation's), and `Answer` renders in the box with the question, that id, `back()` and `close()`. Make the answer a normal, titled conversation the person can find again rather than a temporary one.
- `placeholder`: what the box searches, in the application's words; `hint`: the line shown before anything is typed when no source lists anything then, such as what the box matches. An application that offers only records passes no `sources` and a `hint`.
- A navigation source with `layout: 'row'` is laid out before anything is typed as one line of buttons under the list (the recent records first), outside what the arrow keys move through: for a few create commands that should not push the records down.
- Recent records: give `GlobalSearchProvider` a `recentKey` naming the application and the signed-in user, and the box lists the records opened from it (up to eight, latest first, in this browser) before anything is typed, each with its group's icon and name, reopening through the group's `open` with a row of only its `id`. Call `useGlobalSearch()?.remember({ group, id, title })` where the application opens a record itself, such as its detail page, so those count too.

## The agent tool

When the Agents plugin is registered, the plugin gives its native conversations a tool, `GLOBAL_SEARCH_TOOL` (`search_records`): a keyword search over the registered groups for the person chatting, through the same `search` hooks, so a question asked from the box (or anywhere in the chat) can find the application's records without the application writing a tool. It answers each group that matched with its total and first rows (10 by default, at most 20); the page sees what was searched and the counts, never the rows. It finds by words only — a question that needs a field, a status or a date range needs a tool of the application's.

The plugin offers it through a global scope that sets the tool list to the Agents plugin's default (`bash`, `skill`) plus the search. A scope's tool list replaces the one before it, so an application whose own scope sets a tool list calls `registry.offerAgentTool(false)` from its provider's `boot()` and, to keep the search, lists `GLOBAL_SEARCH_TOOL` in its own list. Turn it off too when the application has its own search tool, so the model does not choose between two. `ask` needs one or the other: an assistant that cannot search answers without the records.

## Route

`GET /api/globalSearch/records?q=&groups=&limit=` answers `{ data: [{ key, total, rows }] }` in registration order, without the groups that answered `null` or found nothing. `groups` is a comma-separated list of keys; `limit` is 1–50 (default 5). It answers `401` without a session and `400` for an empty `q`.

## Verification

- Search as a role that cannot read one of the lists: its group is absent from the route's answer and the dialog, and the direct request with `groups=<that key>` answers an empty list.
- Type words matching several groups: each shows its first rows and its count on a chip; picking a chip shows more of that group, and changing the words to ones it has nothing for shows everything else.
- Open the dialog without typing: the pages and commands the viewer may use, and no others.
- With `ask`, ask a question, go back, and find the conversation again.
- With the Agents plugin, ask a question that names a record: the answer comes from the tool (its line in the chat shows the words searched), and a person who may not read a list gets nothing from it.
