---
function: Inbox and notifications
---

```json
[
  {
    "key": "inbox.ownMessagesOnly",
    "title": "An approver receives a purchase request notification",
    "expected": "The notification appears in the designated approver’s inbox and stays out of other users’ inboxes.",
    "permission": true
  },
  {
    "key": "inbox.read",
    "title": "A recipient reads a new notification",
    "expected": "The selected notification is marked read in the notification list. Other recipients’ notifications stay unchanged.",
    "permission": true
  },
  {
    "key": "inbox.all",
    "title": "A recipient clears unread notifications",
    "expected": "The reader has no remaining unread notifications after marking all as read. Other users keep their unread notifications.",
    "permission": true
  },
  {
    "key": "inbox.legacy",
    "title": "A recipient follows an existing notifications link",
    "expected": "The link opens the notifications view of Inbox."
  },
  {
    "key": "inbox.suggestionBackOnPhone",
    "title": "A phone user goes back from an AI suggestion to the list",
    "expected": "Back to list on the open suggestion shows the AI suggestions list again."
  }
]
```
