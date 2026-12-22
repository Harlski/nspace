# Public patch notes — developers (`0.11.20`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- The isometric camera backs off as the orthographic view grows, and the mesh residency rect covers the ground the tilted view shows (`client/src/game/isoCameraReach.ts`). No API or WebSocket changes.
