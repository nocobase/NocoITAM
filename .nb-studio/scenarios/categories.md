---
function: Categories
---

```json
[
  {
    "key": "categories.create",
    "title": "An operator adds a category",
    "expected": "The directory lists the new category under the supplied name."
  },
  {
    "key": "categories.edit",
    "title": "An operator renames a category",
    "expected": "The category detail shows the new name after reopening."
  },
  {
    "key": "categories.delete",
    "title": "An operator removes an unused category",
    "expected": "The deleted category no longer appears in the directory.",
    "permission": true
  },
  {
    "key": "categories.related",
    "title": "An operator checks the category’s related records",
    "expected": "The record’s tabs show its child categories, models and software products without unrelated entries."
  },
  {
    "key": "categories.move",
    "title": "An operator moves a category",
    "expected": "The category appears under the new parent in the tree."
  }
]
```
