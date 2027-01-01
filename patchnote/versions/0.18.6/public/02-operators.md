# Public patch notes — operators (`0.18.6`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- `/play/arcade` has a page while **Guests** is on for everyone. Nothing else has to be set.
- People in a post are guests and count towards `GUESTS_MAX` (default 200), together with those on the website. Before a post with many readers, think about whether that is enough: 100 guests who all walk took about a quarter of a processor core.
