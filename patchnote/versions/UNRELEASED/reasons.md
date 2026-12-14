# Reasons — UNRELEASED (patch-notes version)

**Patch-notes version:** `UNRELEASED` (working bucket). Before merging to `main`, run `npm run prepare-merge` so this folder is frozen under a semver that matches [package.json](../../../package.json) (see [patchnote/README.md](../../README.md)).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Chunk loading in large rooms now costs what the chunk holds, not what the room holds: joins and chunk crossings stop scanning every placed block.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Chunk-local block and floor work.** `placedObjects` is now a `PlacedObjectMap` (`client/src/game/placedObjectMap.ts`): a `Map` that keeps block keys per 32×32 chunk, teleporter keys per floor tile, and sale-display keys up to date on every set / delete / clear. It replaces `placedObjectKeysByChunk` and `rebuildPlacedObjectChunkIndex`, which rebuilt the whole index after every obstacles delta.
- **Floor portal glow** (`upsertWalkableFloorMeshAtKey`) looks up teleporters on the tile instead of scanning every placed block for every floor tile. This was the main cost of joining a large painted room: about 1,024 floor tiles per chunk × every block held.
- **Plain-cube instancing** (`syncPlainCubeInstancedMeshes`) rebuilds only the chunks a change touches, however many keys arrive (chunk loads used to fall back to a whole-room rebuild above 512 keys or 16 chunks). It reads those chunks through the index and marks the whole-room signature stale instead of recomputing and sorting it on every 48-block build batch.
- **Teleporter markers and sale-display feet** iterate only teleporter / sale-display blocks after each batch.
- **Floor chunk loads** no longer call `applyFloorTileQuadScale` (new tile meshes are created at the current quad size), which rebuilt every floor batch a second time. Per-chunk floor visuals still drop chunks that are no longer resident.
- **Per-tile stack lookups** (`hasAnyBlockAtTile`, `nextOpenLevelAt`, `topBlockAtTile`, teleporter placement) are three direct lookups (levels 0–2) instead of a prefix scan of every placed block; build-range hints call these for every tile in the radius.
- **Welcome interest** (`DEFAULT_INTEREST_HALF_TILES`) matches the non-admin view cap (~27.5 tiles) instead of 64, so the welcome payload and its floor materialization cover what can be on screen (about 16–25 chunks instead of 49). Admins and stream observers widen it with `setViewInterest` on their first frame.
- Tests: `client/src/game/placedObjectMap.test.ts`; `client/src/game/meshResidency.game.test.ts` adds a large chunk-load delta and per-tile stack-level checks.

### Server

- **Per-chunk room indexes.** Placed blocks, extra floor, and base floor colors are stored in `ChunkIndexedMap` (`server/src/chunkIndexedMap.ts`), created in `rooms.ts` and `worldPersistence.ts`. `sendInterestChunkLoad` / `sendInterestChunkUnload` and the welcome lists read only the chunks they send. Previously each chunk crossing built an obstacle record for every block in the room (`obstaclesToList`) and then filtered, per player.
- `obstaclesToList` now shares `obstacleTileFromEntry` with the chunk path. Removed-floor and no-walk sets filter on the key before building any tile objects.
- `DEFAULT_INTEREST_HALF_TILES` equals `NON_ADMIN_MAX_INTEREST_HALF_TILES` (see Client).
- Tests: `server/test/chunkIndexedMap.test.ts`.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
