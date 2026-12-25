# Build overview

Concise description of how nspace is put together today.

## Stack

- **Monorepo**: npm workspaces — `client` (Vite, TypeScript, Three.js), `server` (Express, `ws`, TypeScript).
- **Auth**: Nimiq wallet message signing + JWT session; optional dev bypass for local work ([server/src/auth.ts](../server/src/auth.ts), [server/src/verifyNimiq.ts](../server/src/verifyNimiq.ts)).
- **Identity visuals**: `@nimiq/identicons` on the client for avatar spheres ([client/src/game/identiconTexture.ts](../client/src/game/identiconTexture.ts)). The **Main Menu Ambient Cast** uses Face Tokens from `GET /api/ambient-cast` (exact public faces, no wallet IDs in the payload).

## Runtime shape

- **HTTP**: Express on `PORT` (default `3001`) — e.g. `/api/health`, **`GET /api/ambient-cast`** (public UTC-day Face Token snapshot for the Main Menu), `/api/auth/nonce`, `/api/auth/verify`, **QR Pay login** (`POST /api/auth/qr-login`, `GET …/challenge`, `GET …/:ticket`, `POST …/complete`), `/api/header-marquee` (public in-game banner: streak leaderboard + `newsMessages[]` rotation, dwell/fallback seconds from JSON settings; **scroll layout and loop detection are client-side** in [client/src/ui/headerMarquee.ts](../client/src/ui/headerMarquee.ts)), `/api/admin/header-marquee` (admin), `/admin/header` (HTML) ([server/src/index.ts](../server/src/index.ts)).
- **WebSocket**: Path `/ws`; query params include `token` (JWT), `room`, optional `sx`/`sz` spawn hints, and **`resume=1`** to restore the last room/tile when disconnect was within **10 minutes** (otherwise chamber default). **`resume=1` is ignored** when `room` is an explicit **Play Space** lobby (`invite-lobby-*`) or when the session is a **guest** confined to their Play Space — those connections always land in the bound space. Unauthorized connections close with code `4001`.
- **Static UI**: If `client/dist` exists, the server serves it and falls back to `index.html` for SPA routes.

## World model

- **Grid**: Integer tile coordinates on the **XZ** plane; **Y** is up. One tile = 1 world unit. Global bounds are defined in [server/src/grid.ts](../server/src/grid.ts) and mirrored on the client ([client/src/game/constants.ts](../client/src/game/constants.ts)) (`TILE_COORD_MIN` / `TILE_COORD_MAX`).
- **Rooms**: Each WebSocket session selects a `room` id (normalized: `lobby` → `hub`). **Base floor** is a per-room axis-aligned rectangle of walkable tiles ([server/src/roomLayouts.ts](../server/src/roomLayouts.ts)). Example: hub base is 25×25 tiles (`-12…12` on X and Z); chamber is 13×13 (`-6…6`).
- **Doors**: Specific walkable tiles that trigger a **room transfer** with a server-approved spawn position when stepped on (same layouts on client and server).
- **Extra floor**: Additional walkable tiles outside the base rectangle, stored per room and merged into pathfinding ([server/src/rooms.ts](../server/src/rooms.ts)).

## Authority

- The **server** owns: player positions along paths, velocity samples for clients, obstacle map, extra-floor sets, and who is in which room.
- **Clients** send **intents** (`moveTo`, block placement, obstacle edits, chat, **`enterPortal`**, **`returnToLastRoom`**, **`mosquitoTag`**, etc.); the server validates, updates state, and **broadcasts** snapshots (`state`, `obstacles`, `extraFloor`, `chat`, `mosquitoTag`, join/leave). `welcome.canReturnToLastRoom` tells the client the open socket still remembers the teleporter it arrived through.

## Rendering (client)

- **Three.js** orthographic camera with a fixed-style offset ([client/src/game/Game.ts](../client/src/game/Game.ts)) — not top-down; floor tiles read as rhombuses on screen.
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

Typical server → client messages include: `welcome` (includes **`chatBacklog`**: recent non-bubble room chat for reconnect / room changes, and **`moveOrders`**: in-flight Path Playback walks), `state` / `stateDelta` (presence cues are one-player `stateDelta`; grid Path Playback walkers omit pose on those deltas), `moveOrder` (analytic start + `walkId` + `serverNowMs`) / `moveAbort` / **`poseHeartbeat`** (~1 Hz analytic pose + `walkId` + `walking` for grid walkers), `obstacles` / `obstaclesDelta` (tiles may include **`signboardId`** when a signpost sits on that cell; the Public Directory may include **`roomBounds`** when the hall grows around people already inside, and its teleporters may include **`targetRoomDisplayName`**, **`targetRoomOwnerAddress`**, **`targetRoomPlayerCount`**, and **`targetRoomOccupied`** for the name, owner face, occupant count, and the gold pillar when someone is really in that room; **`directoryRanking`** (also `welcome.directoryRanking` in that room) is the next popularity rebind: `nextAtMs`, `serverNowMs`, `intervalMs`), `extraFloor` / `extraFloorDelta` (tiles may include **`colorRgb`**), **`baseFloorColorDelta`** (core-grid floor tints), `playerJoined` / `playerLeft`, `chat`, `signboards`, `billboards`, **`voxelTextDelta`** (texts added / changed / removed) and **`voxelTextResult`** (sender-only answer to a voxel text request), `roomBackgroundHue`, `roomJoinSpawn` (dynamic room entry tile), **`gateWalkBlocked`** (opener-only after `openGate` when the hinge opens but walking across is blocked), **`mosquitoTag`** (Tag Call / Tag Round snapshot; also on `welcome.mosquitoTag`), **`wilds*`** (Wilds alpha zones, teleporter-only: `wildsWelcome`, `wildsSelf`, `wildsNodes`, `wildsEnemies`, `wildsBags`, `wildsBlocks`, `wildsGates`, `wildsTelegraph`/`wildsTelegraphEnd`, `wildsHit`, `wildsHeal`, `wildsSwing`, `wildsGateShort`, `wildsGain`, `wildsNotice`, `wildsDeath`, `wildsCleared`, `wildsPing`; see [features-checklist](features-checklist.md#wilds-dev-gathering--building--combat-zones)), **`land*`** (Land pilot: `landState`, `landZone`, `landHeld`, `landOrder`, `landPrice`, `landRooms`, `landChat` (the chat of the space the player stands in), `landVisitors` (who is in the owner's space, sent while their list is open; opened and closed by the client with the same type, and changed with `landRestrict`), `landNotice`; see [features-checklist](features-checklist.md#land-shared-map-of-player-owned-spaces-pilot)), **`onlinePlayers`** (sender-only answer to `listOnlinePlayers`; `joinPlayer` goes to a listed player's room), **`joinRoomFailed`** (`not_found` | `forbidden` | **`tag_round`** when a Participant is under Tag Room Lock), and room-specific payloads — see [client/src/main.ts](../client/src/main.ts) dispatch and [docs/features-checklist.md](features-checklist.md).
Clients send **intents** (`moveTo` (`nearest: true` from the minimap: walk to the closest reachable tile), block placement, obstacle edits, chat, **`enterPortal`**, **`returnToLastRoom`**, **`mosquitoTag`** with `action` `raise` | `cancel` | `join` | `leave` | `start`, **`wildsEngage`** / **`wildsPlace`** / **`wildsRemove`** / **`wildsPickAbility`** / **`wildsEat`** / **`wildsPong`** in the Wilds, **`landBuy`** / **`landCancelOrder`** / **`landPayTest`** (stand-in payments only) / **`landPreviewRoom`** / **`landPlaceRoom`** (`yaw`: quarter turns) / **`landUndoRoom`** / **`landRename`** / **`landListRooms`** / **`landGoTo`** / **`landToPath`** on the Land map, etc.).
