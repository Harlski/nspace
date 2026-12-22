# Public patch notes — operators (`UNRELEASED`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] CPU sampling no longer starts by itself after a stall, because starting it paused the server for about 0.3 seconds. In **Admin → System**, use **Record stalls for 60 s** when you want to see which code is behind stalls. Starting a recording still causes one short pause.
- [OPS] `EVENT_LOOP_CPU_PROFILE` is no longer read. You can remove it.
- [OPS] `[event-loop]` stall lines now list the requests that were open during the stall.
