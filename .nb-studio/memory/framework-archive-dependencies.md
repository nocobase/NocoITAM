---
name: Keep archive compatibility in NocoBase
description: Leave tar major upgrades to the framework when they require patching the deployment CLI or backup reader.
type: feedback
modified: 2026-12-17
---

**Why:** Template upgrades can invalidate application patches or silently retain an older CLI or backup reader through version pins. Both deployment and backup recovery depend on these packages.

**How to apply:** Use compatible fixes within the framework's supported tar range. If a fix requires changing the framework readers, report the outstanding advisories for NocoBase to address and adopt the fix through a template upgrade.
