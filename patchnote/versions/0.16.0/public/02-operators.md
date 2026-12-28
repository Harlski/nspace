# Public patch notes — operators (`0.16.0`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] Friends, homes and experiences are **off** after the update. Each has a switch on `/admin/settings` under **Together**: Off, Admins, Everyone. A change takes effect at once, also for players who are online. Closing one keeps what was made: friend lists, homes, drafts and results.
- [OPS] Deploy the game server and client together. The new SQLite database defaults to `server/data/connected.sqlite` on the existing volume. If you override `CONNECTED_SQLITE_PATH`, mount and back up its directory with your room data. Keep backups private.
- [OPS] The server refuses to start when `connected.sqlite` is damaged or cannot be opened, and says which file it is. “Damaged data files” in `docs/live-service-implementation.md` says how to recover. When the disk is full, players can still enter homes and finish games, but new home visits and results are not saved.
- [OPS] Restarts end parties, door passes, lobbies and active games. Friend links, preferences, home settings, guestbooks, pictures, drafts and best results persist.
- [OPS] The bundled privacy notice is at version `2026-12-28.3`. Existing wallets will be asked to acknowledge the update on sign-in.
- [OPS] Setting `PORT=0` explicitly requests a free port. The usual default remains 3001.
