---
function: Repairs
---

```json
[
  {
    "key": "repairs.completeOwnerOrSupervisor",
    "title": "Only a repair's owner or a supervisor completes it",
    "expected": "The IT support person who owns an in-progress repair can complete it and the repair shows its result. The IT Asset Manager, who may delete repairs, can complete another person's repair. The other IT support person sees no Complete action and a direct request is refused with the repair still in progress.",
    "permission": true
  },
  {
    "key": "repairs.create",
    "title": "A technician opens a repair for a device",
    "expected": "The numbered repair is in progress and the device is under repair."
  },
  {
    "key": "repairs.edit",
    "title": "A technician changes a repair to internal service",
    "expected": "The repair no longer names an external vendor."
  },
  {
    "key": "repairs.cancel",
    "title": "An operator closes a repair that was never performed",
    "expected": "The repair shows Canceled."
  },
  {
    "key": "repairs.correct",
    "title": "A technician corrects a completed repair",
    "expected": "The updated result, date and notes appear on the finished repair."
  },
  {
    "key": "repairs.delete",
    "title": "A supervisor removes a repair filed by mistake",
    "expected": "The repair disappears and the device leaves repair.",
    "permission": true
  },
  {
    "key": "repairs.attachments",
    "title": "A technician checks service documentation",
    "expected": "The repair lists its attached report."
  }
]
```
