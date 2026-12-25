---
function: Vendors
---

```json
[
  {
    "key": "vendors.website",
    "title": "An operator saves a vendor website without a protocol",
    "expected": "After reopening the vendor, the website link opens over HTTPS with the supplied host and port."
  },
  {
    "key": "vendors.edit",
    "title": "An operator renames a vendor",
    "expected": "The vendor detail shows the new name after reopening.",
    "permission": true
  },
  {
    "key": "vendors.related",
    "title": "An operator checks the vendor’s related records",
    "expected": "The record’s tabs show its purchase orders, repairs and disposals without unrelated entries."
  },
  {
    "key": "masterData.writeByItRoles",
    "title": "IT staff add a vendor",
    "expected": "The new vendor appears in the directory. A Member cannot add it.",
    "permission": true
  },
  {
    "key": "masterData.deleteNeedsDelete",
    "title": "An IT Asset Manager deletes an unused vendor",
    "expected": "The IT Asset Manager deletes an unused vendor and it leaves the list. IT support sees no Delete action on it and a direct delete request is refused with the vendor still listed.",
    "permission": true
  }
]
```
