# Public patch notes — operators (`UNRELEASED`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

_(Draft — not published.)_

- [OPS] Open pages now look for a new client in `/version.json` on the host of the SPA. A static host other than Vercel must send it with `Cache-Control: no-store`. Pages that are open while this release goes out do not have the check yet.

- _Deploy / config deltas vs previous patch-notes version._
