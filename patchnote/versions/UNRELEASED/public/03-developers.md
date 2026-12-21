# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [PERF] A single worker batches edits by room and file type. The first edit starts a 400 ms window. Failed batches retry with current data, and shutdown waits for any active writer before the final full save.
