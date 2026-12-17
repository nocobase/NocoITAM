---
function: API keys
---

```json
[
  {
    "key": "keys.create",
    "title": "A user creates a personal API key",
    "expected": "The named key appears in the personal list.",
    "permission": true
  },
  {
    "key": "keys.rotate",
    "title": "A user rotates a personal key",
    "expected": "The rotation produces a replacement and invalidates the old value.",
    "permission": true
  },
  {
    "key": "keys.delete",
    "title": "A user revokes a personal key",
    "expected": "The key disappears from the active list.",
    "permission": true
  },
  {
    "key": "keys.system",
    "title": "An administrator creates a system API key",
    "expected": "The system key appears under its configured name.",
    "permission": true
  },
  {
    "key": "keys.edit",
    "title": "An administrator changes a system key's scope",
    "expected": "The detail view shows the revised permissions.",
    "permission": true
  },
  {
    "key": "keys.disable",
    "title": "An administrator disables a system key",
    "expected": "The key is marked disabled.",
    "permission": true
  },
  {
    "key": "keys.enable",
    "title": "An administrator reactivates a system key",
    "expected": "The key is marked enabled.",
    "permission": true
  },
  {
    "key": "keys.renew",
    "title": "An administrator rotates a system key",
    "expected": "A new value replaces the previous credential.",
    "permission": true
  },
  {
    "key": "keys.remove",
    "title": "An administrator removes a system key",
    "expected": "The removed entry disappears from system keys.",
    "permission": true
  },
  {
    "key": "keys.members",
    "title": "An administrator reviews member keys",
    "expected": "The member key list identifies each key's owner.",
    "permission": true
  },
  {
    "key": "keys.rules",
    "title": "An administrator changes key issuance rules",
    "expected": "The rules page retains the selected policy.",
    "permission": true
  },
  {
    "key": "keys.revoke",
    "title": "An administrator revokes a member key",
    "expected": "The selected key is no longer active.",
    "permission": true
  }
]
```
