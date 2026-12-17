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
  },
  {
    "key": "importExport.reimportExport",
    "title": "An operator re-imports an exported list whose references hold IDs",
    "expected": "Every reference column matches its record, and no row reports that nothing was found for the ID."
  },
  {
    "key": "importExport.groupedImport",
    "title": "An operator imports purchase orders whose order details appear on a later row",
    "expected": "Each order is created with the details stated on any of its rows; rows with conflicting details or without an order key are reported as errors and nothing is created for them."
  }
]
```
