---
function: Demo mode
---

```json
[
  {
    "key": "demo.import",
    "title": "A visitor tries to import CSV data",
    "expected": "Demo mode explains that changes cannot be saved before any rows are processed. The original records remain unchanged.",
    "permission": true
  },
  {
    "key": "demo.sampleAccounts",
    "title": "An administrator installs sample data outside Demo Mode",
    "expected": "User management shows all newly created sample accounts as disabled. The sample purchase draft still lists the former employee as its owner.",
    "permission": true
  },
  {
    "key": "demo.keepExisting",
    "title": "A user keeps access when an administrator installs and clears sample data with a matching username",
    "expected": "The user can still sign in with the original password and has the same roles as before.",
    "permission": true
  },
  {
    "key": "demo.browse",
    "title": "A visitor explores the sample application",
    "expected": "The demo opens its business and settings pages without page errors."
  },
  {
    "key": "demo.switch",
    "title": "A visitor switches demo identity",
    "expected": "The new account is active at the same location.",
    "permission": true
  },
  {
    "key": "demo.preferences",
    "title": "A visitor keeps personal display preferences",
    "expected": "Presentation choices persist across demo account switches.",
    "permission": true
  },
  {
    "key": "demo.write",
    "title": "A visitor attempts to edit protected sample data",
    "expected": "The write is refused with feedback and the original value remains.",
    "permission": true
  },
  {
    "key": "demo.settings",
    "title": "A visitor checks the demo reset policy",
    "expected": "The demo information page has no redundant refresh toolbar."
  },
  {
    "key": "demo.counts",
    "title": "An administrator reviews what the generated demo data contains",
    "expected": "Every count card on the Demo data page has a readable title in the page language, such as Conversations with its count, never an internal key."
  }
]
```
