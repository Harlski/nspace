# Public patch notes — developers (`0.11.11`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.<br>
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [PERF] Disconnects save only the affected spawn file. Directory updates save only that room. A pending full save takes priority. Event loop samples now include p99 and utilization, and the GC observer records delivered entries.
