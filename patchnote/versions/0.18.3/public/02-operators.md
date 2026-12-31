# Public patch notes — operators (`0.18.3`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] Nothing to set up. At the first start `connected.sqlite` gets the tables `hall_replays` and `hall_shared`. The version before goes on working with the changed file.
- [OPS] `GET /api/hall/replays/:code` answers without a sign-in, for games that are open to everybody. It is below `/api/`, so the website already passes it on.
- [OPS] Replays exist for runs from now on. Past days of the Daily Challenge are there from the beginning.
- [OPS] Deploy server and client together, as always.
