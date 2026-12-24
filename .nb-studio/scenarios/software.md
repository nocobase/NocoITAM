---
function: Software products
---

```json
[
  {
    "key": "software.website",
    "title": "An operator saves a software product website suggested by AI",
    "expected": "A suggested hostname without a protocol appears as an HTTPS link on the saved product."
  },
  {
    "key": "software.keepWebsite",
    "title": "An operator requests a product update without a new website",
    "expected": "An empty website from the assistant cannot clear the existing website."
  },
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
