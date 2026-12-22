# Reasons — 0.11.21 (patch-notes version)

**Patch-notes version:** `0.11.21` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Zoomed far out, the floor, blocks and signposts are drawn in map-wide batches instead of one set per chunk.

---

## By area

### Repo / docs

- `docs/tile.md` describes the far zoom-out batches.

### Client

- Above a view height of 60 tiles (back off below 50), `Game.syncOverviewBatches` hides the per-chunk floor, block and signpost meshes and draws one merged `InstancedMesh` per geometry and material (`overviewBatches.ts`). Chunk batches exist to skip off-screen chunks; with the whole map on screen they only added draw calls. In a Commons-sized test map at full zoom-out, draw calls drop from about 2,413 to 282.
- Signposts are baked into one mesh per sign with geometry shared per shape (`signpostModel.ts`), where each used to be a dozen or so meshes.
- The merged batches pause during the room-entry animation, which moves the per-chunk meshes themselves.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
