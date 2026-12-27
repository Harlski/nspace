# Public patch notes — operators (`0.15.2`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- Nothing new is recorded or sent after the update. Three switches under **Replay** on `/admin/settings` are off: **Record rooms**, **Record mouse and view** and **AI review**. Switch them on only once the new Privacy Policy is live.
- **AI review** also needs `ANTHROPIC_API_KEY` in the host `.env`, and the game server must reach `api.anthropic.com`. Optional: `AI_REVIEW_MODEL` (default `claude-opus-5-5`), `AI_REVIEW_MAX_PER_DAY` (default 200). Questions cost money on your Anthropic account.
- Recordings are written below `data/events/`, so `data/` and the copy each deploy makes will grow. Start with **Record rooms** on a quiet day and watch the disk. Recording stops by itself below 2 GB of free disk.
- Traces are deleted after 30 days and recordings after 90. Older backups still hold them.
- The Terms/Privacy version is now `2026-12-28`, so every wallet accepts again at its next sign-in.
- Two new community games, **Duel** and **Falling floor**, are off in production until you switch them on in `/admin/games`.
- The Event Log gets more lines: goals, matches, fights, things gathered, achievements and purchases. This does not depend on the switches.
- If you host your own copy, check that the Privacy Policy matches what you switch on.
- New files in `data/`: `player-choices.json`, `replay-review.json`, `replay-moments.json`. No migration.
