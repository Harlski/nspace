# Public patch notes — developers (`0.11.12`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.<br>
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [PERF] A single worker batches edits by room and file type. The first edit starts a 400 ms window. Failed batches retry with current data, and shutdown waits for any active writer before the final full save.
- [PERF] New payout analytics IDs go into append-only journals. Existing JSON snapshots remain readable. Concurrent Pixel map requests share a worker render. Slow HTTP dispatch, event log scans, payment monitor checks and mining restriction refreshes are timed.
