# Public patch notes — developers (`0.11.4`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- **Build hotbar** (`client/src/ui/hud.ts`, `client/src/style.css` “Build hotbar (bhb)”): the bottom dock's wrappers are now `bhb-*` (bar, tools, options popover, category menu, selection pill); inner tool cards and `tile-inspector` params are unchanged. Category ids stay `terrain | buildings | props | prefab` (labels Blocks / Interactive / Display / Prefabs; Billboard and Sale Display moved to Display).
- New `Hud` methods: `selectBuildDockSlot(n)`, `selectBuildDockMenuEntry(n)`, `toggleBuildOptions()`, `dismissBuildTransient()`, `setBuildSelectionAnchor(pt)`. `main.ts` maps `1`–`9` / `Shift+1`–`6` / `Tab`, anchors the selection toolbar each frame, and adds Alt-click style copy (`copyBlockStyleFromTile`).
- Rotate / delete / walk-through no longer depend on the Objects/Room picker being visible (they were hidden in rooms that allow only one of the two scopes).
- `welcome.allowNoWalkFloorPaint` (server `canPaintNoWalkFloorInRoom`) and `Hud.setRoomBuildPerms({ noWalk, joinSpawn, roomSettings })`: the build hotbar hides categories and floor tools the player can't use instead of listing them as locked.
- Signposts render client-side as a post + board model (`Game.makeSignpostModelGroup`); the stored obstacle is still a passable half block, so no data change. The signpost compose dialog is now `.signpost-compose` (feedback still uses `.signpost-overlay`).
- Sign reading: the top-bar `signboard-tooltip` became a world-anchored `.sign-bubble` (`Hud.getSignBubbleTile` / `setSignBubbleAnchor`, driven per frame from `main.ts`); signpost models drop the hint sprite for a board glow + foot ring. Prefab library restyled (`.prefab-lib`, size filter as chips over the hidden `<select>`).
- Signpost models live in `client/src/game/signpostModel.ts` (`buildSignpostModel`, `signpostVariantForId`): three rough variants chosen by an FNV-1a hash of `signboardId`; previews and thumbnails use the `pair` variant.
