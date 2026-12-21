# Public patch notes — operators (`UNRELEASED`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

_(Draft — not published.)_

- _Deploy / config deltas vs previous patch-notes version._

- **/admin/chat** opens in well under a second on busy servers: chat is indexed in memory from the event log (last 7 days warmed shortly after start; older days on first use, kept up to ~32 days). No new env vars. The console now also shows whispers, text search, conversation context around a line, sender and room activity counts, live updates, and mute with undo.
