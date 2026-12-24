# Public patch notes — operators (`0.13.0`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [NEW] Admin links moved from the header menu to a bar of their own under the header, grouped by topic.
- [CHANGE] All admin pages share one layout and width. Rooms, Moderation and Feedback have search and pages, and settings save as soon as you switch them.
- [CHANGE] Settings that move players out, or open Land sales to everyone, ask first. So does sending a NIM reward from Feedback.
- [FIX] Refreshing an admin page no longer shows "Failed to load (401)" when an old sign-in was left in the tab.
- [PERF] Admin player lists no longer read 30 days of event logs, and room thumbnails are kept for 5 minutes, so a thumbnail can be up to 5 minutes old.
- No new environment variables, migrations or deploy steps.
