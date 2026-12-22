# Public patch notes — operators (`0.11.25`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- New setting `holidayMode` (Admin → Holiday in the game, or `/admin/settings`): `auto` (default), `off`, `christmas`, `new-year`. On `auto`, Christmas shows Dec 1 - 27 and New Year Dec 28 - Jan 3 (UTC), so deploying inside those dates turns it on.
- No room data, environment or deploy changes.
