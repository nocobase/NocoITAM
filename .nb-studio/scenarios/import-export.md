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
    "key": "importExport.replaceFile",
    "title": "An operator replaces the chosen CSV file before importing",
    "expected": "The column mapping, validation and import all use the last file chosen."
  },
  {
    "key": "importExport.unreadableFile",
    "title": "An operator recovers from a CSV file that cannot be read",
    "expected": "A message says the file could not be read, and choosing a file again loads its column mapping."
  },
  {
    "key": "importExport.lockedWhileImporting",
    "title": "An operator tries to change the file while an import runs",
    "expected": "The file picker is disabled and a dropped file is ignored until the import finishes."
  }
]
```
