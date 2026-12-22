# Public patch notes — developers (`0.11.21`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- Far zoom-out draws map-wide merged batches in place of the per-chunk ones (`client/src/game/overviewBatches.ts`). Each signpost is now one mesh with shared geometry. No API or WebSocket changes.
