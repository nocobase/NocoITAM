---
function: Purchase orders
---

```json
[
  {
    "key": "procurement.approvedThisMonth",
    "title": "A buyer reviews approved purchase orders for this month",
    "expected": "The list includes approved, ordered, partially received and completed orders updated since local midnight on the first of the month and excludes earlier updates."
  },
  {
    "key": "procurement.ownerOnlyEditSubmit",
    "title": "The owner submits a purchase order for approval",
    "expected": "The request waits for its designated approver. Even an administrator who does not own it cannot submit it on the owner’s behalf.",
    "permission": true
  },
  {
    "key": "procurement.namedApproverDecides",
    "title": "The named approver approves a purchase order",
    "expected": "The order shows Approved. Another manager and IT support cannot decide it.",
    "permission": true
  },
  {
    "key": "procurement.cancelInvolvedOnly",
    "title": "Only the owner or the approver cancels a submitted purchase order",
    "expected": "When the owner or named approver cancels a pending order, it shows Canceled and its history names the person who canceled it. The request leaves pending approvals and its AI recommendation leaves the approver’s inbox. An unrelated IT support person cannot cancel it. If closing the approval fails, the user sees an error and the order still awaits approval.",
    "permission": true
  },
  {
    "key": "procurement.myRequestsView",
    "title": "Mine lists only the requests waiting on the reader or owned by them",
    "expected": "In the purchase order list's Mine view the owner sees their own orders and the named approver sees those waiting on their decision marked as waiting on them. The other IT support person sees neither order there.",
    "permission": true
  },
  {
    "key": "procurement.create",
    "title": "A buyer opens a purchase order",
    "expected": "The request appears as a numbered draft."
  },
  {
    "key": "procurement.lines",
    "title": "The owner revises a draft order's lines",
    "expected": "The draft lists the replacement lines with their quantities and prices.",
    "permission": true
  },
  {
    "key": "procurement.withdraw",
    "title": "The owner withdraws a pending order",
    "expected": "The requester's withdrawal returns the order to draft and removes it from pending approvals. A new owner who did not submit the request cannot withdraw it.",
    "permission": true
  },
  {
    "key": "procurement.reject",
    "title": "The assigned approver rejects a purchase order",
    "expected": "The approval record shows a rejection and the order cannot be placed as approved.",
    "permission": true
  },
  {
    "key": "procurement.handover",
    "title": "A buyer hands an open order to a colleague",
    "expected": "The named colleague becomes responsible for the order.",
    "permission": true
  },
  {
    "key": "procurement.order",
    "title": "A buyer places an approved order",
    "expected": "The order shows the order date and awaits receipt."
  },
  {
    "key": "procurement.partial",
    "title": "A buyer records a partial delivery",
    "expected": "The order remains partially received with the undelivered quantity outstanding."
  },
  {
    "key": "procurement.receive",
    "title": "A buyer receives the remaining purchased stock",
    "expected": "The stock balance reflects the receipt and the order is fully received."
  },
  {
    "key": "procurement.batch",
    "title": "A buyer receives multiple serialized items together",
    "expected": "Each accepted serial produces one device. An invalid batch creates no devices."
  },
  {
    "key": "procurement.seats",
    "title": "A buyer receives software seats",
    "expected": "The receipt creates an entitlement on the specified terms."
  },
  {
    "key": "procurement.document",
    "title": "A receiver extracts text from an attached order document",
    "expected": "The extracted text belongs to the selected order's attachment and is visible only to an authorized reader.",
    "permission": true
  },
  {
    "key": "procurement.receive-document",
    "title": "A receiver reads a delivery document for an order",
    "expected": "The receiver sees text from the order’s document or their own recent upload. An inaccessible order, a hidden file field or a document from another record yields no text.",
    "permission": true
  },
  {
    "key": "procurement.receive-document-switch",
    "title": "A receiver opens an order while AI features are switched on or off",
    "expected": "The button that receives by delivery document shows whenever delivery documents can be read, with chat on or off, and is hidden when they cannot be read. A document already picked is kept while reading is unavailable and is read once it is available again."
  },
  {
    "key": "procurement.draft",
    "title": "A receiver saves a proposed delivery for review",
    "expected": "The receipt history retains the proposed delivery and the receiver's selections."
  },
  {
    "key": "procurement.discard",
    "title": "A receiver abandons a document reading",
    "expected": "The run closes without receiving goods."
  },
  {
    "key": "procurement.delete",
    "title": "An administrator removes an order after clearing generated items",
    "expected": "The order can no longer be found after deletion.",
    "permission": true
  },
  {
    "key": "procurement.legacy",
    "title": "A buyer follows an old procurement link",
    "expected": "The equivalent purchase order page opens at the current address."
  },
  {
    "key": "procurement.edit",
    "title": "An owner edits a purchase draft",
    "expected": "The draft retains the revised description. An unrelated user cannot change it.",
    "permission": true
  },
  {
    "key": "procurement.resubmit",
    "title": "The owner resubmits a rejected order",
    "expected": "The corrected order is awaiting a new approval.",
    "permission": true
  },
  {
    "key": "procurement.generated",
    "title": "A buyer traces assets created by receiving",
    "expected": "The order’s generated items list identifies received assets."
  },
  {
    "key": "procurement.attachments",
    "title": "A buyer checks the original quote",
    "expected": "The purchase order lists its attached quote. If the upload expires before saving, the order is saved and the buyer sees where to upload the document again."
  },
  {
    "key": "procurement.validate",
    "title": "A receiver checks an invalid delivery before posting",
    "expected": "The preview identifies the problem and the order remains unreceived."
  },
  {
    "key": "procurement.failedReading",
    "title": "A receiver reviews a failed document reading",
    "expected": "The reading is closed as failed without receiving goods."
  },
  {
    "key": "procurement.inlineCurrency",
    "title": "The owner changes a draft order's currency in place",
    "expected": "Picking a currency from the list saves it, and the order shows the new currency. A user who neither owns nor created the draft cannot change its currency.",
    "permission": true
  }
]
```
