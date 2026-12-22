# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Remove the recurring 50-360 ms game-thread stalls found in the production event loop report of 2026-12-22.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- _(none in this change set)_

### Server

- The report showed 39 of 120 five-second samples above 50 ms at 9% average utilization, so the spikes were a few blocking calls rather than load. World save snapshots stayed under 3 ms.
- `stallProfiler.ts`: sampling no longer starts by itself. `Profiler.start` walks the heap and blocks the loop (242-364 ms in production), and all 12 captured profiles contained that startup. An admin now starts a 60 s recording with `POST /api/admin/system/cpu-recording`; every stall inside it is summarized from one profile, and the startup stall is excluded.
- `ambientCast/dayJoins.ts`: `GET /api/ambient-cast` parsed the whole UTC-day event file per request (74-99 ms by 13:00 UTC, growing until midnight). It now keeps one join per wallet and reads appended bytes in 256 KB pieces.
- `headerMarqueeLeaderboard.ts`: `GET /api/header-marquee` drew ten identicons and read the profile store ten times per request. Rows are shared for 30 s and names come from one read. Settings, news and announcements are still read per request.
- `nimiqIdenticonServer.ts`: identicons are cached (1000 most recently used) and new ones are drawn one per event loop turn. This also covers payout, stats and forum callers.
- Stall lines list the route templates of requests open in the window, because `[slow-work]` only times a handler up to its first `await`. Slow WebSocket messages are logged by message type.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
