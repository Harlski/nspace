# Public patch notes — operators (`0.18.2`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] Nothing to set up. At the first start, `connected.sqlite` gets a column `moves` in the table `hall_daily`. The version before goes on working with the changed file.
- [OPS] The Daily Challenge of Slide starts with an empty board on the day of the update. Whoever has played it that day can play the new one.
- [OPS] Deploy server and client together, as always.
