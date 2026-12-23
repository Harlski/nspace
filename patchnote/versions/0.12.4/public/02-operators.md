# Public patch notes — operators (`0.12.4`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] The event loop report in **Admin → System** now lists pauses of 20 ms and up, and names room leaves as well as joins. **Record stalls for 60 s** catches the same short pauses. The server console still only prints pauses of `EVENT_LOOP_STALL_LOG_MS` (default 50) and up.
- [OPS] Time near billboards for achievements is saved every 4 seconds and on shutdown. A crash can lose up to 4 seconds of it.
