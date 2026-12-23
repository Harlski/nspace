# Reasons — 0.12.0 (patch-notes version)

**Patch-notes version:** `0.12.0` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Land pilot (off in production), official rooms that can sell land, minimap walking, and fewer server freezes with many walkers.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Teleporter editor:** fixed a "hud is not defined" error in every room when a teleporter being edited changed.
- **Land (pilot):** `client/src/land/` draws zone borders and name plates, lights up a zone's border when the player steps in (`borderGlow.ts`), runs buying (hover preview, live price, checkout), lists and renames your spaces and mirrors the server's placement rules. `Game.setBuildTileRule` lets a room limit where building is allowed; `setRoomOverviewZoom` gives a room feature the Telescope view.
- **Admin panel:** new Bots tab (allowlist admins) with a slider for the number of bots in the current room.
- **Minimap:** clicking it walks the player there and marks the destination; zoom moved from a click on the map to a button beside the hide button.

### Server

- **`moveTo` `nearest: true`:** minimap walks resolve to the closest reachable tile (`server/src/mapWalk.ts`), since the client may not have that part of the room loaded.
- **Server freezes with many walkers:** tiles walked (Marathon achievements) are saved together every 4 s (`queueDistinctTilesWalked`) instead of one disk write and one recount per step inside the game tick.
- **More than one room with land:** `rooms.ts` keeps one `LandWorld` per room (`landWorlds`), each with its own SQLite file; official rooms carry `land: selling | closed` in `rooms.json`, set through `landSales` on `PUT /api/admin/rooms/:id` or `land` on `createOfficialRoom`. `welcome.land` tells the client. Off in production until an admin turns Land on. The map is declared at the top of the file because room migrations save rooms while it loads.
- **Bot limit per room (testing):** `server/src/roomBots.ts` keeps it in memory; `[NPC]` wanderers and `land-agents.ts` follow it. New admin message `adminBots`, and `POST /api/dev/bots` for bot scripts (only with `DEV_AUTH_BYPASS=1`).
- **Land access:** `/admin/settings` has Off / Admin only / On for the Land map, off in production until set; `LAND_ENABLED` is only the starting value. Late payments send a Telegram alert linking to the new `/admin/land`. Owners can mute or block visitors and place teleporters on their land.
- **Land (pilot):** `server/src/land/` owns zones, paths, orders and live room links; land costs 20 NIM per tile (admins set the price and an optional discount in `/admin/rooms`) and is held while the buyer pays; buying the path between two zones of one owner joins them for good; each zone has a name its owner can change and a chat of its own, last 48 hours shown and the rest archived (`land_chat`); the chat panel has a tab for it; `rooms.ts` has one edit check for the map and tells it about every room save so linked zones follow. `npm run land:agents -w server` fills the map with automated players.

### payment-intent-service

- **Land:** new feature kind `nspace.land.grant` (any sender), paid to the cosmetics wallet (`PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS`).

### Deploy / ops

- New `land*.sqlite` files in the server data folder; optional `LAND_ENABLED`.
