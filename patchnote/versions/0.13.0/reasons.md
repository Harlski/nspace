# Reasons — 0.13.0 (patch-notes version)

**Patch-notes version:** `0.13.0` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Room Warp instead of loading screens, arriving on the way back, an online players menu, one card for open soccer 1v1s and Mosquito Tag games, and admin pages rebuilt on one layout without blocking the game loop.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- `ui/gameCallCards.ts`: one HUD card for the soccer Challenge and the Tag Call, replacing the canvas sprites, their hit tests (`game/tagCallBubblePick.ts`) and the loose Join / Start / Cancel buttons. Adds the missing in-world Cancel for a Challenge. `Game.getGameCalls()` supplies anchors that clear chat bubbles and typing dots. The cards are hidden during a room change (`main.ts`), because Room Warp only hides what is in the 3D scene.
- `client/src/ui/onlinePlayersMenu.ts`: clicking the players pill opens a paged list of who is online, with a Go button to their room. Rules live on the server (`server/src/onlinePlayers.ts`, `onlineRoomAccess` in `server/src/rooms.ts`).
- **Room Warp** (`client/src/game/roomWarp.ts`): on every room welcome, `Game.captureRoomWarp` hands the old room's block, floor, edge, portal, billboard and avatar objects to `RoomWarp` instead of disposing them. They are drawn under one offset group, so the player and camera framing stay put, and leave on the same ring timing `BlockPhaseIn` uses for the new room. Camera edges and sky blend from the old view. Objects the new room adds are hidden at render time until the ring reaches them.
- **Loading screen removed**: `beginRoomTransition` keeps the old room up and ignores input until the welcome; the overlay is transparent with a small label after 3.5s, and gives up after 15s. The progress bar and its fake progress timer are gone. Only the first load has a cover, in the colour of an empty sky instead of black.
- **Portal** (`client/src/game/portalFx.ts`, `receiveServerMessage` in `main.ts`): 1s minimum from press to ring, so fast and slow loads look alike. The new room's messages are held for the first 0.5s, otherwise the old room would lose its snow, lights and players while it is still on screen. The hexagons are cut in half by clipping planes and the cubes sorted by side, so the far half draws behind the player and the near half in front.
- **Camera direction**: every welcome outside a Match Pitch turned the camera back to the default corner (`setWorldcupMatchOrientation(null)`). That now only happens when leaving a match.
- **Name tag size**: `pixelToWorldY`/`X` used `frustumSize`, but small rooms widen the camera to fit, so tags were smaller in the Hub than in the Commons. They now use the camera's real view height and are redone when it changes.
- **Minimap**: `setRoom(id, { hold })` keeps the last picture until `show()`, then the new map spreads from the player's dot.
- **Holiday Dressing**: the old room's layer stays until the ring has taken it, and the new one is planned while the room is still held. The ring runs in the layer's shaders (`RoomWarp.ring`).
- **Wilds arrival**: the black cover and its styles are replaced by the Room Warp. `WildsScene.release` hands the old zone to the warp; `BlockPhaseIn.poseGuests` grows the new one in. The three point lights became painted ground glows: changing the number of lights rebuilds every lit shader, which dropped blocks for a frame. The HUD starts hidden and fades in once with the zone (it used to be added visible, fade out and fade in again), and fades out when you leave instead of vanishing.

### Server

- `server/src/mainSiteNav.ts`, `client/src/ui/mainSiteNav.ts`: admin links moved from the header dropdown to a categorized admin bar under the header. The client copy gained the links it was missing (Analytics 2.0, Pricing, Land, Chat, Moderation).
- `server/src/adminRoomsPage.ts`: small uniform room tiles with search and pages; a click opens one room's 3D preview and editor in a dialog. Rooms load first; the user list loads on the first open and templates with their tab.
- `server/src/index.ts`: `/api/admin/users` no longer reads 30 days of event logs (it blocked the game loop for seconds); it uses the last-session store plus who is online. Room thumbnails are cached for 5 minutes.
- `server/src/adminSettingsPage.ts`: grouped one-line settings with switches that save at once. Changes that move players out, or open Land sales to everyone, ask first.
- `server/src/adminUi.ts` (new): one look for the admin pages (cards, switches, tabs, tables, pagers) and one page width, so the header no longer jumps between pages. Moderation, Feedback, System and Header banner are rebuilt on it; Admin, Settings, Land, Pricing, Cosmetics, Campaigns, Rooms, Chat and the player page are aligned with it.
- `server/src/adminModerationPage.ts`: one search box, tabs and pages. The filter no longer loses focus after each key.
- `server/src/adminFeedbackPage.ts`: tickets have their own link (`#id`), pages, and a username filter. Sending a NIM reward asks first, and failed actions now say so.
- `server/src/adminSystemPage.ts`: refreshing no longer clears a report preview or the log position, pauses in background tabs, and survives a server restart.
- `server/src/jsonFileCache.ts` (new), `playerProfileStore.ts`, `moderationStore.ts`: reads keep the parsed file until it changes on disk. Each player name used to read and parse the whole profile file twice, which made admin lists slow and blocked the game loop.
- `server/src/mainSiteSessionBridgeSnippet.ts`, `client/src/ui/mainSiteAuthKeys.ts`: an expired token left in a tab no longer blocks a valid cached session, which showed as "Failed to load (401)" when refreshing admin pages.
- **Arrive on the way back** (`server/src/teleporterReturn.ts`, `roomLayouts.ts`): arrivals land on the door or teleporter leading back. Built-in doors point at each other's tiles; `arrivalTile` in `rooms.ts` looks up placed teleporters. Player rooms keep the owner's landing tile unless the way back is within 3 tiles or an exact pair, so a course's exit teleporter can't be used to skip it. Wilds zone 1 and waystone arrivals use the west door, still before every barrier.
- `server/src/billboards.ts`: the auto-save timer no longer keeps a process alive by itself, so `adminRoomsPage.test.ts` (which now loads the campaign page) can exit.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
