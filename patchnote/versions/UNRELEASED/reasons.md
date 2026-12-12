# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Public Rooms shows a portal name only when the viewer is close, uses the Hub zoom cap with a centered camera, and puts the top five likes on a gold floor podium. Saved tiles in front of that podium are left empty.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- Public Directory teleporters keep the owner identicon as its own sprite in the top center of the pillar. World size is `directoryIdenticonWorldSize` (40px screen target, capped at 0.78 of `TERRAIN_TILE_DOOR_MARKER_SIZE`). A small dip keeps the hover inside the pillar.
- The room-name pill no longer reserves an identicon slot. The name and the occupancy chip are `visible` only while `directoryRoomNameVisible` is true (viewer within 3 tiles on XZ). `updateDirectoryPortalChrome` runs from the frame loop and from label layout.
- Public Rooms (`directory`) uses `HUB_MAX_ZOOM_FRUSTUM` (22.9) for both the room zoom and the frustum cap. `roomNeedsFrustumFit` stays off there, so a long hall does not shift the orthographic window to include every corner.

### Server

- Public Directory podium: `nextDirectoryPodium` keeps the top five room ids for 30 minutes (`DIRECTORY_PODIUM_REFRESH_MS`) and refills a seat immediately when a room leaves the public list. `reconcilePublicDirectory` places that order on `DIRECTORY_PODIUM_SLOTS` and keeps admin-moved tiles behind the podium. Saved tiles with `z` in front of the back hall are ignored, so a previously saved row grid cannot sit in the gaps around the five. The hall bounds always cover `directoryPodiumFloorTiles`, and `syncDirectoryPodiumFloor` paints those tiles `DIRECTORY_PODIUM_FLOOR_RGB` (removed base tiles stay removed). `targetRoomOccupied` is true only for a real occupant, so the client can glow that pillar gold without treating the dev preview count as a crowd.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
