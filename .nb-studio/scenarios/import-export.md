---
function: CSV import and export
---

```json
[
  {
    "key": "importExport.updateByGrant",
    "title": "An operator updates devices from a CSV file",
    "expected": "Only readable matches within the update scope change. Rows with unauthorized fields are rejected, and an operator with only Create cannot overwrite an existing device.",
    "permission": true
  },
  {
    "key": "importExport.referenceAccess",
    "title": "An operator validates device references",
    "expected": "The preview matches only readable references and reports hidden references as unmatched without revealing their IDs or details.",
    "permission": true
  },
  {
    "key": "importExport.linePrice",
    "title": "A buyer imports priced purchase order lines",
    "expected": "The draft retains permitted prices. If the buyer cannot enter a unit price, the priced order is rejected in full.",
    "permission": true
  },
  {
    "key": "importExport.spreadsheetText",
    "title": "An operator opens an exported list with formula-like values in a spreadsheet",
    "expected": "Text beginning with =, +, -, @, a tab or a line break is prefixed with an apostrophe in the CSV. Ordinary text stays unchanged."
  },
  {
    "key": "importExport.exportByGrant",
    "title": "An operator exports the device list",
    "expected": "The CSV includes only readable fields and devices within both the read and export scopes. Users without Export see no export control and cannot download the file.",
    "permission": true
  },
  {
    "key": "importExport.reimportEscapedText",
    "title": "An operator reimports a people list to update existing records",
    "expected": "Each employee keeps the original international phone number, notes starting with a dash, and any literal leading apostrophes. No duplicate employee appears."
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
  },
  {
    "key": "importExport.ambiguousReference",
    "title": "An operator imports purchase orders naming a vendor that two vendors' names resemble",
    "expected": "The row says more than one vendor has that name and asks for its ID, and no part of that order is created."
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
