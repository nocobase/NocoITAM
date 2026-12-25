---
function: Stock and holdings
---

```json
[
  {
    "key": "stock.lastUnit",
    "title": "Operators issue the last unit at the same time",
    "expected": "Only one issue appears in the movement history and the available quantity is zero."
  },
  {
    "key": "stock.concurrentDelete",
    "title": "An operator deletes stock while another issues it",
    "expected": "An issued item stays visible with its holding. If deletion finishes first, the issue is refused."
  },
  {
    "key": "stock.visibleHolders",
    "title": "A reader checks who holds a stock item",
    "expected": "The item opens and lists only readable holdings for visible holders. Hidden quantities are omitted.",
    "permission": true
  },
  {
    "key": "stock.scopedIssues",
    "title": "An operator checks monthly issues",
    "expected": "The monthly quantity reflects visible movements of readable stock items only.",
    "permission": true
  },
  {
    "key": "stock.movementPages",
    "title": "An operator pages through a long stock movement log",
    "expected": "The log shows 30 movements by default. A request for more than 200 movements returns 200, and the next page starts at movement 201."
  },
  {
    "key": "stock.issuedThisMonth",
    "title": "An operator checks how many accessories were issued this month",
    "expected": "The total includes issues from local midnight on the first day of the month and excludes issues from the previous month."
  },
  {
    "key": "stock.lowStockCount",
    "title": "An operator checks how many stock items are below their minimum",
    "expected": "The low-stock card counts the same items as the low-stock list and reminder: an item counts when its available quantity is below the minimum, and not when it equals the minimum."
  },
  {
    "key": "stock.issueByItRoles",
    "title": "IT staff issue accessories to employees",
    "expected": "The available balance falls by the issued quantity. A Member cannot issue stock or change the balance.",
    "permission": true
  },
  {
    "key": "stock.listQuantities",
    "title": "An operator reads stock quantities in the stock list",
    "expected": "The quantity column headers and cells are right-aligned, and quantities of 1000 or more are grouped for the interface language (1,250 in English, 1.250 in Spanish) while names and codes keep their start alignment."
  },
  {
    "key": "stock.create",
    "title": "An operator registers accessory, consumable or component stock",
    "expected": "After choosing a model and a location, the new item opens with the model's name, category and manufacturer."
  },
  {
    "key": "stock.createRejected",
    "title": "An operator corrects a stock item the server refuses",
    "expected": "The reason shows in the interface language under the field it concerns, and everything entered stays in the dialog."
  },
  {
    "key": "stock.edit",
    "title": "An operator changes a stock threshold",
    "expected": "The item shows the updated minimum after reopening."
  },
  {
    "key": "stock.delete",
    "title": "A manager removes an unused stock record",
    "expected": "The deleted item no longer appears in the stock list.",
    "permission": true
  },
  {
    "key": "stock.in",
    "title": "An operator receives additional stock manually",
    "expected": "The item balance increases by the quantity entered.",
    "permission": true
  },
  {
    "key": "stock.adjust",
    "title": "An operator reconciles a stock balance",
    "expected": "The stock record shows the corrected quantity."
  },
  {
    "key": "stock.back",
    "title": "An operator takes accessories back from an employee",
    "expected": "The returned quantity becomes available and the employee holds fewer units."
  },
  {
    "key": "stock.install",
    "title": "An operator installs a component on a device",
    "expected": "The component allocation names the device as holder."
  },
  {
    "key": "stock.consume",
    "title": "An operator issues consumables",
    "expected": "The balance falls by the issued quantity and consumed supplies cannot be returned."
  },
  {
    "key": "stock.purchase",
    "title": "An operator traces a stock receipt",
    "expected": "Purchase history identifies the originating order and includes the unit price only for readers allowed to see it on the order line.",
    "permission": true
  },
  {
    "key": "stock.attachments",
    "title": "An operator checks stock documentation",
    "expected": "The stock item lists the linked file."
  }
]
```
