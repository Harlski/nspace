# Build overview

Concise description of how nspace is put together today.

## Stack

- **Monorepo**: npm workspaces — `client` (Vite, TypeScript, Three.js), `server` (Express, `ws`, TypeScript).
- **Auth**: Nimiq wallet message signing + JWT session; optional dev bypass for local work ([server/src/auth.ts](../server/src/auth.ts), [server/src/verifyNimiq.ts](../server/src/verifyNimiq.ts)).
- **Identity visuals**: `@nimiq/identicons` on the client for avatar spheres ([client/src/game/identiconTexture.ts](../client/src/game/identiconTexture.ts)). The **Main Menu Ambient Cast** uses Face Tokens from `GET /api/ambient-cast` (exact public faces, no wallet IDs in the payload).

## Runtime shape

- **HTTP**: Express on `PORT` (default `3001`) — e.g. `/api/health`, **`GET /api/ambient-cast`** (public UTC-day Face Token snapshot for the Main Menu), `/api/auth/nonce`, `/api/auth/verify`, **QR Pay login** (`POST /api/auth/qr-login`, `GET …/challenge`, `GET …/:ticket`, `POST …/complete`), `/api/header-marquee` (public in-game banner: streak leaderboard + `newsMessages[]` rotation, dwell/fallback seconds from JSON settings; **scroll layout and loop detection are client-side** in [client/src/ui/headerMarquee.ts](../client/src/ui/headerMarquee.ts)), `/api/admin/header-marquee` (admin), `/admin/header` (HTML) ([server/src/index.ts](../server/src/index.ts)).
- **WebSocket**: Path `/ws`; query params include `token` (JWT), `room`, optional `sx`/`sz` (the tile behind a door the player went through), and **`resume=1`** to restore the last room/tile when disconnect was within **10 minutes** (otherwise chamber default). **`resume=1` is ignored** when `room` is an explicit **Play Space** lobby (`invite-lobby-*`) or when the session is a **guest** confined to their Play Space — those connections always land in the bound space. **The server decides where a player appears:** `sx`/`sz` count only when the room the player was just in has a door to that tile and they were at it (`arrivesThroughDoor`, up to 5 tiles away because the client may be ahead); everyone else is at the room's start. In the Commons, the Free Play Field, player rooms and the Wilds that is where they were, if they left within 10 minutes. A `room` that does not exist, a closed Play Space and a Match Pitch lead to the Commons. Everyone starts the maze (`canvas`) at its start (`MAZE_START`). Unauthorized connections close with code `4001`. One message from a client may be **64 KiB** after decompression (`MAX_CLIENT_MESSAGE_BYTES`; the largest the game sends is about 2 kB). A larger one closes that connection with `1009`; the client then shows **Disconnected** with its Reconnect button and does not reconnect by itself.
- **Static UI**: If `client/dist` exists, the server serves it and falls back to `index.html` for SPA routes.

## World model

- **Grid**: Integer tile coordinates on the **XZ** plane; **Y** is up. One tile = 1 world unit. Global bounds are defined in [server/src/grid.ts](../server/src/grid.ts) and mirrored on the client ([client/src/game/constants.ts](../client/src/game/constants.ts)) (`TILE_COORD_MIN` / `TILE_COORD_MAX`).
- **Rooms**: Each WebSocket session selects a `room` id (normalized: `lobby` → `hub`). **Base floor** is a per-room axis-aligned rectangle of walkable tiles ([server/src/roomLayouts.ts](../server/src/roomLayouts.ts)). Example: hub base is 25×25 tiles (`-12…12` on X and Z); chamber is 13×13 (`-6…6`).
- **Doors**: Specific walkable tiles that trigger a **room transfer** with a server-approved spawn position when stepped on (same layouts on client and server).
- **Extra floor**: Additional walkable tiles outside the base rectangle, stored per room and merged into pathfinding ([server/src/rooms.ts](../server/src/rooms.ts)).

## Authority

- The **server** owns: player positions along paths, velocity samples for clients, obstacle map, extra-floor sets, and who is in which room.
- **Clients** send **intents** (`moveTo`, block placement, obstacle edits, chat, **`enterPortal`**, **`returnToLastRoom`**, **`mosquitoTag`**, etc.); the server validates, updates state, and **broadcasts** snapshots (`state`, `obstacles`, `extraFloor`, `chat`, `mosquitoTag`, join/leave). `welcome.canReturnToLastRoom` tells the client the open socket still remembers the teleporter it arrived through.

## Loading (client)

`index.html` starts [`client/src/boot.ts`](../client/src/boot.ts): the page for this address, or the login card ([`lobby.ts`](../client/src/lobby.ts), `ui/mainMenu.ts`). The game (`main.ts`: Three.js, `Game.ts`, the HUD) is a download of its own. It starts when the card is on screen, or at once on the way back into a room and on an invite link.

- **Keep the game out of the start:** nothing that `boot.ts` or `lobby.ts` imports may import `main.ts`, `game/Game.ts` or `three` (types are fine). `boot.test.ts` checks it.
- **Enter before the game is there:** the card says that it is loading and then goes in. If it cannot be loaded the card says so, and the next Enter loads the page again and goes on into the game (`gameReturnResume`), as a browser may not ask twice for a file that failed.
- **The sky (`dayNight/layer.ts`) loads together with the game.** The way in waits for it, and asked for later it queues behind the images of the first room.
- **CSS:** `style.css` belongs to the start, as a whole. `ui/hudBar.css` has to come before it.
- **Icons:** the build keeps only the `nimiq-icons` listed in `ui/nimiqIconIds.ts`.

## Rendering (client)

- **Three.js** orthographic camera with a fixed-style offset ([client/src/game/Game.ts](../client/src/game/Game.ts)) — not top-down; floor tiles read as rhombuses on screen.
- **Redraws on demand:** `Game.tick` draws only when something asked for it (`requestRender`) or something in view moves. An effect that never stops (sparkles, sign glow) should count only while `ViewCull.sees` it ([client/src/game/viewCull.ts](../client/src/game/viewCull.ts)); code that changes the scene from a callback must call `requestRender` itself.
- **Fog of war** (**legacy / optional**; default off in normal play — `localStorage` `nspace_fog_enabled`): normal rendering bypasses the fog pass when disabled; enabling fog uses the shader pass in [client/src/game/fogOfWar.ts](../client/src/game/fogOfWar.ts).
- **Content**: Walkable floor planes, tile highlight, path line, identicon avatars, user-placed blocks (box, hex, pyramid, sphere, ramp, **hue-ring** `colorRgb`), **active claimable (minable)** blocks with client-only additive sparkles + emissive pulse ([client/src/game/Game.ts](../client/src/game/Game.ts)), optional admin overlay ([client/src/ui/adminOverlay.ts](../client/src/ui/adminOverlay.ts)). **Build-mode reposition** shows a **semi-transparent ghost** at valid hover targets for obstacles (shared `makeBlockMesh` ghost path with placement preview where applicable); product-level rules live in [THE-LARGER-SYSTEM.md](THE-LARGER-SYSTEM.md).

## Build mode HUD (client)

- **Build hotbar** ([client/src/ui/hud.ts](../client/src/ui/hud.ts), reference [build_menu.md](build_menu.md)): one compact bottom strip — category switcher (**Blocks / Interactive / Display / Prefabs**, **Floor / Room settings**), icon tool slots (**PNG thumbnails** via `Game` bakes), recent slots, color dot and an **options popover** (the former context column: params, hue ring / floor SV picker, room background). Object actions sit on a **selection toolbar** anchored above the selected object; **reopening build** defaults to **Objects**. See **Authoring HUD: bottom build dock** in [THE-LARGER-SYSTEM.md](THE-LARGER-SYSTEM.md).
- **Compact strip**: **Build** toggle (and related mode chrome) lives in the narrow **build mode strip**; avoid duplicating the Objects/Room choice there when the dock is active.

## Message flow (high level)

```mermaid
flowchart LR
  subgraph client [Client]
    UI[HUD_Game]
    WSsend[WebSocket send]
    WSrecv[WebSocket recv]
  end
  subgraph server [Server]
    rooms[rooms.ts]
    broadcast[broadcast]
  end
  UI --> WSsend
  WSsend --> rooms
  rooms --> broadcast
  broadcast --> WSrecv
  WSrecv --> UI
```

Messages of 64 KB and up (in practice the `welcome` of a big room) are sent with permessage-deflate.

The `welcome` of a room that is sent whole (not by interest chunks) reuses the JSON of its block, extra floor and floor colour lists between joiners (`sendWelcome` in [server/src/rooms.ts](../server/src/rooms.ts)). It is rebuilt when the `version` of the room's `ChunkIndexedMap` changes, which every `set` / `delete` / `clear` does. So change a placed block by setting a new value, never by editing it in place; `TerrainProps` is read-only to enforce that. The copy is dropped when the room is empty.

Typical server → client messages include: `welcome` (includes **`chatBacklog`**: recent non-bubble room chat for reconnect / room changes, and **`moveOrders`**: in-flight Path Playback walks), `state` / `stateDelta` (presence cues are one-player `stateDelta`; grid Path Playback walkers omit pose on those deltas), `moveOrder` (analytic start + `walkId` + `serverNowMs`) / `moveAbort` / **`poseHeartbeat`** (~1 Hz analytic pose + `walkId` + `walking` for grid walkers), `obstacles` / `obstaclesDelta` (tiles may include **`signboardId`** when a signpost sits on that cell, and **`die`** with its `face`; `die.roll` says who rolled it and for how many ms it cannot be rolled again, `die.roll.from` is only in the delta that rolled it, and in a small room a joiner gets running results in a delta right after `welcome`; a **`teleporter`** to a private room has an empty `targetRoomId` and no name, except for the room's owner, its builders and admins, and `enterPortal` works the same for everyone; the Public Directory may include **`roomBounds`** when the hall grows around people already inside, and its teleporters may include **`targetRoomDisplayName`**, **`targetRoomOwnerAddress`**, **`targetRoomPlayerCount`**, and **`targetRoomOccupied`** for the name, owner face, occupant count, and the gold pillar when someone is really in that room; **`directoryRanking`** (also `welcome.directoryRanking` in that room) is the next popularity rebind: `nextAtMs`, `serverNowMs`, `intervalMs`), `extraFloor` / `extraFloorDelta` (tiles may include **`colorRgb`**), **`baseFloorColorDelta`** (core-grid floor tints), `playerJoined` / `playerLeft`, `chat`, `signboards`, `billboards` (`billboardKind: "patrons"` is the Patrons board: placed with `placeBillboard` and `kind: "patrons"`, its names come from `GET /api/membership/patrons`), **`voxelTextDelta`** (texts added / changed / removed) and **`voxelTextResult`** (sender-only answer to a voxel text request), `roomBackgroundHue`, `roomJoinSpawn` (dynamic room entry tile), **`gateWalkBlocked`** (opener-only after `openGate` when the hinge opens but walking across is blocked), **`mosquitoTag`** (Tag Call / Tag Round snapshot; also on `welcome.mosquitoTag`), **`addon*`** (community games: `addonState`, `addonGone`, `addonResult`, `addonRoom`, `addonShow`, `addonList`, and `welcome.addons`; see [process.md](process.md#community-games)), **`wilds*`** (Wilds alpha zones, teleporter-only: `wildsWelcome`, `wildsSelf`, `wildsNodes`, `wildsEnemies`, `wildsBags`, `wildsBlocks`, `wildsGates`, `wildsTelegraph`/`wildsTelegraphEnd`, `wildsHit`, `wildsHeal`, `wildsSwing`, `wildsGateShort`, `wildsGain`, `wildsNotice`, `wildsDeath`, `wildsAscend`, `wildsCleared`, `wildsPing`; see [features-checklist](features-checklist.md#wilds-dev-gathering--building--combat-zones)), **`land*`** (Land pilot: `landState`, `landZone`, `landHeld`, `landOrder`, `landPrice`, `landRooms`, `landChat` (the chat of the space the player stands in), `landVisitors` (who is in the owner's space, sent while their list is open; opened and closed by the client with the same type, and changed with `landRestrict`), `landNotice`; see [features-checklist](features-checklist.md#land-shared-map-of-player-owned-spaces-pilot)), **`onlinePlayers`** (sender-only answer to `listOnlinePlayers`; `joinPlayer` goes to a listed player's room; `visitsLeft` is there only for players with a daily limit), **`membershipChanged`** (sender-only: a membership payment was confirmed, `paid: true`, or the membership changed or ended, `paid: false`), **`joinRoomFailed`** (`not_found`, also for a teleporter whose room is gone | `forbidden` | **`tag_round`** when a Participant is under Tag Room Lock | `same_room` when the player is in that room already: they stay where they are | `visit_limit` when `joinPlayer` has no trips left today), and room-specific payloads — see [client/src/main.ts](../client/src/main.ts) dispatch and [docs/features-checklist.md](features-checklist.md).
Clients send **intents** (**`addonCall`** for community games, `moveTo` (`nearest: true` from the minimap: walk to the closest reachable tile), block placement, obstacle edits, chat, **`enterPortal`**, **`returnToLastRoom`**, **`mosquitoTag`** with `action` `raise` | `cancel` | `join` | `leave` | `start`, **`wildsEngage`** / **`wildsPlace`** / **`wildsRemove`** / **`wildsPickAbility`** / **`wildsEat`** / **`wildsPong`** in the Wilds, **`landBuy`** / **`landCancelOrder`** / **`landPayTest`** (stand-in payments only) / **`landPreviewRoom`** / **`landPlaceRoom`** (`yaw`: quarter turns) / **`landUndoRoom`** / **`landRename`** / **`landListRooms`** / **`landGoTo`** / **`landToPath`** on the Land map, etc.).
