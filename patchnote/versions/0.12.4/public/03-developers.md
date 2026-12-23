# Public patch notes — developers (`0.12.4`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [PERF] `queueBillboardDwellMs` replaces `recordBillboardDwellMs`, and `flushPendingProgress` replaces `flushWalkedTiles`. Progress from the game tick should go through this queue instead of writing to SQLite on every tick.
- [PERF] `GET /api/achievements/me` runs about a third of the queries it did. The response is unchanged.
- New `client/src/game/groundEdges.ts` draws the sides of the ground. Code that changes `Game.walkableFloorTiles` must call `groundEdges.touch(key)`, or `reset()` when it clears the map.
