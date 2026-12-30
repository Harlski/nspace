# Public patch notes — operators (`0.18.1`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] Nothing to set up: no new variables, no migration. The new screens belong to switches that are there already (**Admin → Settings → Together**). The choice between Hub and Arcade is on the login while **Guests** is on, or for admins while it is on **Admins**.
- [OPS] Deploy server and client together, as always. An older client ignores the new field in `onlineCount`.
