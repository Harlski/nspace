# Public patch notes — developers (`0.9.5`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- Public Directory portal chrome is client-only. `directoryRoomNameVisible` uses floor distance (XZ), inclusive of 3 tiles. `directoryIdenticonWorldSize` maps a 40px target through the ortho scale, then clamps to 0.78 of the pillar width.
- [FIX] Public Rooms uses `HUB_MAX_ZOOM_FRUSTUM` (22.9) and skips the large-room orthographic fit, so hall length does not raise the max or shift the projection.
- [NEW] Public Rooms pins its top five listings to `DIRECTORY_PODIUM_SLOTS` for 30 minutes (`targetRoomOccupied` marks a real crowd so the pillar can glow gold). Saved tiles in front of the back hall are not reused. The podium floor is `DIRECTORY_PODIUM_FLOOR_RGB` via `baseFloorColorDelta`. The back hall still rebinds on the shorter occupancy sync.
- [NEW] Integration Events: signed `POST /api/integrations/v1/events` with `NSPACE_INTEGRATION_KEYS` (HMAC over timestamp, method, path and body hash; idempotency key). First type `banner` pushes WebSocket `headerAnnouncement` and lists running ones in `GET /api/header-marquee` `announcements`. See `docs/integrations.md`.
