# Public patch notes — operators (`0.11.16`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- New SQLite file `server/data/forum.sqlite` (override with `FORUM_SQLITE_PATH`). Include it in backups.
- `/forum` and `/forum/*` are static rewrites to `/forum.html`; deploy the client and the server together.
- Held and reported posts wait at `/forum/review` (admin wallet). Telegram pings use the existing bot settings.
