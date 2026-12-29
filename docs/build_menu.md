# Build menu (build hotbar)

Reference for the **in-game build palette** shown along the bottom of the screen when **Build** is on (objects or room edit). Use the names below when describing UI changes so they map cleanly to code and CSS.

## Build hotbar (current layout)

Build mode shows a single compact **hotbar**: centered at the bottom on desktop and tablets, edge to edge on phones (all share the same elements). Wrapper classes are `bhb-*` ([`client/src/style.css`](../client/src/style.css), “Build hotbar (bhb)”); inner controls keep the `hud-build-bottom-dock__*` / `tile-inspector__*` names documented further below.

```
            ┌─ .bhb-options (popover, on demand) ─┐   ┌─ .bhb-pill (selection toolbar) ─┐
            │  .bhb-context: header, params,      │   │ ↺ ↻ ◌ 🗑 ✕  (anchored above the  │
            │  color (one selector everywhere)    │   │ selected object; above the bar   │
            └─────────────────────────────────────┘   │ while placing rotatable blocks)  │
┌─ .bhb-bar ─────────────────────────────────────────────────────────────────────────┐
│ [▦ Blocks ▴] │ [1][2][3][4][5] (tool slots) │ [recent][recent] │ [↶] (●) [⚙]        │
└────────────────────────────────────────────────────────────────────────────────────┘
```

| Reference ID | Element | Role |
|---|---|---|
| `bhb-bar` | `.bhb-bar` (`buildBottomDockPanel`) | The hotbar strip; height drives `--hud-build-dock-height` |
| `bhb-cat` / `bhb-menu` | `.bhb-cat`, `.bhb-menu` | Category switcher: **Objects** (Blocks, Interactive, Display, Prefabs) and **Room** (Floor, Room settings). Entries the player can't use in this room are **not shown** (Objects need `allowPlaceBlocks`, Floor needs `allowExtraFloor`, Room settings needs background-hue or deployables rights). With one entry left the switcher becomes a plain label. The menu is never higher than the room above the bar (`setBhbCatMenuOpen`); on a phone held sideways Objects and Room stand side by side |
| `bhb-tools` | `.bhb-tools` (`buildBottomDockTools`) | Icon slots (tool cards restyled); number badge = hotkey. Slots stay on **one row and never scroll**; prefabs that do not fit are left out, from the end (never the chosen one), and are all in the **Library** (`fitBuildBar`) |
| `bhb-recent` | `.bhb-recent` | Up to two recently used tools/shapes from other categories, under a **Recent** caption (no caption on phones). They are the first to go when the row has no room for them. Picking one keeps the current category open (`bhbPinnedCategory`); the recent slot shows as active |
| `bhb-undo` | `.bhb-undo` | Takes back the last building step ([build.md](build.md)). Only there while undo is switched on; hidden on Floor, in Room settings and with the Text tool. With nothing to take back it is invisible but keeps its place (`bhb-undo--idle`), so that the buttons beside it never move |
| `bhb-color` | `.bhb-color` | Current block or floor color; opens options |
| `bhb-more` / `bhb-options` | `.bhb-more`, `.bhb-options` | Options popover holding `.bhb-context` (the former context column). Closes when you click the world; stays open for **Room settings** and **prefab capture** |
| `bhb-pill` | `.bhb-pill` | **Build on top** (touch only: puts the current tool on the selected block and selects the new one; with a mouse, clicking the top of a block builds there), rotate, **Move** (key **M**; not shown for a locked block unless you are an admin), walk-through, gate permissions, delete, prefab Place/Cancel, admin Gold, Deselect. While moving, touch shows the ghost under the finger and moves on release; tapping a block, or Esc / M, cancels. Anchored via `hud.setBuildSelectionAnchor` (main loop, `game.getTileViewportPosition`) |
| `hud-prefab-replaces` | `.hud-prefab-replaces` | Tag above a prefab ghost: "Replaces 6 blocks". Each of those blocks has a red cage with a cross on top ([prefabReplaceMarks.ts](../client/src/game/prefabReplaceMarks.ts)). Not shown when the prefab can't be placed there, or puts the same plain block back |
| `bhb-satellite` | `.bhb-satellite` | Live GL preview; shown only for **Prefabs** |

**Categories** (`BUILD_DOCK_CATEGORY_LABEL` in `hud.ts`; internal ids unchanged): Blocks = `terrain` (Cube, Hex, Pyramid, Sphere, Ramp) · Interactive = `buildings` (Teleporter, Gate, Dice, Unlock Pad, Attention Marker) · Display = `props` (Signpost, Text, Billboard, Sale Display, Patrons board, seasonal Ball) · Prefabs = `prefab` (**+** Create and **Library** are always offered; Library shows an empty state until prefabs exist). Admin-only tools are unchanged.

**Floor tools** (Floor tab): Floor paint always; **No-walk** only when `welcome.allowNoWalkFloorPaint` (same ACL as `setNoWalkFloor`); **Spawn** only when the player may set Join Spawn. Hidden tools are left out of the strip, not shown disabled. `main.ts` `syncHudRoomBuildPerms` → `hud.setRoomBuildPerms({ noWalk, joinSpawn, roomSettings })`.

**Signpost:** drawn client-side as a rough wooden sign, one of three variants (pointed plank pair, notched marker with stones, thick slab) picked from a hash of the signboard id so every player sees the same one ([`client/src/game/signpostModel.ts`](../client/src/game/signpostModel.ts), used by `Game.makeSignpostModelGroup`); the post stands behind the planks. The server still stores a passable half block. The hover ghost and slot icon use the same look; color and options are hidden for this tool. Text is entered in the **New signpost** card (`.signpost-compose`), a compact top-anchored card on desktop and mobile.

**Dice:** a white die, the same for everyone; color and options are hidden for this tool, and a placed die can only be moved or deleted. Model and tumble are in [`client/src/dice/die.ts`](../client/src/dice/die.ts); the server stores a passable block with a `die` prop and decides every roll ([`server/src/dice/`](../server/src/dice/index.ts)). While a result stands, [`client/src/dice/signs.ts`](../client/src/dice/signs.ts) shows it above the die.

**Reading signs:** placed signposts have no floating note icon; the board breathes a warm glow and a soft ring pulses at the post's foot (`updateSignpostHintSprites`, `userData.signpostGlowMat` / `signpostGlowRing`), both brighter on hover. Hovering (mouse) or tapping (touch) shows a speech bubble just above the sign (`.sign-bubble`, positioned each frame by `main.ts` `syncSignBubbleAnchor` → `hud.setSignBubbleAnchor`). On touch the bubble has **Open** for the full sign card (author, edit); the world context menu's **Read sign** still opens it too.

**Phones and narrow windows:** the hotbar takes the place of the Bottom Bar, edge to edge and in the same look.

- **Phone held sideways:** everything is in **one row**.
- **≤ 540px wide (phone held upright):** always **two rows**: slots and recents above; category, Experience, color, options and close below. The height stays the same in every category.
- **When a row is too wide**, `fitBuildBar` (`hud.ts`) measures it and drops things in this order: the word **Experience** (its icon stays), the recent slots, prefabs from the end, the word of the category. It measures again when the category, the recent slots, the color button or the width of the bar change. The number of rows comes from `--bhb-rows` in the CSS.
- **Prefabs** that are left out are in the **Library** beside them; the chosen one always shows.
- The admin button is hidden while building where it would cover the hotbar.

**Text** (tool `voxel-text`, [`client/src/voxelText/`](../client/src/voxelText/)): replaces the old admin-overlay voxel tab. `editor.ts` runs the tool (ghost, click to place, drag, room entry), `panel.ts` draws the panel (`.vtext`) and the toolbar above the selected text (`.vtext-bar`), `store.ts` applies edits at once and rolls back if the server refuses, `layer.ts` draws all texts of a room in **one draw call** with motion in the shader. Panel options are split over four tabs (**Color / Size / Motion / Place**) so that nothing in them scrolls; only the **In this room** list does. On phones **Style** / **Words** switches between the options and the text box, and **Place** puts the text on the nearest free spot in view.

*Moving:* X / Y / Z sliders (`.vtext__axis`) move the text relative to where it is; the handle springs back to the middle, and the arrow at each end takes one small step (hold to repeat). The right end always moves the text right (or up) on screen, whatever way the camera is turned, and bars in the same colors show the axes in the room. On large screens the sliders sit above the tabs whenever a text is selected, whichever tab is open; low windows drop the symbol row for them. On phones a selected text shows only the **move bar** (`.vtext--moving`): the sliders and one row of buttons, with the build bar hidden (`.hud--voxel-text-moving`) so the room stays in view. One finger dragged anywhere in the room moves the selected text; a tap beside it deselects.

 While a text is selected or about to be placed, the **tile below its middle is lit** (white frame, amber fill; red where it can't go), on top of whatever block is there, with a line down to it. It shows faintly through blocks that cover it (`gizmo.ts`, `Game.surfaceYBelow`).

*Placement* is free: text is not an obstacle, takes no tile and does not affect walking.

*Keys:* **Shift+Enter** new line · **R** / **Shift+R** rotate · arrows nudge · **PageUp / PageDown** height · **Ctrl+D** duplicate · **D** / **Delete** delete · **Ctrl+Z** undo · **Esc** deselects.

**Prefab library** (`prefabDockPicker.ts`, `.prefab-lib`): a window like any other: **All / Mine** and size chips, tiles in pages with an amber selected state, and how many are in the build bar.

**Keys (build or floor mode):** `1`–`9` pick a hotbar slot · `Shift+1`–`6` pick a category menu entry · `Tab` toggles options (for someone who already moves through the buttons with `Tab`, it moves on) · `Esc` closes the menu/options, then deselects, then leaves build · `Alt`+click a plain block copies its shape, size, rotation and color into the next placement · `Ctrl+Z` (`Cmd+Z` on a Mac) takes back the last building step, if undo is switched on; text fields and the Text tool keep their own.

**Fade while working:** dragging, painting, panning or zooming on the world canvas adds `.hud--bhb-working` (hotbar + toolbar at low opacity until the pointer is released).

The sections below describe the inner controls (tool cards, context params, color pickers, popovers), which keep their names inside the hotbar. Layout notes about the old full-width dock (tab row, two-column context, portrait “spread” layout) are historical.

**Primary implementation:** [`client/src/ui/hud.ts`](../client/src/ui/hud.ts) (dock DOM, tool strip, placement context) and [`client/src/style.css`](../client/src/style.css) (`.hud-build-bottom-dock*`).

**Selection / edit wiring:** [`client/src/main.ts`](../client/src/main.ts) (`editingTile`, `game.setObstacleSelectHandler`, `hud.showObjectEditPanel`).

---

## When the menu appears

| Mode | How to enter | Dock behavior |
|------|----------------|---------------|
| **Walk** | Build off | Dock hidden |
| **Build → Objects** | Build on, scope **Objects** | Full dock: category tabs, tool strip, placement context |
| **Build → Room** | Build on, scope **Room** | **Floor** / **Room settings** tabs; Floor tool strip (**FLOOR** / **NO-WALK** / **SPAWN** cards) + floor context (color or Join Spawn actions); **Room settings** tab shows sky background in `build-dock-context` (**Changing** or **Own color** with the color selector) and (wallet rooms) deployables allow |

Toggle: the **Build** button (`.build-quick-control`) or `B`. It is the only Build button, shown only where you may build: in the Bottom Bar on desktop, with the round buttons above the Bottom Bar on phones. Guests who may build in a Play Space have it on phones, as there is no `B` key there. While building, the hotbar's **×** closes it. Scope: **Objects / Room** (`.hud-build-bottom-dock__edit-kind-select` on desktop; on coarse-pointer mobile, `#hud-build-edit-kind-trigger` opens a fixed overlay list `#hud-build-edit-kind-popover` instead of the native select sheet).

**Scope reset:** Closing build (dock **×**, or Build toggle off) or **opening build** again resets to **Objects** and the **Floor** room tab when the room allows both object and room editing (`resetBuildEditScopeToObjects` in `hud.ts`).

---

## Anatomy (top → bottom)

```
┌─ .hud-build-bottom-dock ─────────────────────────────────────────────┐
│ ┌─ .hud-build-bottom-dock__panel ──────────────────────────────────┐ │
│ │ ┌─ .hud-build-bottom-dock__tabs ───────────────────────────────┐ │ │
│ │ │ TERRAIN | PROPS | BUILDINGS    [Objects ▼]                   │ │ │
│ │ └──────────────────────────────────────────────────────────────┘ │ │
│ │ ┌─ .hud-build-bottom-dock__row--picker ────────────────────────┐ │ │
│ │ │ ┌─ tool strip ─────────┐ ┌─ placement context ─────────────┐ │ │ │
│ │ │ │ .hud-build-bottom-   │ │ .hud-build-bottom-dock__context│ │ │ │
│ │ │ │ dock__tools          │ │  ├─ context-mods (sliders…)    │ │ │ │
│ │ │ │  terrain shape cards │ │  └─ context-color (selector,  │ │ │ │
│ │ │ │  or building cards   │ │     Selected preview + [×])     │ │ │ │
│ │ │ └──────────────────────┘ └─────────────────────────────────┘ │ │ │
│ │ └──────────────────────────────────────────────────────────────┘ │ │
│ └──────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────┘
```

Floating **above** the dock (not inside the panel): **selection context card** and **Advanced** popover — see [Selection satellites](#selection-satellites).

---

## Component reference

Use **Reference ID** in feedback (e.g. “increase `build-dock-context-mods` scroll area”).

### Shell & layout

| Reference ID | CSS class / element | Role |
|--------------|---------------------|------|
| `build-dock` | `.hud-build-bottom-dock` | Root; `position: absolute` bottom band; sets `--hud-build-dock-height` for chat inset |
| `build-dock-panel` | `.hud-build-bottom-dock__panel` | Cream card; `max-height: var(--hud-build-dock-panel-max-height)` |
| `build-dock-panel-selection` | `.hud-build-bottom-dock__panel--selection` | Modifier while a map object is selected |
| `build-dock-deselect` | `.hud-build-bottom-dock__deselect` | White circle **×** on the **Selected** GL preview (top-right of thumbnail); clears selection (`onObjectSelectionDismiss`) |
| `build-dock-tabs` | `.hud-build-bottom-dock__tabs` | Tab row + edit-scope select |
| `build-dock-category-tabs` | `.hud-build-bottom-dock__category-tabs` | **Terrain / Props / Buildings / Prefab** (keys **1–4** while build menu open) |
| `build-dock-edit-scope` | `.hud-build-bottom-dock__edit-scope` | **Objects / Room** picker; **rotate** (ramps or plain **cube Y** via ↺ ↻ / **R**; **Rot X/Y/Z** steppers in context column) and **delete** (`nq-cross`, selected object) beside it |
| `build-dock-selection-delete` | `.hud-build-bottom-dock__rotate--delete` | Deletes the selected placed object (same as **D** on desktop) |
| `build-dock-picker-row` | `.hud-build-bottom-dock__row--picker` | Tool strip + context grid |
| `build-dock-max-height` | `--hud-build-dock-panel-max-height` | CSS variable on `.hud` (default `min(40vh, 164px)`) |

### Category tabs → tools

| Tab label | `BuildDockCategoryId` | Hotkey | Tools in strip |
|-----------|----------------------|--------|----------------|
| **Terrain** | `terrain` | `1` | Cube + shape variants (see below) |
| **Props** | `props` | `2` | Signpost |
| **Buildings** | `buildings` | `3` | Teleporter, Gate, Unlock Pad, Attention Marker, Billboard, Sale Display (billboard / unlock pad / attention marker / sale display may require admin; Sale Display also places in The Shaper without opening general Building) |
| **Prefab** | `prefab` | `4` | Prefab picker |

Constants: `BUILD_DOCK_CATEGORY_ORDER`, `BUILD_DOCK_TOOLS` in `hud.ts`. While the build dock is open (Objects scope), `1`–`4` call `selectBuildDockCategory` (also switches from Room scope to Objects when needed).

### Tool strip (placement list)

| Reference ID | CSS class | Role |
|--------------|-----------|------|
| `build-dock-tools` | `.hud-build-bottom-dock__tools` | Horizontal scroller of placement cards |
| `build-dock-tool-card` | `.hud-build-bottom-dock__tool-card` | One placement tool (Props/Buildings) |
| `build-dock-tool-card-active` | `.hud-build-bottom-dock__tool-card--active` | Current tool |
| `build-dock-terrain-shape-card` | `.hud-build-bottom-dock__terrain-shape-card` | Terrain tab: Cube, Hex, Pyramid, Sphere, Ramp |
| `build-dock-terrain-preview-host` | `.hud-build-bottom-dock__terrain-preview-host` | 3D preview slot when only “block” tool (legacy path; terrain uses shape cards) |

**Tool identity:** `data-tool` on building cards (`block` \| `signpost` \| `teleporter` \| `gate` \| `billboard`); `data-terrain-shape` on terrain cards.

**Hidden select (source of truth):** `#tile-inspector-tool` inside `#tile-inspector-placement` — dock cards sync this and fire `change` → `activateBuildTool()`.

### Placement context (right column)

| Reference ID | CSS class / element | Role |
|--------------|---------------------|------|
| `build-dock-context` | `.hud-build-bottom-dock__context` | White sub-panel beside tool strip |
| `build-dock-context-grid` | `.hud-build-bottom-dock__context-grid` | Mods column + color column |
| `build-dock-context-mods` | `.hud-build-bottom-dock__context-mods` | Placement controls (height, **hex thickness**, **sphere size**, pyramid base, gate direction, billboard view, **Unlock Pad** summary + Edit…); **Room settings** (`.hud-build-bottom-dock__room-settings`, room background, **Guest entry** spawner) when Room scope + **Room settings** tab |
| `build-dock-context-room-settings` | `.hud-build-bottom-dock__context--room-settings` | Modifier on context panel: room BG only, color column hidden |
| `build-dock-context-floor` | `.hud-build-bottom-dock__context--floor` | Modifier on context panel: **Floor** tab — color (mods column hidden) |
| `build-dock-context-color` | `.hud-build-bottom-dock__context-color` | Color selector |
| `build-dock-place-label` | `#hud-build-dock-place` | “Place: Cube/Hex/Pyramid…” (terrain shape) or tool name / “Edit: Room” |
| `build-dock-advanced-link` | `#hud-build-dock-advanced` | “More options…” → placement Advanced popover |
| `build-dock-billboard-view` | `.hud-build-bottom-dock__context-view` | Left / Mid / Right facing (billboard tool) |

**Placement inspector root:** `#tile-inspector-placement` (`.tile-inspector`) — reparented into `build-dock-context-mods`. Block params live in `.tile-inspector__section--dock-params` (`data-build-dock-param` on each row; visibility via [`buildDockContextParams.ts`](../client/src/ui/buildDockContextParams.ts)):

- Height: `#tile-inspector-height` (`data-build-dock-param="height"`)
- Thickness (hex): `#tile-inspector-hex-width-row` (`data-build-dock-param="hex-width"`, hex shape only)
- Size (sphere): `#tile-inspector-sphere-size-row` (`data-build-dock-param="sphere-size"`, sphere shape only)
- Base (pyramid): `#tile-inspector-pyramid-base-row` / `#tile-inspector-pyramid-base` (`data-build-dock-param="pyramid-base"`, pyramid shape only)
- Gate opening: `#build-block-bar-gate` (gate tool)
- Unlock Pad: `data-build-dock-param="unlock-pad-config"` summary + Edit → **Unlock Pad Settings** modal (`.unlock-pad-settings-modal`)
- Teleporter placeholder: `#build-block-bar-teleporter`

**Teleporter destination (build mode):** Pending teleporters show a **Set** pill on the selected tile (separate from **Enter**). Tapping **Set** or the dock **summary** opens the **Teleporter Destination Picker** ([teleporterDestPreview.ts](../client/src/ui/teleporterDestPreview.ts)): room `<select>` (switch maps), layout preview for any room including **this room**, tile click for the **Landing Hint**, and **Hub** confirmation without a tile pick. Backed by `GET /api/rooms/:id/layout` (session auth; editor must `canPlaceBlocksInRoom`; a deleted room only for admins). Pending tiles use a **dim portal pillar** instead of the orange hex slab. Warp still falls back to **Join Spawn** when the hint is illegal (see [docs/adr/0004-teleporter-landing-hint-with-join-spawn-fallback.md](adr/0004-teleporter-landing-hint-with-join-spawn-fallback.md)).

### Color

One selector for objects, selected tiles, floor and room background: `createColorField()` in [`colorField.ts`](../client/src/ui/colorField.ts), a square (pale to strong, light to dark) with a bar for the hue and the color code to type. See [ui-styling.md](ui-styling.md#choosing-a-color).

| Reference ID | Module / class | Role |
|--------------|----------------|------|
| `build-dock-placement-hue-row` | `.hud-mode-sidebar__shape-color-row--placement` | Color of the next object |
| `build-dock-floor-hue-row` | `.hud-mode-sidebar__shape-color-row--floor` | Color on the **Floor** tab (Room scope); tints **hover preview**; **left-click** places new tiles or **recolors** existing core/extra floor (`colorRgb` on `placeExtraFloor`), including tiles with blocks on top |
| `build-dock-floor-no-walk` | Floor tool card **NO-WALK** (WebGL thumb: floor + red-X cue) | Selects **No-Walk Floor** paint (LMB paint / RMB clear; shared Size `1×1` / `2×2`); cue while floor mode is open ([ADR 0011](adr/0011-no-walk-floor-layer.md)) |
| `build-dock-floor-spawn` | Floor tool card **SPAWN** (WebGL thumb: Join Spawn ring) | Sets **Join Spawn** by clicking a walkable tile; Floor context shows a short hint only (no Use room center in the dock — clear-to-center stays on guest-entry chrome where present); always shown, disabled when Join Spawn edit is not allowed (wallet rooms: owners/builders; **Tutorial Room** / staging: tutorial builders) |
| `build-dock-selection-hue-row` | `.hud-mode-sidebar__shape-color-row--selection` | Color of the selected tile |
| `hue-dock` | `.hud-mode-sidebar__hue-dock` | Stack under color column (room sky, guest entry, selection ring) |

Placement vs selection: only one hue row visible; see `syncHueDockVisibility()` in `hud.ts`.

### Placement Advanced popover

| Reference ID | Element | Role |
|--------------|---------|------|
| `build-bar-advanced` | `#build-block-bar-advanced` | Shape picker, ramp rotation, experimental claim |
| `build-bar` | `.build-block-bar` | Hidden host for inspector markup (off-dock); drives shared state |

---

## Selection satellites

When the player selects a placed object on the map, the dock stays visible for **changing placement tool**, but extra UI appears:

| Reference ID | Element | Role |
|--------------|---------|------|
| `object-context-card` | `#build-object-panel-context` (`.build-object-panel-context`) | Floating card: lock, gate ACL, teleporter form, billboard actions; **Height / Base** for blocks are in `build-dock-context-mods` |
| `object-advanced` | `#build-object-panel-advanced` | Shape / collision / lock for selected blocks |
| `object-panel-rail` | `.build-object-panel--rail` | Hidden anchor in sidebar mount (layout probe) |
| `tile-inspector-selection` | `#tile-inspector-selection` | Selection-only inspector fragment |

**Dismiss selection:**

- `build-dock-deselect` (dock × button)
- Inline × on context card (`.build-object-panel-context__dismiss`)
- `Escape` (walk/build exit path in `main.ts`)
- Picking a **different placement tool** in the strip (auto-dismiss via `activateBuildTool`)

**API:** `hud.onObjectSelectionDismiss`, `hud.isObjectSelectionActive()`, `hud.hideObjectEditPanel()`.

**Terrain shape cards** while selected update the **selected object’s shape** (same as Advanced shape picker); they do **not** dismiss selection.

---

## State flow (simplified)

```mermaid
flowchart LR
  subgraph dock [Bottom dock]
    Tabs[Category tabs]
    Tools[Tool strip]
    Context[Placement context]
    Hue[Color]
  end
  subgraph select [Selection]
    Card[Object context card]
    SelHue[Color of the selection]
  end
  MapClick[Click placed object] --> Card
  MapClick --> SelHue
  Deselect[Deselect ×] --> MapClick
  Tools -->|different tool| Deselect
  Tools --> Context
  Tabs --> Tools
```

---

## TypeScript hooks (for developers)

| Function / handler | File | Purpose |
|--------------------|------|---------|
| `selectBuildDockCategory(cat)` | `hud.ts` | Objects category tab (also keys **1–4** from `main.ts`) |
| `syncBuildBottomDockVisibility()` | `hud.ts` | Show/hide dock in build/floor |
| `syncBuildDockToolStrip()` | `hud.ts` | Rebuild tool cards + thumbnails |
| `syncBuildDockFromToolSelect()` | `hud.ts` | Sync labels, category highlight, strip |
| `syncBuildDockContextParams()` | `hud.ts` | Show/hide dock param rows; sync height/base when selection or placement changes |
| `buildDockContextParamVisible()` | `buildDockContextParams.ts` | Param row visibility rules (`height`, `pyramid-base`, `hex-width`) |
| `activateBuildTool(tool)` | `hud.ts` | Tool mode flags + dismiss selection if tool changes |
| `syncHueDockVisibility()` | `hud.ts` | Placement vs selection hue rows |
| `showObjectEditPanel(opts)` | `hud.ts` | Open selection UI |
| `onBuildToolSelect` | `main.ts` | Billboard preview sync |
| `onObjectSelectionDismiss` | `main.ts` | Clear `editingTile`, `clearSelectedBlock` |
| `game.setObstacleSelectHandler` | `main.ts` | Map pick → panel |

---

## How to describe improvements

1. **Pick a layer:** shell (`build-dock-panel`), list (`build-dock-tools`), context (`build-dock-context-mods`), color (`build-dock-placement-hue-row`), or selection (`object-context-card`).
2. **Name the mode:** placement (nothing selected) vs selection (`build-dock-panel-selection`).
3. **Name the tab/tool:** e.g. “Buildings → Teleporter” = category `buildings`, `data-tool="teleporter"`.
4. **Point at files:** visual/layout → `style.css` + class above; behavior → `hud.ts` function from the table.

**Examples**

- “Add a snap toggle under `build-dock-context-mods` for ramp rotation.”
- “`build-dock-deselect` should sit on the context card instead of the panel.”
- “When `build-dock-panel-selection` is on, keep `build-dock-tools` scrolling but pin the active `build-dock-tool-card-active`.”
- “Raise `--hud-build-dock-panel-max-height` or make `build-dock-context-mods` two-column.”

---

## Nimiq Pay (portrait-first)

When the client runs inside the **Nimiq Pay** mini-app WebView (`window.nimiqPay`), orientation classes on `<html>` drive layout:

| Orientation | Letterbox | Build hotbar | Return to Hub / Build |
|-------------|-----------|------------|---------------------|
| **Portrait** (`nspace-mobile-portrait`) | Fills the Pay viewport (`letterbox` = frame size; camera adapts to aspect) | Two rows, edge to edge | One top row: brand + wallet + player/NIM/lobby; **Build** with the round buttons above the Bottom Bar; **Return to Hub** in the Bottom Bar |
| **Landscape** (`nspace-mobile-landscape`, best-effort) | Height-first | One row, edge to edge | As in portrait |

### Desktop dev emulation

Pay layout normally requires the Nimiq Pay WebView (`window.nimiqPay`). In **local dev** (`npm run dev`), add a query param:

| URL | Effect |
|-----|--------|
| `http://localhost:5173/?payEmulate=portrait` | Stub Pay host + **force portrait** HUD |
| `http://localhost:5173/?payEmulate=landscape` | Stub Pay host + force landscape |
| `http://localhost:5173/?payEmulate=1` | Stub Pay host; portrait vs landscape from viewport aspect |

Use **Chrome DevTools → device toolbar** (e.g. iPhone 12, ~390×844) so width/height match a real phone. Dev login works as usual. Production builds ignore `payEmulate`.

The layout is the same as on a phone in the browser; only the fullscreen button and the place of achievement cards differ.

---

## Related docs

- [build.md](build.md) — world model, authority, placement messages
- [ui-styling.md](ui-styling.md) — global HUD tokens and overlays
- [features-checklist.md](features-checklist.md) — shipped build features
