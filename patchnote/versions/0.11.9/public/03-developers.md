# Public patch notes — developers (`0.11.9`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [PERF] **Tick hot paths:** `walkBounds` caches the extra-floor extent per map via the new `ChunkIndexedMap.keyVersion` (bumped on key add/remove/clear). NPC pathing and ball collision build `blockingKeys` lazily instead of every 50 ms tick.
- **Admin chat API:** `GET /api/admin/chat` accepts `kind` (`chat` | `whisper` | `all`), `q`, `filtered=1` and `user` (username or wallet) and returns `total`, `facets` (rooms, senders), `people` and `roomNames` alongside the page. `GET /api/admin/chat/message` returns `context` lines. Both read from a cached incremental index of the event log instead of re-scanning day files.
