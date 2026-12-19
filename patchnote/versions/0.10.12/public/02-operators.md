# Public patch notes — operators (`0.10.12`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- No deploy or config changes. The login screen polls `GET /api/health` (every 30 s while up, every 10 s while down, paused in background tabs).
