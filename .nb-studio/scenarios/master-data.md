---
function: Master data
---

```json
[
  {
    "key": "masterData.scopedCounts",
    "title": "An operator compares related counts in a directory",
    "expected": "The list counts only readable records linked to visible directory entries.",
    "permission": true
  },
  {
    "key": "masterData.overview",
    "title": "An operator finds the available master data lists",
    "expected": "The overview links to the corresponding directories."
  },
  {
    "key": "masterData.position",
    "title": "An operator renames a department position",
    "expected": "The new position name follows its holders and onboarding kit."
  },
  {
    "key": "masterData.kit",
    "title": "An operator defines a kit for a department position",
    "expected": "The department shows the saved requirements for that position."
  },
  {
    "key": "masterData.move",
    "title": "An operator moves a location subtree",
    "expected": "Descendant paths reflect the new parent."
  },
  {
    "key": "masterData.dependencies",
    "title": "An operator checks whether a manufacturer is still in use",
    "expected": "A manufacturer referenced by models cannot be removed."
  },
  {
    "key": "masterData.kitEdit",
    "title": "An operator updates a kit",
    "expected": "The department shows the revised item quantity."
  },
  {
    "key": "masterData.kitDelete",
    "title": "A manager removes an onboarding kit",
    "expected": "The selected kit is absent from the department.",
    "permission": true
  }
]
```
