---
function: To-dos
---

```json
[
  {
    "key": "workbench.restrictedReminders",
    "title": "An operator reviews reminders with limited inventory access",
    "expected": "Counts, previews, and reminder lists exclude inaccessible assets.",
    "permission": true
  },
  {
    "key": "workbench.auditOverdue",
    "title": "An operator identifies devices overdue for a stocktake",
    "expected": "The reminder lists devices past their category or default cycle and those never counted. Recently counted and disposed devices are absent."
  },
  {
    "key": "workbench.myCardsByOwner",
    "title": "An operator finds assigned work in the personal view",
    "expected": "The personal view lists approvals awaiting the reader and excludes those awaiting another approver.",
    "permission": true
  },
  {
    "key": "workbench.risks",
    "title": "An operator checks stock below its minimum",
    "expected": "The low-stock reminder lists the items below their thresholds."
  },
  {
    "key": "workbench.loans",
    "title": "An operator reviews overdue loans",
    "expected": "The overdue list identifies the overdue devices and distinguishes the reader's own work. A reader without permission to return devices sees no overdue loan tasks.",
    "permission": true
  },
  {
    "key": "workbench.joiners",
    "title": "An operator finds unfinished onboarding work",
    "expected": "Joiners with outstanding equipment stay on the board until their kits are complete."
  },
  {
    "key": "workbench.leavers",
    "title": "The team checks a departing employee's outstanding work",
    "expected": "The leaver card includes unresolved responsibilities even when the person holds no equipment. The card shows only work the reader has permission to handle. Progress matches the visible handover checklist, excluding hidden assets from both counts.",
    "permission": true
  },
  {
    "key": "workbench.renewals",
    "title": "An operator reviews idle subscriptions",
    "expected": "The idle subscription reminder excludes perpetual licenses."
  }
]
```
