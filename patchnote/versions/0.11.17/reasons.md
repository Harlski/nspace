# Reasons — 0.11.17 (patch-notes version)

**Patch-notes version:** `0.11.17` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Whole-room previews in the Rooms menu, the minimap in almost every room, and an admin switch for the Public Rooms hall.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Rooms menu preview framing** (`client/src/game/Game.ts`): the camera fits the server's `previewWindow` (floor, block tops, stadium stands) instead of a fixed 25-tile window at 30% zoom. Directory names and ambient motion are off in this view.
- **Rooms menu preview speed** (`client/src/ui/roomCatalogPreview.ts`): one renderer shared by all previews (warmed when the menu opens, released 60s after it closes), all blocks built in one pass, and up to 16 still images reused when the layout response is unchanged.
- **Room minimap** ([client/src/ui/roomMinimap.ts](../../../client/src/ui/roomMinimap.ts), [client/src/game/Game.ts](../../../client/src/game/Game.ts), [client/src/main.ts](../../../client/src/main.ts), [client/src/style.css](../../../client/src/style.css)): the Pixel minimap now covers other rooms too, drawn from room data the client already holds. Hidden in the Maze (`canvas`), a race that pays NIM, because it would show the route and exit. Also off in the Wilds and on the soccer field and match pitches.

### Server

- **`GET /api/rooms/:id/preview`** (`server/src/roomPreviewLayout.ts`): the Commons response was about 4 MB because it listed every tile. It now sends only tiles the preview can show, without default fields, gzipped, with an `ETag`. Rooms over the 48-tile cap are cached for 10s so browsing does not stall the game loop.
- **Public Rooms hall switch** (`publicRoomsHallEnabled` in `server/src/adminRuntimeSettingsStore.ts`, on by default): when off, `isClosedPublicRoomsHall` blocks every way in (door, teleporter, `joinRoom`, reconnect, direct link, preview), removes the Commons door and the Rooms menu entry, and visitors are sent to the Commons. Player rooms and the saved hall are untouched.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
