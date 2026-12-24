---
function: Employee onboarding and offboarding
---

```json
[
  {
    "key": "people.visibleAssets",
    "title": "An operator checks a person’s assets",
    "expected": "Holdings, assigned seats, installed components, and online device warnings show only permitted records and fields.",
    "permission": true
  },
  {
    "key": "people.markLeftByItRoles",
    "title": "IT staff mark an employee as having left",
    "expected": "IT support marks an employee as left and the person shows the Left tag with their holdings listed for handover. A Member-only person is refused and the employee stays active.",
    "permission": true
  },
  {
    "key": "people.onboardingAdviceOwnerOnly",
    "title": "Only a joiner's onboarding owner asks Asset Steward for equipment suggestions",
    "expected": "The IT person named as the joiner's onboarding owner can ask for suggestions and sees them on the joiner. Another IT person is refused with a message that only the onboarding owner can ask.",
    "permission": true
  },
  {
    "key": "people.kit",
    "title": "An operator checks a joiner's equipment requirements",
    "expected": "The plan uses the position kit first and falls back to the department or its parent."
  },
  {
    "key": "people.allocation",
    "title": "The team plans equipment for several joiners",
    "expected": "The earliest joiner gets first consideration for available equipment, incoming purchases and returns."
  },
  {
    "key": "people.allocationByRole",
    "title": "The onboarding card offers only the operations a role allows",
    "expected": "A person who may view a joiner but not hand over equipment sees the plan without Reserve, Assign, Issue, seat or bulk actions. IT support sees them and can carry them out.",
    "permission": true
  },
  {
    "key": "people.waive",
    "title": "An operator waives a kit item",
    "expected": "The waived quantity is deducted from the joiner's outstanding requirements."
  },
  {
    "key": "people.reinstate",
    "title": "An operator reinstates a waived item",
    "expected": "The quantity is required again in the onboarding plan."
  },
  {
    "key": "people.start",
    "title": "An operator checks a new hire on the first day",
    "expected": "The person's status changes from upcoming to active on the hire date."
  },
  {
    "key": "people.disable",
    "title": "An administrator checks access after an employee leaves",
    "expected": "The linked account is disabled on departure. An independently disabled account stays disabled if the date is corrected.",
    "permission": true
  },
  {
    "key": "people.handover",
    "title": "An operator identifies a departing employee’s open responsibilities",
    "expected": "The handover lists only records and fields the viewer can read among the employee’s open responsibilities.",
    "permission": true
  },
  {
    "key": "people.departureHistory",
    "title": "An operator reviews an employee’s departure history",
    "expected": "IT support and asset managers see the original departure snapshot. Readers with partial access see neither its details nor its total.",
    "permission": true
  },
  {
    "key": "people.recover",
    "title": "An operator checks progress after recovering equipment",
    "expected": "Progress counts only visible holdings and responsibilities. Hidden items never appear as recovered.",
    "permission": true
  },
  {
    "key": "people.order",
    "title": "An operator requests equipment missing from a kit",
    "expected": "Open new-hire orders cover outstanding items in the same department, earliest start date first, even when requested before or after the start date. Each unit counts once. Late deliveries appear as incoming, with no prompt to reorder covered items."
  },
  {
    "key": "people.transfer",
    "title": "An operator transfers a leaver’s responsibilities",
    "expected": "The selected open records show their replacement owner."
  },
  {
    "key": "people.create",
    "title": "An operator adds an employee",
    "expected": "The directory lists the new employee under the supplied name."
  },
  {
    "key": "people.edit",
    "title": "An operator renames an employee",
    "expected": "The employee detail shows the new name after reopening."
  },
  {
    "key": "people.delete",
    "title": "An operator removes an unused employee",
    "expected": "The deleted employee no longer appears in the directory.",
    "permission": true
  },
  {
    "key": "people.related",
    "title": "An operator checks the employee’s related records",
    "expected": "The record’s tabs show its holdings without unrelated entries."
  },
  {
    "key": "people.inlinePosition",
    "title": "An asset manager sets an employee's position in place, adding one the department lacks",
    "expected": "The employee shows the new position, and the department's position list includes it."
  }
]
```
