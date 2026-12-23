---
function: Agent configuration
---

```json
[
  {
    "key": "agents.currentRecordAccess",
    "title": "A user revisits a linked record after losing read access",
    "expected": "The conversation link no longer resolves the record name, number, or URL.",
    "permission": true
  },
  {
    "key": "agents.overview",
    "title": "An IT operator reviews agent availability",
    "expected": "The agent list identifies work that needs a model service. A user without access to Agents cannot see the list or run statistics and can still check AI availability on ordinary pages.",
    "permission": true
  },
  {
    "key": "agents.steward",
    "title": "An administrator configures Asset Steward",
    "expected": "The saved configuration retains the chosen availability and model selection.",
    "permission": true
  },
  {
    "key": "agents.work",
    "title": "An administrator customizes a background agent",
    "expected": "The agent setup retains its instructions and selected skills.",
    "permission": true
  },
  {
    "key": "agents.forms",
    "title": "An administrator turns off form capture for one group",
    "expected": "The selected group stops offering capture without disabling unrelated groups.",
    "permission": true
  },
  {
    "key": "agents.guidance",
    "title": "An administrator updates business guidance",
    "expected": "The guidance editor shows the saved text after reopening.",
    "permission": true
  },
  {
    "key": "agents.skills",
    "title": "An administrator adds a method skill",
    "expected": "The new skill appears in the skill library.",
    "permission": true
  },
  {
    "key": "agents.edit",
    "title": "An administrator updates a skill",
    "expected": "The skill detail shows the revised instructions.",
    "permission": true
  },
  {
    "key": "agents.restoreSkill",
    "title": "An administrator restores an earlier skill version",
    "expected": "The skill becomes current again with the restored version's content, and its version list shows the change.",
    "permission": true
  },
  {
    "key": "agents.delete",
    "title": "An administrator deletes a custom skill",
    "expected": "The deleted skill no longer appears in the library.",
    "permission": true
  },
  {
    "key": "agents.usage",
    "title": "An administrator reviews model usage",
    "expected": "The usage view shows totals or an empty result for the selected period.",
    "permission": true
  },
  {
    "key": "agents.model",
    "title": "An administrator connects a model service",
    "expected": "The enabled service offers its configured model for use.",
    "permission": true
  },
  {
    "key": "agents.addChatAgent",
    "title": "An administrator adds a chat agent from a model service",
    "expected": "The new chat agent appears under the model service and can be chosen as a user's default chat agent.",
    "permission": true
  },
  {
    "key": "agents.prices",
    "title": "An administrator updates a model price",
    "expected": "The pricing view retains the revised rate.",
    "permission": true
  },
  {
    "key": "agents.switch",
    "title": "An administrator changes automatic review triggers",
    "expected": "The saved switch indicates whether the agent runs automatically.",
    "permission": true
  },
  {
    "key": "agents.removeModel",
    "title": "An administrator removes a model service",
    "expected": "The removed service is no longer offered in the model list.",
    "permission": true
  },
  {
    "key": "agents.updateModel",
    "title": "An administrator edits a model service",
    "expected": "The catalog shows the revised service settings.",
    "permission": true
  },
  {
    "key": "agents.import",
    "title": "An administrator imports a skill",
    "expected": "The skill library lists the imported method.",
    "permission": true
  },
  {
    "key": "agents.chatAgent",
    "title": "A person makes a Chat Agent added from a model service their default chat agent",
    "expected": "Reopening personal Agent settings still shows that Chat Agent as the default chat agent.",
    "permission": true
  }
]
```
