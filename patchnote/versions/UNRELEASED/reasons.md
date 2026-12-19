# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

_Add a one-line roll-up here when the buffer gets long._

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Pixel floor performance** ([client/src/game/Game.ts](../../../client/src/game/Game.ts)). Measured with the real `Game` (WebGL mocked), Pixel, ~31k painted tiles, camera walked across ~18 chunk crossings: **~750–1030 ms → ~140 ms**; 100 paints outside the view **~95 ms → ~1 ms**. Causes found:
  - Every live floor tile allocated a hidden `THREE.Mesh` + `MeshStandardMaterial` used only as a data holder (~40% of chunk-crossing time). Now a plain `WalkableFloorTile` record.
  - In spatial rooms the single floor `InstancedMesh` was disposed and rebuilt from every live tile on every chunk crossing and on every paint whose tile was not already in the batch (any paint outside the view). Now patched in place with spare capacity (`patchWalkableFloorSolidBatch`); full rebuild only on overflow, portal tiles, or quad-size changes.
  - Server chunk loads (`baseFloorColorDelta.loadChunks`, which include an off-screen padding ring) and off-screen paints created floor tiles for non-resident chunks, which the next residency pass deleted again: two rebuilds per crossing. `syncWalkableFloorChunkKeys` / `syncWalkableFloorTiles` now only touch resident chunks.
  - Each rebuild created a new floor material and disposed the old one, which frees the compiled shader program when nothing else uses it, so the next frame recompiled. Floor materials are now shared and kept.
  - Rebuilt batches only disposed the material, not `InstancedMesh` instance buffers; now `mesh.dispose()`.
  - Test: [client/src/game/pixelFloorBatch.game.test.ts](../../../client/src/game/pixelFloorBatch.game.test.ts).
- **Pixel minimap** ([client/src/ui/pixelMinimap.ts](../../../client/src/ui/pixelMinimap.ts), [client/src/main.ts](../../../client/src/main.ts), [client/src/style.css](../../../client/src/style.css)): whole board from `/pixels.png` (30 s conditional poll while visible, seeded with the implicit checkerboard), live paints from `baseFloorColorDelta.add` (`remove` there means a chunk left view, so it is ignored), camera footprint via `Game.getGroundViewFootprint()`, click to toggle a 125-tile zoom, **Map** to collapse; both choices kept in `localStorage`. Hidden outside Pixel and in stream cinema.

### Server

- [server/src/pixelBoardImage.ts](../../../server/src/pixelBoardImage.ts): `/pixels.png` re-encode (1000×1000 `pngjs`, ~108 ms synchronous) throttled to once per 10 s after changes; stale image (and its ETag) served in between. Test: [server/test/pixelBoardImage.test.ts](../../../server/test/pixelBoardImage.test.ts).

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
