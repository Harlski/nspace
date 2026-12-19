# Public patch notes — operators (`UNRELEASED`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

_(Draft — not published.)_

- _Deploy / config deltas vs previous patch-notes version._
- `GET /pixels.png` now re-encodes at most once every 10 s after paints (it used to re-encode on the first request after every paint, blocking the server for ~100 ms). The image can lag paints by up to 10 s. No config change.
