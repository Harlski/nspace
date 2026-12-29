# Public patch notes — operators (`0.17.0`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] No migration. Deploy the game server and the client together: a room background in any color needs the new server, and an older one refuses the color.
- [OPS] **Three new switches, all off:** **World map** (Together), **Undo while building** (World) and **Block a person** (Players) in `/admin/settings`.
- [OPS] The **World map** keeps places, visits and saved rooms in `server/data/connected.sqlite`, where friends and homes are already. While it is off, no visits are written.
- [OPS] **Block a person** adds one file to back up once it is on: `player-blocks.sqlite` in `data/`, which says who blocked whom.
- [OPS] The owner of a room is told about new likes. `ROOM_LIKE_NEWS_ENABLED=0` on the game server turns that off. It adds one number and one time per room to `room-thumbs-up.json`; an older version drops them when it next saves the file.
- [OPS] **Once, after this update:** `login-streaks.json` now also keeps all days with a visit and the longest run. Old entries start with the days of their current streak, so count the past from the Event Log: `python3 scripts/login-streak-backfill.py` shows what would change, `--apply` writes it. It never lowers a number, and the game may keep running. Players then get the new achievements for days here the next time they come in, or when they open their achievements.
- [OPS] The four achievements for days here are worth 150 points together (10, 20, 40, 80). Points raise the level, and the level raises the daily NIM limit, so expect many players to gain up to 150 points soon after this update.
- [OPS] **A second WebSocket address:** `/ws/enter`, next to `/ws`. A proxy that passes on everything below `/ws` needs no change. If yours passes on only `/ws` itself, add it. Without it the game works as before, only without the quicker start.
- [OPS] **Login of the game connection:** it is in the request header `Sec-WebSocket-Protocol`. A proxy has to pass this header on, and should not write it to a log. `deploy/caddy/Caddyfile.example` shows how.
- [OPS] **Restarts:** players come back to the room and tile they stood on, by themselves and spread over a few seconds. Give the server time for a normal stop (SIGTERM), so it can save where everybody stood.
- [OPS] **Fonts** come from `/fonts/` on the host of the website, no longer from Google. Both `vercel.json` files let browsers keep them for a year. If you host your own copy, look at the Google Fonts row in your Privacy Policy.
- [OPS] The bundled privacy notice is at version `2026-12-29.1`. Existing wallets will be asked to acknowledge the update on sign-in.
- [FIX] **Payouts:** gold mined west or north of the middle of a room (negative coordinates) is now also held while a wallet has a Mining Restriction or an open Mining Challenge. The gold of the tutorial is never held.
- [FIX] **Payout and payment settings:** an empty line or a typo in a number counts as not set, with a warning in the log. Before, it could stop payouts from being checked or give them up after one attempt.
- [CHANGE] Waves are in the Event Log as `wave`, and in Room Recordings.
- [CHANGE] `MINE_JACKPOT_MIN_NIM` (default `1.9`) now only decides which mined blocks count for the achievements Good Find, Rich Seam and Good Company (before: Jackpot!, High Roller, Front-Row Seat). It no longer changes how a payout looks. Payouts are unchanged.
- [CHANGE] The sound for placing a block has a new version, so its ratings under `/admin/sound` start again. Two sounds are new there: removing a block and knocking on gold.
- [CHANGE] **Admin → Effects** has one button for the mining burst instead of four.
- [CHANGE] `/admin/rooms` takes any background color. `black`, `white` and `gray` in stored rooms stay as they are.
