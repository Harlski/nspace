# Reasons — 0.12.2 (patch-notes version)

**Patch-notes version:** `0.12.2` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Rooms on land become one-time copies that can be turned and undone, and prefabs turn their ramps too.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Land:** Build > My rooms places a copy of one of your rooms (`placement.ts` `aimRoom`, `roomModel.ts` merges the preview into one mesh, `Game.makeRoomModel` / `hideBlocksIn`). Buying land no longer offers a room, and the room menu, Edit room and Remove room are gone.
- **Prefabs:** the preview turns ramps and standing slabs too, and the rotate buttons and R now turn a prefab the way their arrows point (they were swapped).
- **Land:** rotate a room while placing it (arrows or R), and an Undo button for 20 seconds after.

### Server

- **Land:** rooms on land are one-time copies instead of live views: `mirror.ts` became `roomCopy.ts`, `landLink` / `landUnlink` became `landPreviewRoom` / `landPlaceRoom`, and `land_links` is no longer read. Rooms that were shown live stay as ordinary blocks their owner can edit.
- **Prefabs:** turning a prefab turned the tiles but not the blocks on them, so ramps and standing slabs pointed the wrong way. `rotateObstacleProps` (`designSnapshot.ts`) now turns them too. Prefabs placed earlier are not changed.
- **Land:** `landPlaceRoom` takes `yaw`, and `landUndoRoom` puts back what the last placed room replaced, for 20 seconds.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
