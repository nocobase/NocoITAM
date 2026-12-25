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
    "key": "categories.rename_field",
    "title": "An operator renames an extended field that records already use",
    "expected": "The field shows its new label and every record keeps the value it held. The key of a field in use cannot be changed, and the field can be hidden but not deleted."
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
