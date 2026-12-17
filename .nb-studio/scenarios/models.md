---
function: Models
---

```json
[
  {
    "key": "models.create",
    "title": "An operator adds a model",
    "expected": "The directory lists the new model under the supplied name.",
    "permission": true
  },
  {
    "key": "models.edit",
    "title": "An operator renames a model",
    "expected": "The model detail shows the new name after reopening.",
    "permission": true
  },
  {
    "key": "models.delete",
    "title": "An operator removes an unused model",
    "expected": "The deleted model no longer appears in the directory.",
    "permission": true
  },
  {
    "key": "models.related",
    "title": "An operator checks the model’s related records",
    "expected": "The record’s tabs show its devices and stock without unrelated entries."
  }
]
```
