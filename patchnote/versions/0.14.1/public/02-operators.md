# Public patch notes — operators (`0.14.1`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- New admin page `/admin/sound`: players' feedback on the music and sounds, a brief to copy for AI, and a list of contributors.
- New database `server/data/sound-feedback.sqlite`, created on start. Include it in backups. Optional path: `SOUND_FEEDBACK_SQLITE_PATH`.
