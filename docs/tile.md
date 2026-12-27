# Tile design specification

Guidelines for designing floor tiles (2D textures or 3D meshes) so they align with the current **orthographic, dimetric-style** camera and grid in nspace.

## World & grid

- **Units:** One tile occupies **1×1 world unit** on the **XZ** plane. **Y is up.**
- **Centers:** Each tile’s center is at integer world coordinates `(x, z)` (e.g. tile column 3, row −2 → center `(3, 0, -2)`).
- **Grid bounds:** Tiles are valid within roughly **−250…249** on both axes (must stay consistent with server/path rules).

## Camera (what the player sees)

- **Projection:** Orthographic — no perspective distortion; parallel world lines stay parallel on screen.
- **Framing:** Vertical extent is controlled by an orthographic **half-height** in world units (default from `VIEW_FRUSTUM_SIZE`, typically **6**, clamped by min/max zoom; players can zoom). Viewport aspect follows the game’s **16∶9** letterboxed layout.
- **View direction:** The camera sits offset by **(18, 18, 18)** from the look-at point on the ground and aims at that target — a **symmetric view from above +X and +Z**.
- **Screen shape of a tile:** A **world-axis-aligned square** on the floor projects to a **rhombus** on screen (equal foreshortening along world X and Z), similar to a **dimetric / pseudo-isometric** floor.

**Seams:** Neighbor continuity must hold along **world +X / −X** and **world +Z / −Z**, not along screen pixel axes.

## Current client meshes (reference sizes)

Use these to match existing floor, highlight, and blocks:

| Element            | Approximate size / placement                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Walkable floor     | Instanced horizontal top quads, default **1.01×1.01** footprint (admin-tunable **tile quad scale**), centered on `(tileX, 0.01, tileZ)` — lit **`MeshStandardMaterial`** matching placed blocks; overlap hides subpixel void gaps |
| Ground sides       | One quad per tile side with no floor next to it, **0.5** deep from the floor's top (`GROUND_DEPTH`), in the tile's colour and darker towards the bottom; one batch per room, not clickable |
| Selection highlight| **0.92 × 0.92** at **y ≈ 0.02–0.03**                                                                                      |
| Block (box)        | Footprint **`BLOCK_SIZE` (0.82)**, centered on tile; height = full / half / quarter of that                                 |
| Block (hex)        | Hex prism with radius **≈ 0.47**, same xz center, **y = h/2**                                                              |

**Instancing:** solid blocks (cube, ramp, hex, pyramid, sphere) are drawn from `InstancedMesh` batches keyed by chunk, stack layer, height and shape; orientation and radius scale live in the instance matrix and colour in the instance colour, so many colours do not add draw calls. Blocks with their own state (see-through, gates, signs, mineables, unlock pads, Sale Display feet) keep one mesh each. See `client/src/game/placedBlockInstancing.ts`.

**Far zoom-out:** once the view is about 60 tiles tall, almost every chunk is on screen, so the per-chunk floor and block batches and the signposts are drawn as map-wide merged batches instead. The per-chunk meshes stay in the scene, hidden, and remain the source for picking, chunk loading and edits; code that skips hidden meshes in a pick must ask `OverviewBatches.replaces` first. The pulsing ring at a signpost's foot is not drawn at that distance. See `client/src/game/overviewBatches.ts`.

**Textured floors:** not in the default client today (planes are solid colors). If you add textures or custom floor meshes, follow [brainstorm/tile-artist-guide.md](brainstorm/tile-artist-guide.md).

## Code pointers (client)

- Grid and snapping: `client/src/game/grid.ts`
- Tile size / camera frustum constants: `client/src/game/constants.ts`
- Floor planes, camera offset: `client/src/game/Game.ts` (`walkableFloorMeshes`, `cameraOffset`)
- Ground sides: `client/src/game/groundEdges.ts`
- Block sizes and batching: `client/src/game/placedBlockInstancing.ts` (`BLOCK_SIZE`)
