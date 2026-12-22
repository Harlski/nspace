# Public patch notes — developers (`0.11.18`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- Solid placed blocks of every shape are drawn from shared `InstancedMesh` batches (`client/src/game/placedBlockInstancing.ts`), with colour stored per instance. No API or WebSocket changes.
