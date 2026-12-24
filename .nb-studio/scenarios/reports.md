---
function: Reports
---

```json
[
  {
    "key": "reports.restrictedSections",
    "title": "An analyst reviews a partially accessible report",
    "expected": "The report and its CSV show only permitted sections, rows, columns, and totals. The page remains usable when a section is missing.",
    "permission": true
  },
  {
    "key": "reports.spreadsheetText",
    "title": "An analyst exports a ledger with formula-like device names",
    "expected": "The CSV prefixes those names with an apostrophe and keeps each name in one cell. Ordinary names stay unchanged."
  },
  {
    "key": "reports.itRolesOnly",
    "title": "Reports open to IT roles only",
    "expected": "The IT Asset Manager and IT support open Reports and see asset counts and cost totals. A Member-only person has no Reports entry and a direct report request returns no figures.",
    "permission": true
  },
  {
    "key": "reports.ledger",
    "title": "An analyst exports the device ledger",
    "expected": "The CSV contains the registered device number. A user without access to Reports cannot download the ledger.",
    "permission": true
  },
  {
    "key": "reports.loadFailure",
    "title": "An analyst opens or exports a report that cannot be produced",
    "expected": "The page says the report could not be loaded and offers a retry. A failed CSV export says why and leaves the report on screen."
  },
  {
    "key": "reports.distribution",
    "title": "An analyst reviews asset distribution",
    "expected": "The report groups registered assets by their assigned dimensions."
  },
  {
    "key": "reports.costs",
    "title": "An analyst checks asset costs",
    "expected": "The cost report presents amounts for the selected period."
  },
  {
    "key": "reports.person",
    "title": "An analyst checks an employee’s annual depreciation",
    "expected": "The employee row shows the assigned device count and depreciation."
  },
  {
    "key": "reports.expiry",
    "title": "An analyst reviews upcoming expirations",
    "expected": "Warranty and entitlement expirations cover the next 12 months. The report states this range and shows no period selector."
  },
  {
    "key": "reports.compliance",
    "title": "An analyst reviews software compliance",
    "expected": "The report lists each entitlement with its seat count and assignments. Site, free and other unlimited-seat entitlements show no seat count and never appear under Over-allocated or Idle seats, however many assignments they have. An entitlement with 0 seats and an assignment appears under Over-allocated, and the Over-allocated entitlements total counts only entitlements with more assignments than seats."
  },
  {
    "key": "reports.repairs",
    "title": "An analyst checks repair volume",
    "expected": "The report totals include recorded repairs."
  },
  {
    "key": "reports.audits",
    "title": "An analyst checks stocktake results",
    "expected": "The report shows count results or an empty result for the period."
  },
  {
    "key": "reports.changes",
    "title": "An analyst reviews changes to the register",
    "expected": "The report includes changes from local midnight on the start date through the last millisecond of the end date and excludes changes on adjacent days."
  }
]
```
