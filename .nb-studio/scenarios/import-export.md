---
function: CSV import and export
---

```json
[
  {
    "key": "importExport.exportByGrant",
    "title": "An operator exports the device list",
    "expected": "The CSV contains only readable device fields. Users without Export cannot download it.",
    "permission": true
  },
  {
    "key": "importExport.import",
    "title": "An operator imports new vendors",
    "expected": "Validated vendor rows appear in the vendor list after import.",
    "permission": true
  },
  {
    "key": "importExport.preview",
    "title": "An operator checks a CSV before import",
    "expected": "The preview identifies invalid rows before any records are created."
  }
]
```
