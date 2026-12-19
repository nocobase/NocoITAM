---
function: Mail accounts
---

```json
[
  {
    "key": "mail.templateCreate",
    "title": "A user saves a mail template",
    "expected": "The template appears in the user's template list with its name and subject."
  },
  {
    "key": "mail.templateEdit",
    "title": "A user changes a mail template",
    "expected": "Reopening the template shows the changed subject and body."
  },
  {
    "key": "mail.templateDelete",
    "title": "A user deletes a mail template",
    "expected": "The template leaves the template list and stays gone after the page reloads."
  },
  {
    "key": "mail.labelCreate",
    "title": "A user creates a mail label",
    "expected": "The label appears in the user's label list with its name and color."
  },
  {
    "key": "mail.labelEdit",
    "title": "A user renames a mail label",
    "expected": "The label list shows the new name and color."
  },
  {
    "key": "mail.labelDelete",
    "title": "A user deletes a mail label",
    "expected": "The label leaves the label list and stays gone after the page reloads."
  },
  {
    "key": "mail.ownSettingsOnly",
    "title": "Each user sees only their own mail templates and labels",
    "expected": "Another user opening Mail accounts does not see the first user's templates or labels.",
    "permission": true
  },
  {
    "key": "mail.connect",
    "title": "A user connects a mailbox",
    "expected": "The mailbox appears under Connected accounts and its first synchronization starts.",
    "requires": ["mail"]
  },
  {
    "key": "mail.signature",
    "title": "A user adds a signature to a connected mailbox",
    "expected": "The signature appears in the mailbox's signature list.",
    "requires": ["mail"]
  },
  {
    "key": "mail.sync",
    "title": "A user synchronizes a connected mailbox now",
    "expected": "The mailbox's activity shows a new synchronization and its result.",
    "requires": ["mail"]
  },
  {
    "key": "mail.removeAccount",
    "title": "A user removes a connected mailbox",
    "expected": "The mailbox leaves Connected accounts.",
    "requires": ["mail"]
  },
  {
    "key": "mail.retrySync",
    "title": "An administrator retries a member's failed mailbox synchronization",
    "expected": "Sync logs show a new attempt for that account and its result.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "mail.retrySend",
    "title": "An administrator retries a member's failed outgoing message",
    "expected": "Send logs show a new attempt for that message and its result.",
    "permission": true,
    "requires": ["mail"]
  }
]
```
