---
function: Manufacturers
---

```json
[
  {
    "key": "manufacturers.addressErrors",
    "title": "An editor corrects a manufacturer’s website or support portal",
    "expected": "The create form and detail editor show an HTTP or HTTPS prompt at each invalid address until it is corrected."
  },
  {
    "key": "manufacturers.webLinks",
    "title": "An editor manages website and support addresses",
    "expected": "Website and support links without a protocol open over HTTPS, including addresses with a port. Older addresses with other protocols remain readable as plain text."
  },
  {
    "key": "manufacturers.create",
    "title": "An operator adds a manufacturer",
    "expected": "The directory lists the new manufacturer under the supplied name."
  },
  {
    "key": "manufacturers.edit",
    "title": "An operator renames a manufacturer",
    "expected": "The manufacturer detail shows the new name after reopening."
  },
  {
    "key": "manufacturers.delete",
    "title": "An operator removes an unused manufacturer",
    "expected": "The deleted manufacturer no longer appears in the directory.",
    "permission": true
  },
  {
    "key": "manufacturers.related",
    "title": "An operator checks the manufacturer’s related records",
    "expected": "The record’s tabs show its models and software products without unrelated entries."
  },
  {
    "key": "manufacturers.aiComplete",
    "title": "An operator completes a manufacturer with AI",
    "expected": "An operator who may create or may update manufacturers gets AI suggestions in the manufacturer form. A user with neither permission is refused.",
    "permission": true
  }
]
```
