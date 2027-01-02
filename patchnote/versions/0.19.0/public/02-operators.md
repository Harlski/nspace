# Public patch notes — operators (`0.19.0`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] Nothing to set up: no new tables or variables.
- [OPS] Two new switches under **Admin → Settings → Together**, for Skid and Overboard. Both start off, and while they are off nobody sees them. With a switch on **Everyone** the game is also on the front page.
- [OPS] The Event Log has a new event, `hall_ask`, when somebody asks a player to a game.
- [OPS] Deploy server and client together, as always.
- [OPS] The first games appear with the switch **Guests** (Admin → Settings → Together), and only those games are in it that are open to everybody. With Big Bounce off, the next one that is open begins.
- [OPS] Big Bounce is version **1.0.2**. Its files are served under that number, so browsers load them anew.
- [OPS] Runs of the first games are in no log and no statistic, because they run in the browser before the server knows the guest.
