# Reasons — 0.11.18 (patch-notes version)

**Patch-notes version:** `0.11.18` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Placed blocks of every solid shape are drawn in batches, so frame time barely rises when zooming out.

---

## By area

### Repo / docs

- `docs/tile.md` describes how placed blocks are batched.

### Client

- Placed ramps, hexes, pyramids, spheres and rotated cubes now share `InstancedMesh` batches with plain cubes (`placedBlockInstancing.ts`), and block colour moved from the material to the instance colour. Before, each of those blocks was its own mesh, geometry, material and draw call, so frame time in the Commons rose with every extra block zoomed into view. Zoomed out over a dense area, draw calls drop from about 1,377 to 166.
- Block batches now release their GPU instance buffers when rebuilt or unloaded.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
