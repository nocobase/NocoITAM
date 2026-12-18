---
name: Public demos run inside cross-origin frames
description: Check both public demo embeds when changing browser security policies or proxy headers.
type: feedback
modified: 2026-12-18
---

The NocoBase website embeds the international and Chinese ITAM demos from separate origins.

**Why:** A same-origin framing restriction can leave the website's demo blank even when opening the demo URL directly works.

**How to apply:** Keep cross-origin framing available in the default deployment. When changing browser policies or reverse proxy headers, test loading the application inside a parent page on a different origin.
