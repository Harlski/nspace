# Public patch notes — developers (`0.18.8`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `client/src/util/fingers.ts` keeps the fingers on everything that two of them zoom: the world, the World map, the map of the gold room and the session replay. It does not rely on `pointerup` or `pointercancel` to arrive.
- `client/play.html` has `touch-action: pan-x pan-y`.
