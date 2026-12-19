# Public patch notes — developers (`UNRELEASED`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

_(Draft — not published.)_

- **Client floor (all rooms):** walkable floor tiles are plain records (`WalkableFloorTile`), not a hidden `THREE.Mesh` with its own `MeshStandardMaterial` per tile. Floor batches share one solid and one portal material, and are disposed with `InstancedMesh.dispose()`.
- **Spatial rooms (Pixel):** the unified floor batch keeps spare capacity and is patched in place (swap-remove for tiles that leave, append for tiles that enter, recolor for paints) instead of being rebuilt on every chunk crossing. Floor tiles exist only for mesh-resident chunks; server chunk loads and paints outside them stay as data until the chunk enters.
- **Pixel minimap:** [client/src/ui/pixelMinimap.ts](../../../../client/src/ui/pixelMinimap.ts) (2D canvas; `/pixels.png` polled every 30 s with a conditional request, plus live `baseFloorColorDelta.add`). New `Game.getGroundViewFootprint()`.
- **Server:** `getPixelBoardPngCached()` throttles re-encodes (`PIXEL_BOARD_PNG_MIN_RENDER_INTERVAL_MS`).
