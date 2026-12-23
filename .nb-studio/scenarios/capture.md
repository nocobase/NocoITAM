---
function: AI form capture
---

```json
[
  {
    "key": "capture.order",
    "title": "A buyer prepares an order from a quote",
    "expected": "Only readable models and vendors appear as matches. Unmatched lines remain available for review.",
    "permission": true
  },
  {
    "key": "capture.compare",
    "title": "A buyer compares supplier quotes",
    "expected": "The comparison identifies differences between the quoted offers."
  },
  {
    "key": "capture.receipt",
    "title": "A receiver checks a delivery note against an order",
    "expected": "The draft identifies quantities and serial numbers for review before receipt."
  },
  {
    "key": "capture.catalog",
    "title": "An operator identifies a catalog match",
    "expected": "The form flags matching records the operator can read and reveals no names or IDs from hidden records.",
    "permission": true
  },
  {
    "key": "capture.specs",
    "title": "An operator fills a model from an online specification",
    "expected": "The form contains the proposed specifications for review."
  },
  {
    "key": "capture.repair",
    "title": "A technician evaluates a repair quote",
    "expected": "The recommendation compares repair with replacement."
  },
  {
    "key": "capture.report",
    "title": "A technician reads a repair report into a form",
    "expected": "The proposed repair details are available for correction before saving."
  },
  {
    "key": "capture.disposal",
    "title": "An operator reads a disposal certificate",
    "expected": "The form suggests the certificate details for review."
  },
  {
    "key": "capture.refineClear",
    "title": "An operator empties a value while refining a maker, model or category",
    "expected": "After Save, the record shows that value as empty."
  },
  {
    "key": "capture.closeWhileReading",
    "title": "A buyer closes AI organise while a document is still uploading or being read",
    "expected": "Reopening the dialog shows it ready for new material, and the late reading fills nothing."
  },
  {
    "key": "capture.formSwitch",
    "title": "An administrator turns off Form capture's Purchasing forms while Asset Steward stays on",
    "expected": "Without reloading the page, the new purchase order dialog opens as the plain form with no AI organise tab. A user without agent configuration access cannot change this setting.",
    "permission": true
  },
  {
    "key": "capture.formSwitchStewardOff",
    "title": "An administrator turns Asset Steward off while Form capture's Purchasing forms stay on",
    "expected": "The new purchase order dialog still opens on AI organise. A user without agent configuration access cannot turn off Asset Steward.",
    "permission": true
  }
]
```
