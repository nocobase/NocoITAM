---
function: Software products
---

```json
[
  {
    "key": "software.create",
    "title": "An operator adds a software product",
    "expected": "The directory lists the new software product under the supplied name."
  },
  {
    "key": "software.edit",
    "title": "An operator renames a software product",
    "expected": "The software product detail shows the new name after reopening."
  },
  {
    "key": "software.delete",
    "title": "An operator removes an unused software product",
    "expected": "The deleted software product no longer appears in the directory.",
    "permission": true
  },
  {
    "key": "software.related",
    "title": "An operator checks the software product’s related records",
    "expected": "The record’s tabs show its entitlements without unrelated entries."
  }
]
```
