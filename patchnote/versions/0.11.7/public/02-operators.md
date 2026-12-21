# Public patch notes — operators (`0.11.7`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- No deploy or config changes in this version. Server-side pathfinding is faster (A* plus an early reject for unreachable targets), which removes event-loop stalls from far or unreachable `moveTo` requests in large rooms.
