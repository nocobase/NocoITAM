---
function: Locations
---

```json
[
  {
    "key": "locations.concurrentDelete",
    "title": "An operator deletes a location while another registers stock there",
    "expected": "The location remains listed if the stock is saved. Stock cannot be saved against a deleted location."
  },
  {
    "key": "locations.create",
    "title": "An operator adds a location",
    "expected": "The directory lists the new location under the supplied name.",
    "permission": true
  },
  {
    "key": "locations.edit",
    "title": "An operator renames a location",
    "expected": "The location detail shows the new name after reopening.",
    "permission": true
  },
  {
    "key": "locations.delete",
    "title": "An operator removes an unused location",
    "expected": "The deleted location no longer appears in the directory.",
    "permission": true
  },
  {
    "key": "locations.related",
    "title": "An operator checks the location’s related records",
    "expected": "The record’s tabs show its child locations, employees, stock and devices without unrelated entries."
  }
]
```
