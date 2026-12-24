---
function: Global search
---

```json
[
  {
    "key": "globalSearch.literal",
    "title": "A reader searches for punctuation in an asset identifier",
    "expected": "Percent signs, underscores, and backslashes match those exact characters in the results."
  },
  {
    "key": "globalSearch.onlyReadableResults",
    "title": "Global search shows only records the reader may read",
    "expected": "Searching a seeded device serial number in the search box shows the device to IT support. A Member-only person searching the same text sees no result from any asset, order or person.",
    "permission": true
  },
  {
    "key": "globalSearch.openRecord",
    "title": "A user opens a record from the search results",
    "expected": "Selecting a matching record in its group opens that record in a drawer on the current page, without leaving it."
  },
  {
    "key": "globalSearch.command",
    "title": "A user starts a new record from search",
    "expected": "The creation form opens for the selected record type. Users without create permission for that record type do not see its creation command.",
    "permission": true
  },
  {
    "key": "globalSearch.commandSameList",
    "title": "A user starts a new record from search while already on that list",
    "expected": "The creation form opens empty over the list, and opens empty again each time after it is closed. Going back from the record it created shows the list without the form."
  },
  {
    "key": "globalSearch.filterGroup",
    "title": "A user narrows search results to one group and searches for other words",
    "expected": "With a group chip picked, the list and every chip count show only matches for the words now typed, never rows or counts from the earlier words. The counts exclude records the reader cannot access.",
    "permission": true
  },
  {
    "key": "globalSearch.askedQuestionListed",
    "title": "A user asks Asset Steward a question from the global search",
    "expected": "Without reloading the page, the conversation list shows a conversation titled with the question."
  }
]
```
