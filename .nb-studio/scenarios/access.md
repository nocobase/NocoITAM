---
function: Sign-in and page access
---

```json
[
  {
    "key": "access.memberNoBusinessAccess",
    "title": "A person with only the Member role finds no asset management work open to them",
    "expected": "After signing in, the Member-only person sees no Assets, Operations, Master data, Reports or Agents entries and no Asset management settings. Opening a device, purchase order or report address directly shows a no-access state with no record data. An anonymous visitor opening the same addresses is sent to the sign-in page.",
    "permission": true
  },
  {
    "key": "access.roleMenus",
    "title": "Each IT role sees the menu its permission set grants",
    "expected": "The IT Asset Manager and IT support both see To-dos, Inbox, Assets, Operations, Master data, Reports, Agents and the Asset management settings. Only the administrator also sees Users and Roles and permissions in System settings, and an IT role opening those addresses directly gets no user list or permission set.",
    "permission": true
  },
  {
    "key": "access.embedding",
    "title": "A visitor opens the application inside another website",
    "expected": "The application loads in a cross-origin frame by default. When embedding is restricted to specific sites, only those sites can display it.",
    "permission": true
  },
  {
    "key": "access.login",
    "title": "An IT user signs in with a username",
    "expected": "Valid credentials open the signed-in application. Invalid credentials leave the visitor signed out.",
    "permission": true
  },
  {
    "key": "access.logout",
    "title": "A user ends the current session",
    "expected": "Returning to a protected page requires signing in again.",
    "permission": true
  },
  {
    "key": "access.register",
    "title": "A visitor registers when sign-up is enabled",
    "expected": "The submitted account reaches the registration confirmation or signed-in page.",
    "permission": true
  },
  {
    "key": "access.reset",
    "title": "A user recovers a forgotten password",
    "expected": "The emailed reset link lets its recipient replace the password and sign in with the new one.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "access.device",
    "title": "A user authorizes a device sign-in",
    "expected": "The requesting client shows the approved account after the user confirms its code.",
    "permission": true,
    "requires": ["device"]
  },
  {
    "key": "access.denyDevice",
    "title": "A user refuses a device sign-in request",
    "expected": "The page confirms the request was denied, and the requesting client gets no sign-in.",
    "requires": ["device"]
  }
]
```
