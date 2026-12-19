# Public patch notes — operators (`0.10.11`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [FIX] `/analytics/v2` is now forwarded from the Vercel front end to the game server (it showed a Vercel 404 before). Redeploy the Vercel site; no game server changes.
