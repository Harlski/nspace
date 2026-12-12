# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Public Rooms shows a portal name only when the viewer is close, and uses the Hub zoom cap with a centered camera.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- Public Directory teleporters keep the owner identicon as its own sprite in the top center of the pillar. World size is `directoryIdenticonWorldSize` (40px screen target, capped at 0.78 of `TERRAIN_TILE_DOOR_MARKER_SIZE`). A small dip keeps the hover inside the pillar.
- The room-name pill no longer reserves an identicon slot. The name and the occupancy chip are `visible` only while `directoryRoomNameVisible` is true (viewer within 3 tiles on XZ). `updateDirectoryPortalChrome` runs from the frame loop and from label layout.
- Public Rooms (`directory`) uses `HUB_MAX_ZOOM_FRUSTUM` (22.9) for both the room zoom and the frustum cap. `roomNeedsFrustumFit` stays off there, so a long hall does not shift the orthographic window to include every corner.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
