# Public patch notes — operators (`0.17.1`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] **Three new games, all off.** **Big Bounce** and **Hush** are in `/admin/games`, **Color Call** is under **Admin → Settings → Together** (see below). Try them in one test room first. Switching one off while people play brings everybody back to where they stood.
- [OPS] **Put up the banners yourself:** as an admin, Build → **Display** → **Game banner**. It takes the first game that has no banner in that room yet; **Next game** in Options picks another one. Only games that are open to you are offered. A banner is dark for everybody who cannot play its game.
- [OPS] **One new file in the data folder,** `place-records.json`: best marks and earlier runs of players in these games. Back it up with the rest. Deleting it only clears the records.
- [OPS] **Record rooms** covers the worlds of these games, too, and Session Replay shows what a player had on the screen there. Your Privacy Policy should say so before you switch recording on.
- [OPS] Big Bounce sends messages only when somebody lands, holds or lets go. Hush sends more: what changed, up to ten times a second while people walk.
- [OPS] New switches under **Admin → Settings → Together**: **Experience Hall** and **Color Call** (Off, Admins, Everyone). Both are off after the update, and players need both. An error in a game ends that run only and is in the server log with `[hall]`.
- [OPS] Runs in the Experience Hall can be watched again in session replay if **Room Recording** was on while they were played (**Admin → Settings → Replay**, off by default). A minute with five players takes about 10 KB.
- [OPS] `connected.sqlite` gets four new tables by itself. No new environment variables and no new service.
- [OPS] Runs in progress end when the server restarts. They do not count, and the run of the day can be started again.
- [OPS] Deploy the game server, the client and the Analytics Service together. There is nothing to migrate by hand, and no environment variable to set.
