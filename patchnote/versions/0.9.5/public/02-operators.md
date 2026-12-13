# Public patch notes — operators (`0.9.5`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] New optional `NSPACE_INTEGRATION_KEYS` (comma-separated `keyId:secret:scope|scope`, secret at least 32 characters) turns on `/api/integrations/v1/*` for Nimiq Live. Unset, those routes return 404. See `docs/integrations.md`.
- [OPS] No Docker changes or migrations. Restart the game server so a saved Public Rooms hall picks up the podium: front teleporters move onto it or back behind it, and the podium floor is painted gold.
