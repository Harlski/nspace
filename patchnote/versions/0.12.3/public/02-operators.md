# Public patch notes — operators (`0.12.3`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- **Day and night** is off in production until you pick a mode in Admin → Effects.
- New optional variable `MINE_JACKPOT_MIN_NIM` (default `1.9`): payout from which the Jackpot burst shows. It does not change what is paid.
