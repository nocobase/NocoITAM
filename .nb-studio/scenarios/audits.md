---
function: Stocktakes
---

```json
[
  {
    "key": "audits.concurrentDelete",
    "title": "An operator starts a stocktake while another deletes it",
    "expected": "A started stocktake retains its device snapshot. If deletion wins, no stocktake or device snapshot remains."
  },
  {
    "key": "audits.visibleItems",
    "title": "A reader checks the devices in a stocktake",
    "expected": "Both the preview and the started stocktake open without revealing restricted items or device details. An empty preview explains that access may be limited.",
    "permission": true
  },
  {
    "key": "audits.countByItRoles",
    "title": "IT staff record a stocktake count",
    "expected": "The item and counted total reflect the count. A recorded destination location keeps its name and type when reopened. A Member cannot open the task or change the count.",
    "permission": true
  },
  {
    "key": "audits.create",
    "title": "An operator plans a stocktake",
    "expected": "The new stocktake names the responsible operator."
  },
  {
    "key": "audits.createDiscard",
    "title": "An operator closes a new stocktake after only choosing its scope",
    "expected": "With only locations, departments, categories, devices or executors chosen, Cancel, the close button, Esc and a click outside each ask Discard changes? first. Keep editing keeps the choices; after Discard, reopening shows an empty form."
  },
  {
    "key": "audits.edit",
    "title": "An operator revises a planned stocktake",
    "expected": "Reopening the task shows the revised details."
  },
  {
    "key": "audits.editDateRange",
    "title": "An operator moves a planned stocktake's end date before its start",
    "expected": "Saving is refused with the message that the planned end is before the planned start, and the task keeps its previous planned dates."
  },
  {
    "key": "audits.start",
    "title": "An operator starts counting the scoped devices",
    "expected": "The previewed scope becomes a fixed list when counting starts.",
    "permission": true
  },
  {
    "key": "audits.extra",
    "title": "A counter records an unregistered device",
    "expected": "The stocktake includes the extra item as a difference."
  },
  {
    "key": "audits.finish",
    "title": "A counter finishes a clean stocktake",
    "expected": "A count with no differences completes immediately."
  },
  {
    "key": "audits.resolve",
    "title": "An operator resolves the outstanding differences",
    "expected": "The stocktake completes once the differences have been resolved."
  },
  {
    "key": "audits.cancel",
    "title": "An operator cancels a count in progress",
    "expected": "The task closes as canceled with the supplied reason."
  },
  {
    "key": "audits.delete",
    "title": "A manager deletes an unstarted count",
    "expected": "The planned task disappears from the list.",
    "permission": true
  },
  {
    "key": "audits.attachments",
    "title": "A counter checks supporting evidence",
    "expected": "The stocktake lists its attached evidence."
  }
]
```
