---
function: Disposals
---

```json
[
  {
    "key": "disposals.concurrentWithdrawal",
    "title": "The owner withdraws a disposal while another request tries to approve or withdraw it",
    "expected": "When withdrawal wins, the disposal returns to draft and the other request reports that the approval is no longer pending."
  },
  {
    "key": "disposals.concurrentApprovalDelete",
    "title": "An administrator deletes a pending disposal while an approver approves it",
    "permission": true,
    "expected": "If the administrator deletes the disposal first, the approval disappears and the approver sees that it is no longer pending. If approval wins, the disposal and its approval remain visible and the administrator is asked to reload."
  },
  {
    "key": "disposals.concurrentDelete",
    "title": "An operator submits a disposal while another deletes it",
    "expected": "A submitted disposal remains available for approval. If deletion wins, no approval remains pending for the deleted disposal."
  },
  {
    "key": "disposals.ownerSubmitsApproverDecides",
    "title": "The named approver approves a disposal",
    "expected": "The disposal shows Approved. Other managers and IT support cannot approve it.",
    "permission": true
  },
  {
    "key": "disposals.executeInvolvedOnly",
    "title": "Only the people a disposal went through carry it out",
    "expected": "The disposal's owner or its approver can execute an approved disposal and its devices show Disposed. An IT support person who neither raised nor decided it is refused and the devices keep their status.",
    "permission": true
  },
  {
    "key": "disposals.create",
    "title": "An operator proposes a disposal",
    "expected": "The draft identifies the devices and the reason for disposal."
  },
  {
    "key": "disposals.wipeMethod",
    "title": "An operator creates a disposal whose data was wiped",
    "expected": "The disposal is refused until the wipe method is given, and shows the method once created."
  },
  {
    "key": "disposals.createDiscard",
    "title": "An operator closes a new disposal after only choosing devices",
    "expected": "With only devices chosen, Cancel, the close button, Esc and a click outside each ask Discard changes? first. Keep editing keeps the devices; after Discard, reopening shows no devices chosen."
  },
  {
    "key": "disposals.items",
    "title": "The owner revises the device list",
    "expected": "The disposal retains the selected devices and cannot be left empty."
  },
  {
    "key": "disposals.handover",
    "title": "An operator hands over a pending disposal",
    "expected": "The new owner appears while the request remains pending.",
    "permission": true
  },
  {
    "key": "disposals.withdraw",
    "title": "The owner withdraws a disposal",
    "expected": "The disposal returns to draft.",
    "permission": true
  },
  {
    "key": "disposals.reject",
    "title": "The approver rejects a disposal",
    "expected": "The disposal records the negative decision without disposing of the devices.",
    "permission": true
  },
  {
    "key": "disposals.deleteHistory",
    "title": "An administrator removes a rejected disposal after a new request is approved",
    "expected": "The device remains pending disposal and the owner can complete the approved request.",
    "permission": true
  },
  {
    "key": "disposals.delete",
    "title": "An administrator removes an approved disposal",
    "expected": "Only devices pending disposal exclusively for this request return to stock.",
    "permission": true
  },
  {
    "key": "disposals.submit",
    "title": "The owner submits a disposal",
    "expected": "The request waits for its designated approver. An unrelated operator cannot submit it.",
    "permission": true
  },
  {
    "key": "disposals.resubmit",
    "title": "The owner resubmits a rejected disposal",
    "expected": "The revised disposal awaits approval again.",
    "permission": true
  },
  {
    "key": "disposals.attachments",
    "title": "An operator checks disposal evidence",
    "expected": "The disposal lists the attached certificate."
  },
  {
    "key": "disposals.retrySubmit",
    "title": "An operator retries a disposal whose submission failed",
    "expected": "The dialog says the request was kept as a draft and its fields stay as they were sent; trying again submits that request, and the disposals list holds one request, not two."
  },
  {
    "key": "disposals.executeAfterInlineEdit",
    "title": "The owner executes a disposal after changing its recipient and data wipe in place",
    "expected": "The execution dialog opens with the new recipient and data wipe, and the executed disposal keeps them. An unrelated operator cannot execute the disposal.",
    "permission": true
  }
]
```
