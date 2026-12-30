# Public patch notes — operators (`0.18.0`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] **Seven new switches** under **Admin → Settings → Together**, one for each new game of the Experience Hall (Off, Admins, Everyone). All are off after the update. Players need the one of the hall and the one of the game. **The Vault, Paint Rush** and **Blend In** are at their best with others, so open them when enough people are around. An error in a game ends that run only and is in the server log with `[hall]`.
- [OPS] **Runs in the Experience Hall are always recorded while the hall is open,** also when Room Recording is off, so that session replay can show every game as it was on the player's screen. Same files, same 90 days, about 0.2 to 1.9 MB on disk for an hour of play. Only a full disk stops it. Check whether your privacy policy says so.
- [OPS] The lobbies of these games have the ordinary chat, with the same mutes and logs as every room, and are recorded together with the games.
- [OPS] **Playing without an account** has a switch, **Admin → Settings → Together → Guests** (Off, Admins, Everyone), and is off after the update. Try it first with Admins and `/?play=guest`. It needs at least one game that is open to everybody: a game of the Experience Hall, or Big Bounce or Hush.
- [OPS] **New Terms and Privacy Policy** (version `2026-12-30.1`) that cover guests. They count from this update on, also while the switch is off: every wallet is asked to accept them on the next sign-in. If you run your own copy, read them first.
- [OPS] New environment variables, both optional: `GUESTS_MAX` (200 at once) and `GUESTS_PER_IP` (12 from one address). The second one needs your proxy to send the real address of the visitor, as for the Mining Challenge.
- [OPS] 100 guests who walk all the time need about a quarter of a processor core and about 6 MB per second of traffic. Update the analytics service together with the game, so that guests do not count as new players.
- [OPS] No new tables or services.
