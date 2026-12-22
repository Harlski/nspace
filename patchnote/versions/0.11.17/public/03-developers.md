# Public patch notes — developers (`0.11.17`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- `GET /api/rooms/:id/preview` now returns a trimmed layout plus `previewWindow` (48-tile cap), with gzip and `ETag` revalidation. Default obstacle fields are omitted.
- `roomCatalogPreview.ts` reuses one WebGL renderer and keeps still images of recently viewed rooms.
- **Room minimap:** `client/src/ui/pixelMinimap.ts` is now `roomMinimap.ts` and covers every room that passes `roomHasMinimap()` (not `canvas`, the Wilds, or soccer). It draws from `Game.collectMinimapTiles()` and redraws when `Game.getMinimapRevision()` changes. No server or protocol change.
