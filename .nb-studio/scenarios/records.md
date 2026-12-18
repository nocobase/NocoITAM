---
function: Record history and files
---

```json
[
  {
    "key": "records.historyPages",
    "title": "A reader pages through a long record history",
    "expected": "The first page shows the newest 30 entries by default. A request for more than 200 entries returns 200, and the next page continues from entry 201."
  },
  {
    "key": "records.comment",
    "title": "A reader mentions a colleague in a comment",
    "expected": "The comment appears in history and the mentioned colleague receives a notice.",
    "permission": true
  },
  {
    "key": "records.reply",
    "title": "A reader replies to a comment",
    "expected": "The reply appears under its parent and the thread participants are notified."
  },
  {
    "key": "records.edit",
    "title": "An author corrects a comment",
    "expected": "The revised message appears on the same history entry.",
    "permission": true
  },
  {
    "key": "records.delete",
    "title": "An author deletes a comment",
    "expected": "The original message is removed while the history line remains.",
    "permission": true
  },
  {
    "key": "records.attach",
    "title": "A reader attaches an uploaded file to a comment",
    "expected": "The saved comment lists the selected file."
  },
  {
    "key": "records.detach",
    "title": "An author removes a file from a comment",
    "expected": "The file is no longer listed with that comment.",
    "permission": true
  },
  {
    "key": "records.list-files",
    "title": "An operator finds a file in the attachment library",
    "expected": "Only signed-in users with full attachment read access can see the matching files.",
    "permission": true
  },
  {
    "key": "records.file-details",
    "title": "An operator looks up an attachment by ID",
    "expected": "Only a signed-in reader with attachment access can see the requested file's details.",
    "permission": true
  },
  {
    "key": "records.batch-upload",
    "title": "An operator uploads several files together",
    "expected": "All of the selected files appear in the attachment list only when the uploader has attachment creation permission.",
    "permission": true
  },
  {
    "key": "records.delete-file",
    "title": "An asset manager removes a file from the attachment repository",
    "expected": "The file disappears from the list only for a deletion authorized for both the file and every linked record.",
    "permission": true
  },
  {
    "key": "records.upload",
    "title": "An operator adds supporting evidence to a record",
    "expected": "The uploaded file appears in the record's attachments. Uploads by guests or users without attachment creation permission leave no file behind.",
    "permission": true
  },
  {
    "key": "records.unlink",
    "title": "An operator detaches a record attachment",
    "expected": "The selected file disappears from that record's attachments.",
    "permission": true
  }
]
```
