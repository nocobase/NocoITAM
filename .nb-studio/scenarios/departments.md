---
function: Departments
---

```json
[
  {
    "key": "departments.create",
    "title": "An operator adds a department",
    "expected": "The directory lists the new department under the supplied name."
  },
  {
    "key": "departments.edit",
    "title": "An operator renames a department",
    "expected": "The department detail shows the new name after reopening."
  },
  {
    "key": "departments.delete",
    "title": "An operator removes an unused department",
    "expected": "The deleted department no longer appears in the directory.",
    "permission": true
  },
  {
    "key": "departments.related",
    "title": "An operator checks the department’s related records",
    "expected": "The record’s tabs show its child departments, employees and devices without unrelated entries."
  },
  {
    "key": "departments.move",
    "title": "An operator moves a department",
    "expected": "The department tree reflects its new parent."
  }
]
```
