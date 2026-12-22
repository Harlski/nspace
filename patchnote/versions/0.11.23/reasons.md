# Reasons — 0.11.23 (patch-notes version)

**Patch-notes version:** `0.11.23` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Players can own 10 rooms of up to 100×100 tiles, with a new create-room screen that previews the floor.

---

## By area

### Repo / docs

- `docs/features-checklist.md` covers the create-room form and the new limits.

### Client

- The create-room form accepts sides of 5 to 100 tiles (`ROOM_SIDE_MIN_TILES` / `ROOM_SIDE_MAX_TILES`). Profiles list up to 10 rooms.
- Player rooms wider than 40 tiles keep the fixed player zoom instead of fitting the whole room on screen, which showed missing floor (`roomNeedsFrustumFit`).
- The create-room form is now its own module (`roomCreateForm.ts`, `roomCreatePreview.ts`) with a live floor preview. The public checkbox, which could never be ticked, is replaced by a note about the 50-build rule.

### Server

- `placeExtraFloor` was refused outright in player rooms. It is now allowed while the room, added floor included, stays within 100 tiles per side (`playerRoomCanGrowTo`, mirrored in the client). Admin room thumbnails include the added floor.
- The room-limit message no longer names the server setting.
- `MAX_OWNED_ROOMS_PER_PLAYER` defaults to **10** (was 3). Player and official rooms can be up to **100×100** (was 30×30).
- Chunk streaming now starts above 10,000 tiles instead of at 10,000, so a 100×100 room behaves like every smaller player room. Pixel (500×500) still streams.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
