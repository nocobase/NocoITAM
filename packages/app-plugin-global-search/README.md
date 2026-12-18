# @nocobase/app-plugin-global-search

One search box over an application: the records it registers, grouped by the list they belong to with each group's count as a filter chip; its pages and quick commands, matched by name; anything else it adds, such as conversations; and, optionally, a question to an assistant answered in the box. With the Agents plugin, the same search is a tool (`search_records`) its conversations can call for the person chatting. It opens with ⌘K (Ctrl+K elsewhere). The plugin owns the dialog, the shortcut, the route that runs the searches and the registry behind it; the application decides what each group finds, who may read it, how a record opens and what the assistant is. It started in NocoITAM and keeps no ITAM-specific names, so other applications can register their own groups unchanged.

## Using it

Register the plugin, register each record group from a server provider's `boot()` through `globalSearchToken`, wrap the shell in `GlobalSearchProvider` and render `GlobalSearchDialog` with the groups' labels and how they open, plus any page, command or other sources; give the provider a `recentKey` to list the records each person opened lately. The plugin's skill, [`skills/nocobase-app-plugin-global-search`](skills/nocobase-app-plugin-global-search/SKILL.md), describes the contract, the route and an example.

## Public exports

| Export                                       | What it is                                                                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `./server`                                   | The server plugin: the registry provider and `GET /api/globalSearch/records`.                   |
| `./server/tokens`                            | `globalSearchToken` and the group and match types.                                              |
| `./client`                                   | The client plugin (the dialog's translations) and the components, hooks and types below.        |
| `./client/components/global-search`          | `GlobalSearchProvider`, `useGlobalSearch`, `GlobalSearchDialog`, `matchesSearch`, the shortcut. |
| `./client/components/global-search-provider` | The provider, its hook, `matchesSearch` and the shortcut, without the dialog.                   |
| `./client/components/global-search-dialog`   | `GlobalSearchDialog` alone, for an application that loads it when the box first opens.          |

## Verification

```bash
pnpm --filter @nocobase/app-plugin-global-search lint
pnpm --filter @nocobase/app-plugin-global-search typecheck
pnpm --filter @nocobase/app-plugin-global-search test
pnpm --filter @nocobase/app-plugin-global-search build
```
