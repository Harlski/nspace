# Public patch notes — operators (`0.10.2`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- New server env `WILDS_GRAVE_FAST_TRAVEL` (default off): lets players use camp-stone travel while they still have a grave to recover.
- New public endpoint `GET /api/wilds/leaderboard` (today + all-time ranked board; 404 when the Wilds are off). The board is stored in the existing Wilds state file.
