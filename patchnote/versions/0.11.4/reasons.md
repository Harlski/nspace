# Reasons — 0.11.4 (patch-notes version)

**Patch-notes version:** `0.11.4` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

_Add a one-line roll-up here when the buffer gets long._

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Build hotbar** — `ui/hud.ts`: dock wrappers renamed to `bhb-*`; added category switcher menu (entries the player can't use are hidden via `setRoomBuildPerms`; `welcome.allowNoWalkFloorPaint` added in `server/src/rooms.ts`), recent slots, color dot, options popover (`bhbOptions`, wraps the former `buildBottomDockContext`), selection pill (`bhbPill`, holds rotate scope + Gold + Deselect, decoupled from `buildEditKindWrap` so actions show in single-scope rooms), fade-while-working class, slot number badges; categories regrouped (Billboard + Sale Display → Display); place label drops the “Place:” prefix; preview satellite only for Prefabs; portrait “spread” color layout disabled. `main.ts`: `1`–`9` slots, `Shift+1`–`6` categories, `Tab` options, Esc steps back (menu/options → deselect → leave build), per-frame `syncBuildSelectionAnchor`, Alt-click `copyBlockStyleFromTile`. `style.css`: new “Build hotbar (bhb)” block. Recents keep the current category (`bhbPinnedCategory`) under a **Recent** caption; Prefabs **Library** always shown; SVG icons for Create/Library/ball/signpost slot. `game/Game.ts`: `makeSignpostModelGroup` (post + board) for placed, ghost and thumbnail signposts; hint lifted above the taller model. Signpost compose card restyled (`.signpost-compose`). Sign hover/tap shows a world-anchored `.sign-bubble` (replaces the top-bar signboard tooltip); signpost hint sprite replaced by board glow + foot ring. `ui/prefabDockPicker.ts`: library restyled (`.prefab-lib`: header, chips, tile grid, count footer).

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
