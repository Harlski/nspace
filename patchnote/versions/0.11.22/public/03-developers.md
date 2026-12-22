# Public patch notes — developers (`0.11.22`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- WS: `setVoxelText` is gone. Use `placeVoxelText {ref, fields}`, `updateVoxelText {ref, id, fields}` and `removeVoxelText {ref, id}`; the sender gets `voxelTextResult`, the room gets `voxelTextDelta`. `welcome` adds `managesVoxelText` and `voxelTextOwnLimit`.
- New modules: `client/src/voxelText/` (editor, panel, store, single-draw-call layer) and `server/src/voxelTextActions.ts` / `voxelTextSpec.ts`.
- The world pointer can be handed to a tool through `Game.setCanvasPointerTool`.
