# Public patch notes — operators (`0.10.1`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] No new variables, migrations or Docker changes. The Wilds gain two rooms, `dev-wilds-5` and `dev-wilds-6`, still behind `WILDS_ENABLED` and reached only through waystones.
- [OPS] `wilds-state.json` runs now also store hidden experience; existing saves load unchanged (in-progress runs start at level 1).
