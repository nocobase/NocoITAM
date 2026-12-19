---
function: System administration
---

```json
[
  {
    "key": "system.authentication",
    "title": "An administrator changes sign-in settings",
    "expected": "The authentication page retains the saved policy.",
    "permission": true
  },
  {
    "key": "system.sso",
    "title": "An administrator checks single sign-on setup",
    "expected": "The guide describes how to configure single sign-on. Users without access to authentication settings cannot open this setup page.",
    "permission": true
  },
  {
    "key": "system.twoFactor",
    "title": "An administrator checks two-factor setup",
    "expected": "The guide describes how to configure two-factor authentication. Users without access to authentication settings cannot open this setup page.",
    "permission": true
  },
  {
    "key": "system.passkey",
    "title": "An administrator checks passkey setup",
    "expected": "The guide describes how to configure passkeys. Users without access to authentication settings cannot open this setup page.",
    "permission": true
  },
  {
    "key": "system.storage",
    "title": "An administrator inspects file storage",
    "expected": "The file storage page identifies the configured storage.",
    "permission": true
  },
  {
    "key": "system.diskCheck",
    "title": "An administrator checks a storage disk",
    "expected": "The disk shows the result of the check and when it was checked."
  },
  {
    "key": "system.database",
    "title": "An administrator explores a table",
    "expected": "The database explorer shows the selected table's columns.",
    "permission": true
  },
  {
    "key": "system.plugins",
    "title": "An administrator checks installed plugins",
    "expected": "The plugin list identifies registered capabilities.",
    "permission": true
  },
  {
    "key": "system.templates",
    "title": "An administrator previews a notification",
    "expected": "The template preview shows the message for the selected kind.",
    "permission": true
  },
  {
    "key": "system.channel",
    "title": "An administrator tests email delivery",
    "expected": "The configured mailbox receives the test notification. A user without channel management access cannot send a test email.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "system.retry",
    "title": "An administrator retries a failed email",
    "expected": "The delivery history shows the result of the new attempt. A user without delivery management access cannot retry the message.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "system.logs",
    "title": "An administrator investigates a notification",
    "expected": "The delivery details identify the selected message and its delivery status.",
    "permission": true
  },
  {
    "key": "system.staleTab",
    "title": "A tab left open across a release opens search, a record or a page",
    "expected": "The tab reloads once onto the new release; if a part still cannot load, that part offers a reload and the rest of the page stays."
  }
]
```
