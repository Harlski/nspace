# Public patch notes — operators (`0.15.0`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- **Before this deploy:** check that no payout is waiting, that the host has free disk for an uncompressed copy of `data/` plus 5 GB, and about 1.5 GB of free memory or swap. No new variable is needed to start. Rebuild **payment-intent**, **payout** and **analytics** together with the game; the deploy workflow does this.
- **After it:** open **Admin > System**. It now shows for every service whether it runs, since when, which release it is, how fast it answers, and its uptime over 24 hours and 7 days. The **Setup** list below names what each new feature still needs, with the variable to set.
- The uptime history is measured by the game server once a minute and kept for 7 days in `server/data/service-health.json` (`SERVICE_HEALTH_FILE`). Time in which the game server itself was down counts as down for the game, and is unknown for the others.
- `NIM_CHART_SERVICE_URL` (new for the game server, set in `docker-compose.yml`) lets it check the price chart service.
- `/pay/*` was missing from `vercel.json`, so the phone payment page returned 404 on the Vercel site. It is served by the game now.
- **Gold rooms are off in production** until you turn them on under **Gold rooms** on `/admin/land` (or `GOLD_ROOMS_ENABLED`). Try **Admin only** first.
- Gifts must be paid into the **payout wallet**, because mined gold is paid from there. If `PAYMENT_INTENT_RECIPIENT_ADDRESS` is another wallet, set `PAYMENT_INTENT_GOLD_ROOM_RECIPIENT_ADDRESS` to the payout wallet. Deploy payment-intent-service together with the server: an old one does not know this kind of payment.
- Put the Resident's wallet **first** in `GOLD_ROOM_EXCLUDED_WALLETS`. The thank-you for a Twitch sub shows over that wallet's head.
- Place a teleporter to land in the Hub, so that the Resident can walk there in sight of the players. Without one it is brought there.
- New data file `server/data/gold-rooms.sqlite` (`GOLD_ROOMS_SQLITE_PATH`): include it in backups.
- **Stream:** add `&streamGold=1` to the `?stream=1` page in OBS and it goes to the gold room while there is one, then back. The Resident needs its update from `feat/gold-rooms` in its own repository.
- New Integration Key scopes `gold-room.read` and `events.gold-sub`.
- **Twitch subs** (off until you switch it on under **Gold rooms** on `/admin/land`): each new or renewed sub turns the Resident's own space gold (the one called Stream Room, or else its largest; the public middle if it owns none) for 5 minutes, $0.50 in NIM, at most $5 a day (UTC). You set both amounts there. This NIM is yours: it comes from the payout wallet, and what nobody mines stays in it. If the wallet is too low, the room waits up to an hour for a top-up, then it is skipped; Telegram tells you.
- `vercel.json`: `/gift` and `/gold` are served by the game.
- **Session replay** at `/admin/replay` (system admins). Pick a visit and watch it in the real room: speed up to 64×, scrub, follow or move the camera, and jump between **Snags**, the moments where the game may have been in the way. **Heatmaps** show per room where people walked, stood, clicked, mined and built.
- The replay routes any signed-in wallet could call are gone. Session replay is for system admins only and leaves out private messages.
- Replay needs the **Analytics Service** to run the same version as the game. There is no new variable, port or volume. After a restart it reads the last week of logs in the background, older days when you open them, and keeps a small index in memory.
- The Event Log now keeps the route of each walk, arrivals, and clicks that led nowhere, so day-files grow a little (about 60 bytes per walk). Visits from before this update play back too, with guessed walking routes and fewer Snags.
- [OPS] Open pages now look for a new client in `/version.json` on the host of the SPA. A static host other than Vercel must send it with `Cache-Control: no-store`. Pages that are open while this release goes out do not have the check yet.

- **Payout service:** after the first start of this version, check `nim-payout-needs-review.jsonl`. A payout that was being sent while the earlier version stopped is listed there with the reason `interrupted send, transaction unknown` and needs a manual check. Steps: `docs/nim-payout-tracing.md`.
- **Payout service:** it no longer starts if its queue file is damaged, instead of overwriting it. The log says `Refusing to start`. Recovery steps: "Unreadable data files" in `docs/nim-payout-tracing.md`. Check that the `payout` container is running after a deploy.
- **Payout analytics:** the first start of this version can add sent payouts that were missing from the event log. The overview shows them on the day they were sent; Analytics 2.0 shows them on the day of that start. Nothing is announced and earlier events are not changed.
- **[OPS]** **GitHub deploy to the VPS**: building and copying `data/` now happen while the game keeps running, so the game is offline only for a short sync and the restart. A failed deploy goes back to the previous version. The host needs free disk for an uncompressed copy of `data/` plus 5 GB, and about 1.5 GB of free memory or swap. See [docs/deploy-github-docker.md](../../../../docs/deploy-github-docker.md).
- If a data file is damaged, the server now keeps its content in a file ending in `.bak` next to it and shows it in Admin → System. Restore the data, then delete that file. Steps: `docs/live-service-implementation.md`.
- The game server no longer starts if `rooms.json` or `unlock-pad-grants.json` is damaged, instead of running without player rooms or paid unlocks. The log says `Refusing to start` and names the file. Repair it, restore it from a backup, or move it away to start without it.
- If `server/data/designs.json` cannot be read, the server now runs without prefabs and leaves the file alone. Look for `[designs] CANNOT READ` in the log, repair or restore the file, then restart.
- New optional `SERVER_ADDONS` (comma-separated, unset = off). `measure` times server work and counts socket traffic by message type; admins read it at `GET /api/admin/addons/measure`.
- Rebuild and recreate the **payment-intent** container together with the game server: membership payments use a new feature kind, `nspace.membership`. They go to `PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS` when that is set.
- Membership is off until you change **Membership** under `/admin/settings`. `Admins only` lets you try a real payment first. While it is off, `MAX_OWNED_ROOMS_PER_PLAYER` counts as before.
- Place a **Patrons board** before you switch membership on, since the Patron level promises a name on it: Build > Display, admins only. Click a placed board in build mode to turn, move or delete it.
- The username "The Creator" is reserved, also written without the space. Someone who already has "TheCreator" keeps it until an admin clears it.
- **[NEW]** Community games are **off in production** until you switch each one on in **`/admin/games`**: off, one test room, or everyone. Off ends its running games at once.
- **[NEW]** Optional `COMMUNITY_GAMES_ENABLED` (default on) and `COMMUNITY_GAMES_FILE` (default `server/data/community-games.json`, in the volume you already keep).
- If something other than Vercel or the server serves the client, send the headers in `addons/sdk/frame-headers.json` for `/addons/*`.
- **[NEW]** `/docs` and `/llms.txt` come from the server. A proxy or static host in front of it has to pass them on, as `vercel.json` does.
- The Overspace (where players wake up after a knockout) belongs to The Wilds and is on or off with `WILDS_ENABLED`. Nothing new to set.
