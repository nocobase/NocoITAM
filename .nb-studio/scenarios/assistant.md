---
function: Asset Steward and AI reviews
---

```json
[
  {
    "key": "assistant.scopedDevice",
    "title": "An operator proposes a device assignment outside their record scope",
    "expected": "The proposal reports the same message as for a missing device and reveals no device status.",
    "permission": true
  },
  {
    "key": "assistant.scopedPlanLabels",
    "title": "An operator reviews a proposed device correction or return",
    "expected": "The plan names only readable devices and locations. Hidden devices look like missing ones, and location paths omit hidden ancestors.",
    "permission": true
  },
  {
    "key": "assistant.fieldRefusal",
    "title": "An operator confirms an update to a field they cannot edit",
    "expected": "The plan identifies the field that the operator cannot edit and leaves the record unchanged.",
    "permission": true
  },
  {
    "key": "assistant.relatedRecords",
    "title": "A reader asks Asset Steward about linked records",
    "expected": "The response includes only readable detail rows, fields, and reference names.",
    "permission": true
  },
  {
    "key": "assistant.disposalEvidence",
    "title": "An approver requests a disposal review",
    "expected": "The suggestion uses only visible devices and repair details and explains when access limits the evidence. A revised suggestion follows the new instructions without repeating restricted information from a previous review.",
    "permission": true
  },
  {
    "key": "assistant.deviceRepairs",
    "title": "A user asks Asset Steward for a device’s repair history",
    "expected": "The answer shows only repair records and details the user can read, including in history summaries.",
    "permission": true
  },
  {
    "key": "assistant.scopedStatistics",
    "title": "A reader asks Asset Steward for a report",
    "expected": "The answer includes only records and cost figures available to the reader in Reports.",
    "permission": true
  },
  {
    "key": "assistant.scopedRead",
    "title": "A team member looks up records through the assistant API",
    "expected": "The member can read records granted to their team. A key limited to locations returns matching locations and denies access to devices even when the team can read them.",
    "permission": true
  },
  {
    "key": "assistant.partialRead",
    "title": "A user with partial read access asks Asset Steward about a person or a model",
    "expected": "Asset Steward answers with the person record and the matched models the user can read. Devices, categories and software products the user cannot read are left out of the answer.",
    "permission": true
  },
  {
    "key": "assistant.planAccess",
    "title": "A user reviews a proposed plan",
    "expected": "The proposer can see the plan and its steps. A scoped API key cannot retrieve them from the list or the detail view.",
    "permission": true
  },
  {
    "key": "assistant.propose",
    "title": "An agent proposes a change for a user to confirm",
    "expected": "An authorized agent can leave a pending plan for the user. A scoped API key cannot add a plan.",
    "permission": true
  },
  {
    "key": "assistant.planRunsAsConfirmer",
    "title": "A user confirms a proposed device assignment",
    "expected": "The device shows the new holder when the confirmer can assign it. A refused step leaves that device unchanged. A scoped API key cannot execute the plan and the plan stays pending.",
    "permission": true
  },
  {
    "key": "assistant.approvalReviewApproverOnly",
    "title": "The named approver accepts an AI recommendation",
    "expected": "The approver can approve from the review in Inbox. Other users cannot see the recommendation.",
    "permission": true
  },
  {
    "key": "assistant.conversationsPersonal",
    "title": "Each person sees only their own conversations with Asset Steward",
    "expected": "A conversation the IT Asset Manager had with Asset Steward is listed in their own history. IT support does not see it in their list and opening its address shows no messages.",
    "permission": true
  },
  {
    "key": "assistant.decline",
    "title": "A user declines a proposed plan",
    "expected": "The card shows the decision without executing the proposed actions. If execution has started or the version has changed, declining fails and the newer state remains visible. A scoped API key cannot decline the plan and the plan stays pending.",
    "permission": true
  },
  {
    "key": "assistant.review",
    "title": "An approver requests a fresh recommendation",
    "expected": "The new review supersedes the previous recommendation. Another manager cannot request a new review on the assigned approver’s behalf.",
    "permission": true
  },
  {
    "key": "assistant.dismiss",
    "title": "An approver sets aside an AI review",
    "expected": "The review closes and the order still awaits approval. Another user cannot dismiss the approver’s review.",
    "permission": true
  },
  {
    "key": "assistant.ask",
    "title": "A user asks about a record",
    "expected": "The conversation is associated with the originating record and shows the answer."
  },
  {
    "key": "assistant.share",
    "title": "A user shares a conversation with a colleague",
    "expected": "The selected recipient can read the shared conversation.",
    "permission": true
  },
  {
    "key": "assistant.unshare",
    "title": "An owner removes a conversation recipient",
    "expected": "The removed recipient loses shared access.",
    "permission": true
  },
  {
    "key": "assistant.rename",
    "title": "A user renames a conversation",
    "expected": "The new title appears in conversation history. An unrelated user cannot rename the private conversation.",
    "permission": true
  },
  {
    "key": "assistant.withdraw",
    "title": "A user withdraws a chat message",
    "expected": "The conversation shows that the selected message was withdrawn.",
    "permission": true
  },
  {
    "key": "assistant.delete",
    "title": "A user deletes a conversation",
    "expected": "The conversation no longer appears in history.",
    "permission": true
  },
  {
    "key": "assistant.stop",
    "title": "A user stops an active response",
    "expected": "The response stops generating and the conversation remains available."
  },
  {
    "key": "assistant.file",
    "title": "A user asks about a file in chat",
    "expected": "The submitted message includes the attached file and a reply about its content."
  },
  {
    "key": "assistant.read",
    "title": "A user marks a conversation as read",
    "expected": "The unread indicator disappears for that user. Another participant’s unread status stays unchanged.",
    "permission": true
  },
  {
    "key": "assistant.settings",
    "title": "A user changes chat preferences",
    "expected": "The selected preferences persist across conversations."
  }
]
```
