---
function: Personal settings
---

```json
[
  {
    "key": "personal.language",
    "title": "A user switches languages",
    "expected": "The interface uses the selected language."
  },
  {
    "key": "personal.theme",
    "title": "A user changes the application theme",
    "expected": "The selected appearance persists when the page reloads."
  },
  {
    "key": "personal.profile",
    "title": "A user edits their display name",
    "expected": "The account view shows the new name. Other accounts keep their display names.",
    "permission": true
  },
  {
    "key": "personal.password",
    "title": "A user changes their password",
    "expected": "The user can sign in with the new password. The old password no longer signs the user in.",
    "permission": true
  },
  {
    "key": "personal.notifications",
    "title": "A user changes their notification preferences",
    "expected": "Reopening preferences shows the selected delivery options. Other users keep their own delivery options.",
    "permission": true
  },
  {
    "key": "personal.sessions",
    "title": "A user checks active sessions",
    "expected": "Account security identifies the current session. The list excludes sessions belonging to other accounts.",
    "permission": true
  },
  {
    "key": "personal.signOutDevice",
    "title": "A user signs out one of their other devices",
    "expected": "The device leaves the signed-in devices list, and the browser signed in there must sign in again."
  },
  {
    "key": "personal.signOutOthers",
    "title": "A user signs out of every other device",
    "expected": "Only the current device remains in the signed-in devices list, and the other browsers must sign in again."
  }
]
```
