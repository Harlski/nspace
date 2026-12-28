# Public patch notes — operators (`0.16.1`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] No new settings. `forum.sqlite` gets a column and a table when the server starts. Going back to an older version keeps working: the topics stay, as ordinary News topics.
- [OPS] The Docker image now holds `patchnote/versions/*/cards/cards.json`, about 80 kB. Without them the server starts and no release topics are opened. Building outside Docker: keep `patchnote/` two folders above `server/dist`.
- [CHANGE] On its first start the server opens a News topic for each past release that has cards, dated to that release. They do not count as new topics.
- [CHANGE] A player's comment on a release is sent to the Telegram chat for the forum. To close the comments of a release, lock its topic.
- [NEW] Admins can lock and unlock a topic in the in-game Forum too, not only on `/forum`. Only admins can write in a locked topic; likes and reactions stay open.
