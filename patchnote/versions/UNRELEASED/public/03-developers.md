# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [PERF] `GET /api/ambient-cast` reads only the Event Log lines added since the last request. `GET /api/header-marquee` shares its leaderboard for 30 seconds. Response shapes are unchanged.
- [PERF] Server identicons are cached and drawn one per event loop turn.
- [OPS] `POST /api/admin/system/cpu-recording` (system admin) starts a 60 second recording. It returns `409` if one is already running. The system snapshot has a new `cpuRecording` field.
