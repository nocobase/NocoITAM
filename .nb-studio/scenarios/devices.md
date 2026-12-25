---
function: Device register
---

```json
[
  {
    "key": "devices.idle",
    "title": "A technician finds devices sitting idle in stock",
    "expected": "The idle count matches the list of unreserved devices in stock whose last update is at least the configured number of days old."
  },
  {
    "key": "devices.createdThisMonth",
    "title": "A technician reviews devices registered this month",
    "expected": "The count and filtered register include devices registered from local midnight on the first day of this month and exclude earlier registrations."
  },
  {
    "key": "devices.deleteAdminOnly",
    "title": "Only the administrator deletes a device",
    "expected": "The deleted device disappears from the list. Neither IT role alone can delete it.",
    "permission": true
  },
  {
    "key": "devices.assignByItRoles",
    "title": "IT staff assign a device to an employee",
    "expected": "The device shows the chosen employee and a new assignment in history. A Member cannot change the holder.",
    "permission": true
  },
  {
    "key": "devices.costFieldsByGrant",
    "title": "A reader checks the cost of a device",
    "expected": "Both IT roles read purchase price, book value and depreciation on a device. A person whose permission set reads devices without those fields sees the device but no cost values in the list, the detail page or an export.",
    "permission": true
  },
  {
    "key": "devices.create",
    "title": "A technician registers a serialized device",
    "expected": "The new device has a unique number and the category defaults. A duplicate serial cannot create a second device."
  },
  {
    "key": "devices.createDiscard",
    "title": "A technician closes a half-filled new device form",
    "expected": "Cancel, the close button, Esc and a click outside each ask Discard changes? first. Keep editing leaves the form open with its input; Discard closes it without creating a device."
  },
  {
    "key": "devices.createFailure",
    "title": "A technician's new device fails to save",
    "expected": "The failure message appears above the first field, the form stays open and every entered value is kept."
  },
  {
    "key": "devices.batch",
    "title": "A technician registers a shipment by serial number",
    "expected": "The devices retain their individual serial numbers and receive consecutive numbers. A technician without permission to write serial numbers cannot register a batch that supplies them.",
    "permission": true
  },
  {
    "key": "devices.inUse",
    "title": "A technician registers a device already in use",
    "expected": "The new record identifies its current employee and shows In use."
  },
  {
    "key": "devices.edit",
    "title": "A technician updates a device specification",
    "expected": "The edited device retains the new value independently of the model."
  },
  {
    "key": "devices.editRequirements",
    "title": "A technician edits a device whose category requires a serial number",
    "expected": "The model picker offers device models only. Emptying the serial number is refused, and other fields can still be edited."
  },
  {
    "key": "devices.find",
    "title": "A technician finds a device by model name",
    "expected": "The results contain devices of the matching model."
  },
  {
    "key": "devices.transfer",
    "title": "A technician transfers a device to a new holder",
    "expected": "The new holder replaces the old one in the current allocation and the change appears in history.",
    "permission": true
  },
  {
    "key": "devices.return",
    "title": "A technician returns an assigned device to stock",
    "expected": "The device is in stock and its previous assignment is closed.",
    "permission": true
  },
  {
    "key": "devices.loan",
    "title": "A technician lends a device",
    "expected": "The device shows On loan and a loan without a due date is refused."
  },
  {
    "key": "devices.reserve",
    "title": "A technician sets aside a device",
    "expected": "The device is reserved for the selected recipient."
  },
  {
    "key": "devices.unreserve",
    "title": "A technician releases a reservation",
    "expected": "The device is available in stock again."
  },
  {
    "key": "devices.lost",
    "title": "A technician reports a missing device",
    "expected": "The register shows the device as lost."
  },
  {
    "key": "devices.restore",
    "title": "A technician recovers a lost device",
    "expected": "The device leaves Lost and returns to the register as available."
  },
  {
    "key": "devices.retire",
    "title": "A technician retires a device",
    "expected": "The device is retired and unavailable for assignment."
  },
  {
    "key": "devices.reactivate",
    "title": "A technician reactivates a retired device",
    "expected": "The device returns to stock."
  },
  {
    "key": "devices.correct",
    "title": "An authorized manager corrects an erroneous device status",
    "expected": "The corrected status is visible, a device returned to stock no longer has a holder, department or reservation, and a disposed device cannot be moved back into service.",
    "permission": true
  },
  {
    "key": "devices.related",
    "title": "A technician checks equipment linked to a device",
    "expected": "The related records show the device's installed components or allocated seats."
  },
  {
    "key": "devices.documents",
    "title": "A technician traces the disposals of a device",
    "expected": "The device's documents identify its disposal records in reverse chronological order."
  },
  {
    "key": "devices.value",
    "title": "An accountant checks a device's book value",
    "expected": "The book value reflects straight-line depreciation over the selected service life. Readers without access to cost fields cannot see the book value.",
    "permission": true
  },
  {
    "key": "devices.history",
    "title": "A technician reviews device activity",
    "expected": "The history shows assignment, transfer and return in sequence."
  },
  {
    "key": "devices.attachments",
    "title": "A technician reviews supporting files",
    "expected": "The device attachment list contains the linked file."
  },
  {
    "key": "devices.createByGrant",
    "title": "Only people who may register devices start a new device",
    "expected": "IT staff see New device on the device list and a quick-create link opens its form. A person without the create grant sees no New device button and no form.",
    "permission": true
  },
  {
    "key": "devices.historyStocktakeLink",
    "title": "A technician opens a stocktake from a device's history",
    "expected": "The stocktake named in the device's history is a link that opens that stocktake."
  }
]
```
