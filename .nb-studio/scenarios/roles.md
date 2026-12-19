---
function: Roles and permissions
---

```json
[
  {
    "key": "roles.grantChangeTakesEffect",
    "title": "An administrator removes a device operation from a role",
    "expected": "A user holding only that role loses the Assign action and cannot assign a device directly.",
    "permission": true
  },
  {
    "key": "roles.assignRoleToUser",
    "title": "An administrator grants IT support access to a Member",
    "expected": "After signing in again the user can open Devices from the IT menu.",
    "permission": true
  },
  {
    "key": "roles.create",
    "title": "An administrator creates a role",
    "expected": "The new role appears in the role list.",
    "permission": true
  },
  {
    "key": "roles.delete",
    "title": "An administrator deletes an unused role",
    "expected": "The removed role no longer appears in the role list.",
    "permission": true
  },
  {
    "key": "roles.check",
    "title": "An administrator inspects configured access",
    "expected": "The permission check shows the selected identity's applicable grants, including the pages they open and the data tables they read, with the fields a field-limited read reaches.",
    "permission": true
  },
  {
    "key": "roles.defaults",
    "title": "An administrator reviews default access",
    "expected": "The page lists the configured baseline access.",
    "permission": true
  },
  {
    "key": "roles.sharing",
    "title": "An administrator reviews sharing rules",
    "expected": "The page displays configured rules or an empty list.",
    "permission": true
  },
  {
    "key": "roles.restrictions",
    "title": "An administrator reviews restriction rules",
    "expected": "The page displays configured restrictions or an empty list.",
    "permission": true
  },
  {
    "key": "roles.sharingCreate",
    "title": "An administrator shares in-stock devices with a user for one operation",
    "expected": "The Custom Filter lists the device fields, the saved rule appears in the list, and the user can carry out that operation on matching devices but not on others.",
    "permission": true
  },
  {
    "key": "roles.restrictionsCreate",
    "title": "An administrator limits which devices a user may reach for one operation",
    "expected": "The Custom Filter lists the device fields, the saved rule appears in the list, and the user can no longer carry out that operation on devices outside the filter.",
    "permission": true
  },
  {
    "key": "roles.remove",
    "title": "An administrator removes an IT role",
    "expected": "The account loses access provided only by that role.",
    "permission": true
  },
  {
    "key": "roles.defaultsCreate",
    "title": "An administrator adds a default access scope",
    "expected": "The scope appears under Default access, and a user holding the operation reaches the records it adds.",
    "permission": true
  },
  {
    "key": "roles.defaultsEdit",
    "title": "An administrator changes a default access scope",
    "expected": "Reopening the scope shows the changed operations and data scope."
  },
  {
    "key": "roles.defaultsDelete",
    "title": "An administrator removes a default access scope",
    "expected": "The scope leaves the Default access list, and the records it added are no longer reachable through it.",
    "permission": true
  },
  {
    "key": "roles.sharingCreate",
    "title": "An administrator shares particular records with particular people",
    "expected": "The rule appears under Sharing rules, and the named people can open the shared records their roles alone do not reach.",
    "permission": true
  },
  {
    "key": "roles.sharingEdit",
    "title": "An administrator changes a sharing rule",
    "expected": "The sharing rule list shows the rule's changed sentence and reason."
  },
  {
    "key": "roles.sharingDelete",
    "title": "An administrator removes a sharing rule",
    "expected": "The rule leaves the list, and the people it named lose the access it gave.",
    "permission": true
  },
  {
    "key": "roles.restrictionsCreate",
    "title": "An administrator limits what some people may reach",
    "expected": "The rule appears under Restriction rules, and the people it applies to can no longer reach records outside its limit.",
    "permission": true
  },
  {
    "key": "roles.restrictionsEdit",
    "title": "An administrator changes a restriction rule",
    "expected": "The restriction rule list shows the rule's changed sentence and reason."
  },
  {
    "key": "roles.restrictionsDelete",
    "title": "An administrator removes a restriction rule",
    "expected": "The rule leaves the list, and the people it limited reach again what their roles allow.",
    "permission": true
  }
]
```
