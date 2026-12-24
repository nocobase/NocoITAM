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
    "title": "IT support and IT Asset Managers open repairs for devices",
    "expected": "Each IT role can create a numbered repair that shows the selected kind of fault and is in progress. The device is under repair. A member without create permission is refused and no repair is created.",
    "permission": true
  },
  {
    "key": "repairs.scrapNeedsDisposal",
    "title": "Scrapping instead of repairing needs permission to create disposals",
    "expected": "A repair owner without permission to create disposals sees Keep repairing but no scrap option, and the repair stays in progress. With the permission, the repair closes and its disposal form opens.",
    "permission": true
  },
  {
    "key": "repairs.edit",
    "title": "A technician changes a repair to internal service",
    "expected": "The repair no longer names an external vendor."
  },
  {
    "key": "repairs.editFaultOnPhone",
    "title": "A technician rewrites a repair's fault description on a phone",
    "expected": "On a 390 px touch screen the fault description shows its Edit and Copy icons without hovering, the Edit button in its pop-up opens the editor with a tap, and after Save the repair shows the new description. A reader who may not edit repairs sees Copy but no Edit.",
    "permission": true
  },
  {
    "key": "repairs.cancel",
    "title": "An operator closes a repair that was never performed",
    "expected": "The repair shows Canceled. An unrelated technician without supervisory rights cannot cancel the repair.",
    "permission": true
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
