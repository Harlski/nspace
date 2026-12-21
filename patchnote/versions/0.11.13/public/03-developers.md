# Public patch notes — developers (`0.11.13`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.<br>
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [PERF] The server starts at most one NPC walk per room per tick. Movement checks nearby tiles and respects blocked corners without scanning the entire room. Player navigation and WebSocket formats are unchanged.
