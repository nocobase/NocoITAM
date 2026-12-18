---
function: User administration
---

```json
[
  {
    "key": "users.create",
    "title": "An administrator creates an account",
    "expected": "The new user appears in User management.",
    "permission": true
  },
  {
    "key": "users.edit",
    "title": "An administrator changes a user's display name",
    "expected": "The detail page shows the updated name.",
    "permission": true
  },
  {
    "key": "users.disable",
    "title": "An administrator disables an account",
    "expected": "The account is marked disabled and cannot start a new session.",
    "permission": true
  },
  {
    "key": "users.enable",
    "title": "An administrator reactivates an account",
    "expected": "The account can sign in again.",
    "permission": true
  },
  {
    "key": "users.reset",
    "title": "An administrator resets a user's password",
    "expected": "The new password allows the user to sign in.",
    "permission": true
  },
  {
    "key": "users.revoke",
    "title": "An administrator ends a user's sessions",
    "expected": "A previously active session requires a new sign-in.",
    "permission": true
  },
  {
    "key": "users.delete",
    "title": "An administrator removes a disposable account",
    "expected": "The account leaves the user list.",
    "permission": true
  },
  {
    "key": "users.deleteRefused",
    "title": "An administrator tries to delete an account that is still responsible for records",
    "expected": "The account stays in the user list, and the dialog says it is still responsible for records and to hand them over or disable it instead.",
    "permission": true
  },
  {
    "key": "users.deleteHolder",
    "title": "An administrator tries to delete the account of a person who still holds a device",
    "expected": "The account stays in the user list, and the dialog says the linked person still holds devices, accessories or licenses and to take them back or disable the account instead.",
    "permission": true
  },
  {
    "key": "users.deleteLinked",
    "title": "An administrator deletes the account of a person who holds nothing",
    "expected": "The account leaves the user list, and the person stays in People without a linked account.",
    "permission": true
  },
  {
    "key": "users.invite",
    "title": "A recipient accepts an emailed invitation",
    "expected": "The invitation opens registration for the invited address.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "users.resend",
    "title": "An administrator resends a pending invitation",
    "expected": "The invitation stays pending with a new sending time, and the invited address receives the invitation again.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "users.cancel",
    "title": "An administrator cancels a pending invitation",
    "expected": "The invitation is no longer usable.",
    "permission": true
  }
]
```
