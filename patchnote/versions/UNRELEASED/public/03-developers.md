# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_

- **Chunk-local loading.** Client `placedObjects` and server room block / floor maps keep per-32×32-chunk indexes, so chunk loads, chunk crossings, floor portal glow, plain-cube instancing, and per-tile stack lookups no longer scan the whole room. The welcome view interest defaults to the non-admin cap (~27.5 tiles) instead of 64. No wire-format changes.
