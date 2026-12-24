---
function: Asset management settings
---

```json
[
  {
    "key": "settings.itRolesOnly",
    "title": "IT staff change general asset settings",
    "expected": "The saved general settings persist after reload. A Member cannot open or change them.",
    "permission": true
  },
  {
    "key": "settings.numbering",
    "title": "An administrator changes device numbering",
    "expected": "New device numbers use the configured prefix and width, skip ahead to a higher start, and keep increasing if the start is lowered. Existing device numbers stay unchanged.",
    "permission": true
  },
  {
    "key": "settings.thresholds",
    "title": "An operator adjusts reminder thresholds",
    "expected": "The saved limits remain visible on the settings page.",
    "permission": true
  },
  {
    "key": "settings.flows",
    "title": "An administrator restricts order approvers",
    "expected": "The saved range lists eligible approvers for purchase orders. Only permission sets granting that approval are available, including unassigned sets. An administrator can remove obsolete selections but cannot save a restricted range with no eligible approvers.",
    "permission": true
  },
  {
    "key": "settings.disposals",
    "title": "An administrator restricts disposal approvers",
    "expected": "The saved range lists eligible approvers for disposals. Only permission sets granting that approval are available, including unassigned sets. An administrator can remove obsolete selections but cannot save a restricted range with no eligible approvers.",
    "permission": true
  },
  {
    "key": "settings.schedules",
    "title": "An operator pauses a scheduled job",
    "expected": "The selected schedule is disabled in the schedule list.",
    "permission": true
  },
  {
    "key": "settings.resume",
    "title": "An operator resumes a paused job",
    "expected": "The schedule is enabled again.",
    "permission": true
  }
]
```
