---
function: Demo mode
---

```json
[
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
