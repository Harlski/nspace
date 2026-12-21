# Public patch notes — operators (`0.11.12`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.<br>
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] **Admin → System** shows the latest world save. Download the event loop report for recent save reasons, main-thread snapshot time, serialization time, disk time and retry outcomes. No new configuration is required.
- [OPS] **Admin → System** shows the latest sampled stall. Download the event loop report for up to 12 CPU summaries. A delay of at least 100 ms starts up to 45 seconds of local sampling for a repeat spike, followed by a two-minute cooldown. Set `EVENT_LOOP_CPU_PROFILE=0` to disable sampling. Keep both JSON and JSONL files in the payout analytics directory when backing up.
