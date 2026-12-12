# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- Public Directory portal chrome is client-only. `directoryRoomNameVisible` uses floor distance (XZ), inclusive of 3 tiles. `directoryIdenticonWorldSize` maps a 40px target through the ortho scale, then clamps to 0.78 of the pillar width.
- [FIX] Public Rooms uses `HUB_MAX_ZOOM_FRUSTUM` (22.9) and skips the large-room orthographic fit, so hall length does not raise the max or shift the projection.
